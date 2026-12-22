// API contracts shared by the Express server and the React client.
// The server maps raw FHIR resources into these simplified, UI-friendly shapes.

export type Interpretation = "normal" | "high" | "low" | "critical" | "abnormal";

export interface PatientSummary {
  id: string;
  name: string;
  gender: string;
  birthDate: string;
  age: number;
  mrn: string;
  /** Names of active problems, used as a quick preview in the patient list. */
  activeProblems: string[];
}

export interface PatientDemographics extends PatientSummary {
  phone?: string;
  email?: string;
  address?: string;
  preferredLanguage?: string;
  primaryCareProvider?: string;
}

export interface ConditionItem {
  id: string;
  name: string;
  status: string;
  category: "problem-list" | "encounter-diagnosis" | "other";
  onset?: string;
  resolved?: string;
  codes: string[];
  note?: string;
}

export interface MedicationItem {
  id: string;
  name: string;
  status: string;
  dosage?: string;
  prescriber?: string;
  authoredOn?: string;
  reason?: string;
  asNeeded: boolean;
  /** True when the patient reported taking it (for example an over-the-counter drug). */
  patientReported: boolean;
}

export interface AllergyItem {
  id: string;
  substance: string;
  category?: string;
  criticality?: string;
  reactions: string[];
  severity?: string;
}

export interface ObservationPoint {
  date: string;
  /** Human-readable value including units, for example "138/86 mmHg" or "8.2 %". */
  display: string;
  /** Numeric value when there is one (systolic value for blood pressure). */
  value?: number;
  interpretation?: Interpretation;
}

export interface ObservationSeries {
  /** LOINC code (or the observation's text when no code is available). */
  code: string;
  name: string;
  category: "vital-signs" | "laboratory" | "other";
  unit?: string;
  referenceRange?: string;
  /** Data points sorted oldest to newest. */
  points: ObservationPoint[];
}

export interface EncounterItem {
  id: string;
  type: string;
  class: string;
  start: string;
  end?: string;
  provider?: string;
  location?: string;
  reason?: string;
}

export interface ImmunizationItem {
  id: string;
  name: string;
  isTdap: boolean;
  isTd: boolean;
  date?: string;
  dateText?: string;
}

export interface NoteItem {
  id: string;
  title: string;
  type: string;
  date: string;
  author?: string;
  text: string;
}

export interface MedicationSafetyAlert {
  rule: "nsaid-anticoagulant" | "metformin-gfr";
  reason: string;
  medications: string[];
  gfr?: { value: number; date: string; unit: "mL/min" };
  sources: { title: string; url: string; reviewed: string }[];
}

export interface MedicationSafety {
  label: string;
  alerts: MedicationSafetyAlert[];
  notEvaluated: string[];
  message?: string;
}

export interface PatientChart {
  medicationSafety: MedicationSafety;
  patient: PatientDemographics;
  conditions: ConditionItem[];
  medications: MedicationItem[];
  allergies: AllergyItem[];
  vitals: ObservationSeries[];
  labs: ObservationSeries[];
  encounters: EncounterItem[];
  immunizations: ImmunizationItem[];
  notes: NoteItem[];
}

export type AssistantProvider = "copilot" | "demo";

export interface AssistantStatus {
  provider: AssistantProvider;
  /** Short human-readable explanation, for example who is signed in or why demo mode is active. */
  detail: string;
  model?: string;
}

export interface ChatRequest {
  message: string;
  conversationId: string;
}

/** Events streamed (as server-sent events) from POST /api/patients/:id/chat. */
export type ChatStreamEvent =
  | { type: "delta"; messageId: string; text: string }
  | { type: "message"; messageId: string; text: string }
  | { type: "tool"; name: string; label: string }
  | { type: "error"; message: string }
  | { type: "done" };
