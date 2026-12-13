import type { Bundle, FhirResource } from "fhir/r4";
import { buildPatientRecord, type PatientRecord } from "../fhir/patientRecord";

/** A small, hand-written patient used by unit tests so they don't depend on data/patients. */
export const TODAY = new Date("2026-12-01T12:00:00Z");

const patient = { reference: "Patient/test-patient" };
const LOINC = "http://loinc.org";
const vitalSigns = [
  {
    coding: [
      { system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "vital-signs" },
    ],
  },
];
const laboratory = [
  {
    coding: [
      { system: "http://terminology.hl7.org/CodeSystem/observation-category", code: "laboratory" },
    ],
  },
];
const problemList = [
  {
    coding: [
      {
        system: "http://terminology.hl7.org/CodeSystem/condition-category",
        code: "problem-list-item",
      },
    ],
  },
];
const active = {
  coding: [{ system: "http://terminology.hl7.org/CodeSystem/condition-clinical", code: "active" }],
};

function bloodPressure(
  id: string,
  date: string,
  systolic: number,
  diastolic: number,
): FhirResource {
  return {
    resourceType: "Observation",
    id,
    status: "final",
    category: vitalSigns,
    code: { coding: [{ system: LOINC, code: "85354-9" }], text: "Blood pressure panel" },
    subject: patient,
    effectiveDateTime: date,
    component: [
      {
        code: { coding: [{ system: LOINC, code: "8480-6" }] },
        valueQuantity: { value: systolic, unit: "mmHg" },
      },
      {
        code: { coding: [{ system: LOINC, code: "8462-4" }] },
        valueQuantity: { value: diastolic, unit: "mmHg" },
      },
    ],
  };
}

function a1c(id: string, date: string, value: number, flag: "N" | "H"): FhirResource {
  return {
    resourceType: "Observation",
    id,
    status: "final",
    category: laboratory,
    code: { coding: [{ system: LOINC, code: "4548-4" }], text: "Hemoglobin A1c" },
    subject: patient,
    effectiveDateTime: date,
    valueQuantity: { value, unit: "%" },
    referenceRange: [{ high: { value: 5.7, unit: "%" } }],
    interpretation: [{ coding: [{ code: flag }] }],
  };
}

export function testBundle(): Bundle<FhirResource> {
  const resources: FhirResource[] = [
    {
      resourceType: "Patient",
      id: "test-patient",
      identifier: [
        { type: { text: "MRN" }, system: "https://example-health.test/mrn", value: "EH-000001" },
      ],
      name: [{ use: "official", family: "Tester", given: ["Alex", "Q"] }],
      gender: "female",
      birthDate: "1960-12-15",
      telecom: [{ system: "phone", value: "555-0100" }],
      communication: [{ language: { text: "Spanish" }, preferred: true }],
      generalPractitioner: [{ display: "Dr. Example" }],
    },
    {
      resourceType: "Condition",
      id: "test-patient-cond-1",
      clinicalStatus: active,
      category: problemList,
      code: {
        coding: [
          { system: "http://snomed.info/sct", code: "44054006" },
          { system: "http://hl7.org/fhir/sid/icd-10-cm", code: "E11.9" },
        ],
        text: "Type 2 diabetes mellitus",
      },
      subject: patient,
      onsetDateTime: "2015-03-01",
    },
    {
      resourceType: "Condition",
      id: "test-patient-cond-2",
      clinicalStatus: { coding: [{ code: "resolved" }] },
      category: [{ coding: [{ code: "encounter-diagnosis" }] }],
      code: { text: "Acute bronchitis" },
      subject: patient,
      onsetDateTime: "2025-01-10",
      abatementDateTime: "2025-02-01",
    },
    {
      resourceType: "MedicationRequest",
      id: "test-patient-med-1",
      status: "active",
      intent: "order",
      medicationCodeableConcept: { text: "Metformin 500 mg tablet" },
      subject: patient,
      authoredOn: "2024-05-01",
      requester: { display: "Dr. Example" },
      dosageInstruction: [{ text: "Take 1 tablet twice daily" }],
    },
    {
      resourceType: "MedicationRequest",
      id: "test-patient-med-2",
      status: "active",
      intent: "order",
      reportedBoolean: true,
      medicationCodeableConcept: { text: "Ibuprofen 200 mg tablet" },
      subject: patient,
      authoredOn: "2026-09-01",
      dosageInstruction: [{ text: "As needed for pain", asNeededBoolean: true }],
    },
    {
      resourceType: "MedicationRequest",
      id: "test-patient-med-3",
      status: "stopped",
      intent: "order",
      medicationCodeableConcept: { text: "Glipizide 5 mg tablet" },
      subject: patient,
      authoredOn: "2020-01-01",
    },
    {
      resourceType: "AllergyIntolerance",
      id: "test-patient-alg-1",
      patient,
      criticality: "high",
      category: ["medication"],
      code: { text: "Penicillin" },
      reaction: [{ manifestation: [{ text: "Hives" }], severity: "moderate" }],
    },
    bloodPressure("test-patient-obs-1", "2025-06-01T09:00:00Z", 142, 88),
    bloodPressure("test-patient-obs-2", "2026-11-01T09:00:00Z", 128, 80),
    a1c("test-patient-obs-3", "2026-11-01T09:00:00Z", 8.2, "H"),
    a1c("test-patient-obs-4", "2025-06-01T09:00:00Z", 6.9, "N"),
    {
      resourceType: "Encounter",
      id: "test-patient-enc-1",
      status: "finished",
      class: { code: "AMB", display: "ambulatory" },
      type: [{ text: "Follow-up visit" }],
      subject: patient,
      period: { start: "2026-11-01T09:00:00Z", end: "2026-11-01T09:30:00Z" },
      participant: [{ individual: { display: "Dr. Example" } }],
      reasonCode: [{ text: "Diabetes follow-up" }],
    },
    {
      resourceType: "Encounter",
      id: "test-patient-enc-2",
      status: "finished",
      class: { code: "EMER", display: "emergency" },
      type: [{ text: "Emergency visit" }],
      subject: patient,
      period: { start: "2025-01-10T20:00:00Z" },
    },
    {
      resourceType: "Immunization",
      id: "test-patient-imm-1",
      status: "completed",
      vaccineCode: { text: "Influenza vaccine" },
      patient,
      occurrenceDateTime: "2025-10-01",
    },
    {
      resourceType: "DocumentReference",
      id: "test-patient-doc-1",
      status: "current",
      type: { text: "Progress note" },
      subject: patient,
      date: "2026-11-01T10:00:00Z",
      author: [{ display: "Dr. Example" }],
      description: "Diabetes follow-up note",
      content: [
        {
          attachment: {
            contentType: "text/plain",
            data: Buffer.from("A1c rising. Discussed diet.", "utf8").toString("base64"),
          },
        },
      ],
      context: { encounter: [{ reference: "Encounter/test-patient-enc-1" }] },
    },
  ];
  return {
    resourceType: "Bundle",
    id: "test-patient-bundle",
    type: "collection",
    entry: resources.map((resource) => ({
      fullUrl: `https://example-health.test/fhir/${resource.resourceType}/${resource.id}`,
      resource,
    })),
  };
}

export function testRecord(): PatientRecord {
  return buildPatientRecord(testBundle());
}
