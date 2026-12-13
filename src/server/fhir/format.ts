import type { CodeableConcept, Observation, Patient, Quantity } from "fhir/r4";
import type { Interpretation } from "../../shared/types";

/** Best human-readable label for a CodeableConcept. */
export function conceptText(concept: CodeableConcept | undefined, fallback = "Unknown"): string {
  return concept?.text ?? concept?.coding?.[0]?.display ?? concept?.coding?.[0]?.code ?? fallback;
}

/** Returns the first code of a CodeableConcept, optionally limited to one code system. */
export function conceptCode(
  concept: CodeableConcept | undefined,
  system?: string,
): string | undefined {
  return concept?.coding?.find((coding) => !system || coding.system === system)?.code;
}

export function formatPatientName(patient: Patient): string {
  const name = patient.name?.find((candidate) => candidate.use === "official") ?? patient.name?.[0];
  if (!name) return "Unknown patient";
  if (name.text) return name.text;
  return [...(name.given ?? []), name.family].filter(Boolean).join(" ");
}

export function ageOn(birthDate: string, today: Date): number {
  const birth = new Date(`${birthDate.slice(0, 10)}T00:00:00Z`);
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age -= 1;
  return age;
}

export function formatQuantity(quantity: Quantity | undefined): string {
  if (quantity?.value === undefined) return "—";
  const unit = quantity.unit ?? quantity.code ?? "";
  if (!unit) return String(quantity.value);
  // "8.2%" and "80/min" read better without a space; "84 kg" needs one.
  return unit === "%" || unit.startsWith("/")
    ? `${quantity.value}${unit}`
    : `${quantity.value} ${unit}`;
}

const INTERPRETATIONS: Record<string, Interpretation> = {
  N: "normal",
  H: "high",
  HU: "high",
  L: "low",
  LU: "low",
  HH: "critical",
  LL: "critical",
  AA: "critical",
  A: "abnormal",
};

export function observationInterpretation(observation: Observation): Interpretation | undefined {
  const code = conceptCode(observation.interpretation?.[0]);
  return code ? INTERPRETATIONS[code] : undefined;
}

export function referenceRangeText(observation: Observation): string | undefined {
  const range = observation.referenceRange?.[0];
  if (!range) return undefined;
  if (range.text) return range.text;
  const unit = range.low?.unit ?? range.high?.unit ?? "";
  if (range.low?.value !== undefined && range.high?.value !== undefined) {
    return `${range.low.value}–${range.high.value} ${unit}`.trim();
  }
  if (range.low?.value !== undefined) return `≥ ${range.low.value} ${unit}`.trim();
  if (range.high?.value !== undefined) return `≤ ${range.high.value} ${unit}`.trim();
  return undefined;
}

export function decodeBase64Text(data: string | undefined): string {
  return data ? Buffer.from(data, "base64").toString("utf8") : "";
}
