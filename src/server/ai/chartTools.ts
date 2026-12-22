import { z } from "zod";
import type { ImmunizationItem } from "../../shared/types";
import {
  toAllergies,
  toConditions,
  toDemographics,
  toEncounters,
  toImmunizations,
  toMedicationSafety,
  toMedications,
  toNotes,
  toObservationSeries,
} from "../fhir/chart";
import { ageOn } from "../fhir/format";
import type { PatientRecord } from "../fhir/patientRecord";

export interface ChartToolContext {
  today: Date;
}

export type ImmunizationHistory =
  | { message: string }
  | {
      immunizations: Pick<ImmunizationItem, "name" | "date" | "dateText">[];
      routineTetanusBooster: { summary: string; guidance: string };
    };

const TETANUS_GUIDANCE = "https://www.cdc.gov/vaccines/hcp/imz-schedules/adult-notes.html";

function routineTetanusBoosterSummary(
  immunizations: ImmunizationItem[],
  birthDate: string | undefined,
  today: Date,
): string {
  const age = birthDate ? ageOn(birthDate, today) : NaN;
  if (!Number.isFinite(age) || age < 19) {
    return "Not assessed: this routine booster check only applies to adults aged 19 or older.";
  }

  const todayDate = today.toISOString().slice(0, 10);
  const doses = immunizations.filter(({ isTd, isTdap }) => isTd || isTdap);
  const dates = doses.map(({ date }) => date?.slice(0, 10));
  const datedDoses = dates.filter(
    (date): date is string =>
      date !== undefined &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date)) &&
      date <= todayDate,
  );
  const latest = datedDoses.sort().at(-1);
  if (!latest || datedDoses.length !== doses.length) {
    return "Cannot assess the routine Td/Tdap booster interval from the available dose dates.";
  }

  const due = new Date(latest);
  due.setUTCFullYear(due.getUTCFullYear() + 10);
  const dueDate = due.toISOString().slice(0, 10);
  const timing =
    todayDate > dueDate
      ? "Potentially overdue"
      : todayDate === dueDate
        ? "Potentially due today"
        : "Not yet due by the routine 10-year interval";
  return `${timing}: latest recorded Td/Tdap dose ${latest}; 10-year mark ${dueDate}. This assumes the primary series is complete and does not assess pregnancy, wound care, or catch-up needs.`;
}

/**
 * A read-only capability the AI assistant can use to look at the current patient's chart.
 *
 * Tools are always bound to a single patient record by the caller, so the model can never
 * read another patient's data — it has no way to even name another patient.
 */
export interface ChartTool {
  name: string;
  description: string;
  /** Short present-tense text shown in the chat UI while the tool runs. */
  activityLabel: string;
  parameters: z.ZodObject;
  /** Validates the raw arguments against `parameters` and returns JSON-serializable data. */
  run(record: PatientRecord, rawArgs: unknown, context: ChartToolContext): unknown;
}

function defineChartTool<Schema extends z.ZodObject>(definition: {
  name: string;
  description: string;
  activityLabel: string;
  parameters: Schema;
  run(record: PatientRecord, args: z.output<Schema>, context: ChartToolContext): unknown;
}): ChartTool {
  return {
    ...definition,
    run: (record, rawArgs, context) =>
      definition.run(record, definition.parameters.parse(rawArgs ?? {}), context),
  };
}

const statusFilter = z
  .enum(["active", "all"])
  .default("all")
  .describe('"active" for current items only, "all" to include stopped/resolved history');

export const chartTools: ChartTool[] = [
  defineChartTool({
    name: "get_patient_overview",
    description:
      "Get the current patient's demographics, active problems, allergies, and how many records of each type exist. Call this first for broad questions.",
    activityLabel: "Reading the patient overview",
    parameters: z.object({}),
    run: (record, _args, { today }) => ({
      today: today.toISOString().slice(0, 10),
      demographics: toDemographics(record, today),
      allergies: toAllergies(record).map((allergy) => allergy.substance),
      activeMedicationCount: toMedications(record).filter((med) => med.status === "active").length,
      encounterCount: record.encounters.length,
      observationCount: record.observations.length,
      clinicalNoteCount: record.documents.length,
    }),
  }),
  defineChartTool({
    name: "list_conditions",
    description:
      "List the patient's conditions (problem list and encounter diagnoses) with status and onset dates.",
    activityLabel: "Reviewing the problem list",
    parameters: z.object({ status: statusFilter }),
    run: (record, { status }) =>
      toConditions(record).filter((condition) => status === "all" || condition.status === "active"),
  }),
  defineChartTool({
    name: "list_medication_safety_alerts",
    description:
      "Read this chart's EU medication training alerts, supporting evidence, product references and unevaluated checks. Not a complete safety review.",
    activityLabel: "Checking medication safety alerts",
    parameters: z.object({}),
    run: (record, _args, { today }) => toMedicationSafety(record, today),
  }),
  defineChartTool({
    name: "list_medications",
    description:
      "List the patient's medications with dosage instructions, prescriber, and status. Includes patient-reported over-the-counter medications.",
    activityLabel: "Reviewing medications",
    parameters: z.object({ status: statusFilter }),
    run: (record, { status }) =>
      toMedications(record).filter(
        (medication) => status === "all" || medication.status === "active",
      ),
  }),
  defineChartTool({
    name: "list_allergies",
    description: "List the patient's allergies and intolerances with reactions and criticality.",
    activityLabel: "Checking allergies",
    parameters: z.object({}),
    run: (record) => {
      const allergies = toAllergies(record);
      return allergies.length > 0
        ? allergies
        : { message: "No allergies are recorded for this patient." };
    },
  }),
  defineChartTool({
    name: "list_immunizations",
    description:
      "List recorded vaccine doses and dates, newest first. Also screens for a potentially overdue routine adult Td/Tdap booster; does not determine whether other vaccines are due.",
    activityLabel: "Checking immunizations",
    parameters: z.object({}),
    run: (record, _args, { today }): ImmunizationHistory => {
      const immunizations = toImmunizations(record);
      if (immunizations.length === 0) return { message: "No immunizations recorded." };
      return {
        immunizations: immunizations.map(({ name, date, dateText }) => ({ name, date, dateText })),
        routineTetanusBooster: {
          summary: routineTetanusBoosterSummary(immunizations, record.patient.birthDate, today),
          guidance: TETANUS_GUIDANCE,
        },
      };
    },
  }),
  defineChartTool({
    name: "get_observations",
    description:
      "Get vital signs and lab results as time series (oldest to newest) with units, reference ranges, and high/low flags.",
    activityLabel: "Looking at vitals and lab results",
    parameters: z.object({
      category: z.enum(["vital-signs", "laboratory", "all"]).default("all"),
      search: z
        .string()
        .optional()
        .describe(
          'Optional case-insensitive filter on the result name or LOINC code, for example "A1c" or "4548-4"',
        ),
    }),
    run: (record, { category, search }) => {
      const query = search?.trim().toLowerCase();
      return toObservationSeries(record).filter(
        (series) =>
          (category === "all" || series.category === category) &&
          (!query ||
            series.name.toLowerCase().includes(query) ||
            series.code.toLowerCase() === query),
      );
    },
  }),
  defineChartTool({
    name: "list_encounters",
    description:
      "List the patient's visits (office, telehealth, emergency, inpatient), most recent first.",
    activityLabel: "Reviewing visit history",
    parameters: z.object({ limit: z.number().int().min(1).max(50).default(10) }),
    run: (record, { limit }) => toEncounters(record).slice(0, limit),
  }),
  defineChartTool({
    name: "read_clinical_notes",
    description:
      "Read the full text of the patient's clinical notes (progress notes, discharge summaries), most recent first.",
    activityLabel: "Reading clinical notes",
    parameters: z.object({ limit: z.number().int().min(1).max(10).default(3) }),
    run: (record, { limit }) => toNotes(record).slice(0, limit),
  }),
];

export function findChartTool(name: string): ChartTool | undefined {
  return chartTools.find((tool) => tool.name === name);
}
