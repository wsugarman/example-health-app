import type {
  AllergyIntolerance,
  Bundle,
  Condition,
  DocumentReference,
  Encounter,
  FhirResource,
  Immunization,
  MedicationRequest,
  Observation,
  Patient,
} from "fhir/r4";

/**
 * Everything we know about one patient, grouped by FHIR resource type.
 * This is the raw FHIR data; see chart.ts for the simplified shapes sent to the UI.
 */
export interface PatientRecord {
  patient: Patient;
  conditions: Condition[];
  medications: MedicationRequest[];
  allergies: AllergyIntolerance[];
  observations: Observation[];
  encounters: Encounter[];
  immunizations: Immunization[];
  documents: DocumentReference[];
}

/** Groups the resources of a single-patient FHIR Bundle into a PatientRecord. */
export function buildPatientRecord(bundle: Bundle<FhirResource>): PatientRecord {
  const resources = (bundle.entry ?? []).flatMap((entry) =>
    entry.resource ? [entry.resource] : [],
  );
  const patient = resources.find(
    (resource): resource is Patient => resource.resourceType === "Patient",
  );
  if (!patient) {
    throw new Error(`Bundle ${bundle.id ?? "(no id)"} does not contain a Patient resource`);
  }

  const ofType = <T extends FhirResource>(type: T["resourceType"]) =>
    resources.filter((resource): resource is T => resource.resourceType === type);

  return {
    patient,
    conditions: ofType<Condition>("Condition"),
    medications: ofType<MedicationRequest>("MedicationRequest"),
    allergies: ofType<AllergyIntolerance>("AllergyIntolerance"),
    observations: ofType<Observation>("Observation"),
    encounters: ofType<Encounter>("Encounter"),
    immunizations: ofType<Immunization>("Immunization"),
    documents: ofType<DocumentReference>("DocumentReference"),
  };
}
