import type { Observation } from "fhir/r4";
import type {
  AllergyItem,
  ConditionItem,
  EncounterItem,
  ImmunizationItem,
  MedicationItem,
  NoteItem,
  ObservationPoint,
  ObservationSeries,
  PatientChart,
  PatientDemographics,
  PatientSummary,
} from "../../shared/types";
import {
  ageOn,
  conceptCode,
  conceptText,
  decodeBase64Text,
  formatPatientName,
  formatQuantity,
  observationInterpretation,
  referenceRangeText,
} from "./format";
import type { PatientRecord } from "./patientRecord";
import { evaluateMedicationSafety } from "./medicationSafety";

const LOINC = "http://loinc.org";
const CVX = "http://hl7.org/fhir/sid/cvx";
const TDAP_CVX_CODE = "115";
const TD_CVX_CODES = new Set(["09", "113", "138", "139", "196"]);
const BLOOD_PRESSURE_PANEL = "85354-9";
const SYSTOLIC = "8480-6";
const DIASTOLIC = "8462-4";

// Vitals are shown in this order; anything else follows alphabetically.
const VITAL_ORDER = [
  BLOOD_PRESSURE_PANEL,
  "8867-4",
  "29463-7",
  "39156-5",
  "8302-2",
  "8310-5",
  "59408-5",
  "2708-6",
];

/*
 * Mapping from raw FHIR resources to the simplified shapes in src/shared/types.ts.
 * The UI and the AI assistant tools both use these functions, so what the clinician
 * sees and what Copilot reads stay consistent.
 */

export function toPatientSummary(record: PatientRecord, today = new Date()): PatientSummary {
  const { patient } = record;
  const mrn =
    patient.identifier?.find(
      (identifier) => identifier.type?.text === "MRN" || identifier.system?.includes("mrn"),
    )?.value ?? "";
  return {
    id: patient.id ?? "",
    name: formatPatientName(patient),
    gender: patient.gender ?? "unknown",
    birthDate: patient.birthDate ?? "",
    age: patient.birthDate ? ageOn(patient.birthDate, today) : 0,
    mrn,
    activeProblems: toConditions(record)
      .filter((condition) => condition.status === "active" && condition.category === "problem-list")
      .map((condition) => condition.name),
  };
}

export function toDemographics(record: PatientRecord, today = new Date()): PatientDemographics {
  const { patient } = record;
  const address = patient.address?.[0];
  const language =
    patient.communication?.find((communication) => communication.preferred) ??
    patient.communication?.[0];
  return {
    ...toPatientSummary(record, today),
    phone: patient.telecom?.find((telecom) => telecom.system === "phone")?.value,
    email: patient.telecom?.find((telecom) => telecom.system === "email")?.value,
    address: address
      ? [
          address.line?.join(" "),
          address.city,
          [address.state, address.postalCode].filter(Boolean).join(" "),
        ]
          .filter(Boolean)
          .join(", ")
      : undefined,
    preferredLanguage: language ? conceptText(language.language) : undefined,
    primaryCareProvider: patient.generalPractitioner?.[0]?.display,
  };
}

export function toConditions(record: PatientRecord): ConditionItem[] {
  return record.conditions
    .map((condition): ConditionItem => {
      const category = conceptCode(condition.category?.[0]);
      return {
        id: condition.id ?? "",
        name: conceptText(condition.code),
        status: conceptCode(condition.clinicalStatus) ?? "unknown",
        category:
          category === "problem-list-item"
            ? "problem-list"
            : category === "encounter-diagnosis"
              ? "encounter-diagnosis"
              : "other",
        onset: condition.onsetDateTime ?? condition.recordedDate,
        resolved: condition.abatementDateTime,
        codes: (condition.code?.coding ?? []).map(
          (coding) => `${systemLabel(coding.system)} ${coding.code}`,
        ),
        note: condition.note?.map((note) => note.text).join(" ") || undefined,
      };
    })
    .sort((a, b) => activeFirst(a.status, b.status) || descending(a.onset, b.onset));
}

export function toMedications(record: PatientRecord): MedicationItem[] {
  return record.medications
    .map((medication): MedicationItem => ({
      id: medication.id ?? "",
      name: medication.medicationCodeableConcept
        ? conceptText(medication.medicationCodeableConcept)
        : (medication.medicationReference?.display ?? "Unknown medication"),
      status: medication.status,
      dosage: medication.dosageInstruction?.map((dosage) => dosage.text).find(Boolean),
      prescriber: medication.requester?.display,
      authoredOn: medication.authoredOn,
      reason: medication.reasonCode?.map((reason) => conceptText(reason)).join(", ") || undefined,
      asNeeded:
        medication.dosageInstruction?.some(
          (dosage) =>
            dosage.asNeededBoolean === true || dosage.asNeededCodeableConcept !== undefined,
        ) ?? false,
      patientReported: medication.reportedBoolean === true,
    }))
    .sort((a, b) => activeFirst(a.status, b.status) || descending(a.authoredOn, b.authoredOn));
}

export function toAllergies(record: PatientRecord): AllergyItem[] {
  return record.allergies.map((allergy) => ({
    id: allergy.id ?? "",
    substance: conceptText(allergy.code),
    category: allergy.category?.[0],
    criticality: allergy.criticality,
    reactions: (allergy.reaction ?? []).flatMap((reaction) =>
      reaction.manifestation.map((manifestation) => conceptText(manifestation)),
    ),
    severity: allergy.reaction?.find((reaction) => reaction.severity)?.severity,
  }));
}

export function toObservationSeries(record: PatientRecord): ObservationSeries[] {
  const series = new Map<string, ObservationSeries>();
  for (const observation of record.observations) {
    const date = observation.effectiveDateTime ?? observation.issued;
    if (!date) continue;
    const code = conceptCode(observation.code, LOINC) ?? conceptText(observation.code);
    let entry = series.get(code);
    if (!entry) {
      entry = {
        code,
        name: code === BLOOD_PRESSURE_PANEL ? "Blood pressure" : conceptText(observation.code),
        category: observationCategory(observation),
        unit: code === BLOOD_PRESSURE_PANEL ? "mmHg" : observation.valueQuantity?.unit,
        referenceRange: referenceRangeText(observation),
        points: [],
      };
      series.set(code, entry);
    }
    entry.points.push(toObservationPoint(observation, date));
  }
  for (const entry of series.values()) {
    entry.points.sort((a, b) => a.date.localeCompare(b.date));
  }
  return [...series.values()].sort(
    (a, b) => vitalRank(a.code) - vitalRank(b.code) || a.name.localeCompare(b.name),
  );
}

export function toEncounters(record: PatientRecord): EncounterItem[] {
  return record.encounters
    .map((encounter): EncounterItem => ({
      id: encounter.id ?? "",
      type: conceptText(encounter.type?.[0], "Visit"),
      class: encounter.class.display ?? encounter.class.code ?? "",
      start: encounter.period?.start ?? "",
      end: encounter.period?.end,
      provider: encounter.participant?.[0]?.individual?.display,
      location: encounter.serviceProvider?.display,
      reason: encounter.reasonCode?.map((reason) => conceptText(reason)).join(", ") || undefined,
    }))
    .sort((a, b) => descending(a.start, b.start));
}

export function toNotes(record: PatientRecord): NoteItem[] {
  return record.documents
    .map((document): NoteItem => {
      const attachment = document.content[0]?.attachment;
      return {
        id: document.id ?? "",
        title:
          document.description ?? attachment?.title ?? conceptText(document.type, "Clinical note"),
        type: conceptText(document.type, "Clinical note"),
        date: document.date ?? document.context?.period?.start ?? "",
        author: document.author?.[0]?.display,
        text: decodeBase64Text(attachment?.data),
      };
    })
    .sort((a, b) => descending(a.date, b.date));
}

export function toImmunizations(record: PatientRecord): ImmunizationItem[] {
  const dateOrder = (date: string | undefined) => {
    const time = Date.parse(date ?? "");
    return Number.isNaN(time) ? Number.MIN_SAFE_INTEGER : time;
  };
  return record.immunizations
    .filter((immunization) => immunization.status === "completed")
    .map((immunization): ImmunizationItem => {
      const name = conceptText(immunization.vaccineCode, "Unknown vaccine");
      const cvx = conceptCode(immunization.vaccineCode, CVX);
      return {
        id: immunization.id ?? "",
        name,
        isTdap: cvx ? cvx === TDAP_CVX_CODE : /\bTdap\b/i.test(name),
        isTd: cvx ? TD_CVX_CODES.has(cvx) : /\bTd\b/i.test(name),
        date: immunization.occurrenceDateTime,
        dateText: immunization.occurrenceString,
      };
    })
    .sort((a, b) => dateOrder(b.date) - dateOrder(a.date));
}

export function toMedicationSafety(
  record: PatientRecord,
  today: Date,
  medications = toMedications(record),
) {
  return evaluateMedicationSafety(record, medications, today);
}

export function toPatientChart(record: PatientRecord, today = new Date()): PatientChart {
  const observations = toObservationSeries(record);
  const medications = toMedications(record);
  return {
    patient: toDemographics(record, today),
    conditions: toConditions(record),
    medications,
    medicationSafety: toMedicationSafety(record, today, medications),
    allergies: toAllergies(record),
    vitals: observations.filter((series) => series.category === "vital-signs"),
    labs: observations.filter((series) => series.category === "laboratory"),
    encounters: toEncounters(record),
    immunizations: toImmunizations(record),
    notes: toNotes(record),
  };
}

function toObservationPoint(observation: Observation, date: string): ObservationPoint {
  const interpretation = observationInterpretation(observation);
  const components = observation.component ?? [];
  const systolic = components.find((component) => conceptCode(component.code, LOINC) === SYSTOLIC);
  const diastolic = components.find(
    (component) => conceptCode(component.code, LOINC) === DIASTOLIC,
  );
  if (
    systolic?.valueQuantity?.value !== undefined &&
    diastolic?.valueQuantity?.value !== undefined
  ) {
    return {
      date,
      display: `${systolic.valueQuantity.value}/${diastolic.valueQuantity.value} mmHg`,
      value: systolic.valueQuantity.value,
      interpretation,
    };
  }
  if (observation.valueQuantity) {
    return {
      date,
      display: formatQuantity(observation.valueQuantity),
      value: observation.valueQuantity.value,
      interpretation,
    };
  }
  return {
    date,
    display: observation.valueCodeableConcept
      ? conceptText(observation.valueCodeableConcept)
      : (observation.valueString ?? "—"),
    interpretation,
  };
}

function observationCategory(observation: Observation): ObservationSeries["category"] {
  const codes = (observation.category ?? []).map((category) => conceptCode(category));
  if (codes.includes("vital-signs")) return "vital-signs";
  if (codes.includes("laboratory")) return "laboratory";
  return "other";
}

function vitalRank(code: string): number {
  const index = VITAL_ORDER.indexOf(code);
  return index === -1 ? VITAL_ORDER.length : index;
}

function systemLabel(system: string | undefined): string {
  if (!system) return "";
  if (system.includes("snomed")) return "SNOMED";
  if (system.includes("icd-10")) return "ICD-10";
  if (system.includes("loinc")) return "LOINC";
  if (system.includes("rxnorm")) return "RxNorm";
  return system;
}

function activeFirst(a: string, b: string): number {
  return Number(b === "active") - Number(a === "active");
}

function descending(a: string | undefined, b: string | undefined): number {
  return (b ?? "").localeCompare(a ?? "");
}
