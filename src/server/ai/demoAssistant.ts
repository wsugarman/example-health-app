import { randomUUID } from "node:crypto";
import type {
  AllergyItem,
  ConditionItem,
  EncounterItem,
  MedicationItem,
  MedicationSafety,
  NoteItem,
  ObservationSeries,
} from "../../shared/types";
import type { PatientRecord } from "../fhir/patientRecord";
import type { ChatAssistant, ChatEventSink, ChatTurn } from "./assistant";
import { findChartTool, type ChartToolContext, type ImmunizationHistory } from "./chartTools";

export interface DemoAssistantOptions {
  /** Why demo mode is active; shown in the UI. */
  reason?: string;
  /** Delay between streamed chunks, to mimic a real model. Use 0 in tests. */
  chunkDelayMs?: number;
  now?: () => Date;
}

interface Intent {
  pattern: RegExp;
  tool: string;
  args?: Record<string, unknown>;
  render: (data: unknown, message: string) => string;
}

const INTENTS: Intent[] = [
  {
    pattern:
      /\b(alerts?|interactions?|medication safety|drug safety|bleeding risk|safety concerns?)\b/i,
    tool: "list_medication_safety_alerts",
    render: (data) => renderMedicationSafety(data as MedicationSafety),
  },
  {
    pattern: /\b(immuniz\w*|immunis\w*|vaccin\w*|shots?|boosters?|tdap|td|tetanus)\b/i,
    tool: "list_immunizations",
    render: (data) => renderImmunizations(data as ImmunizationHistory),
  },
  {
    pattern: /\b(med|meds|medication|medications|drug|drugs|prescri\w*|taking)\b/i,
    tool: "list_medications",
    args: { status: "active" },
    render: (data) => renderMedications(data as MedicationItem[]),
  },
  {
    pattern: /\ballerg\w*/i,
    tool: "list_allergies",
    render: (data) => renderAllergies(data as AllergyItem[] | { message: string }),
  },
  {
    pattern: /\b(condition|conditions|problem|problems|diagnos\w*|history)\b/i,
    tool: "list_conditions",
    render: (data) => renderConditions(data as ConditionItem[]),
  },
  {
    pattern:
      /\b(lab|labs|result|results|a1c|egfr|kidney|creatinine|cholesterol|ldl|tsh|thyroid|hemoglobin|ferritin|bnp|potassium|trend\w*)\b/i,
    tool: "get_observations",
    args: { category: "laboratory" },
    render: (data, message) =>
      renderObservations(data as ObservationSeries[], message, "lab results"),
  },
  {
    pattern:
      /\b(vital|vitals|blood pressure|bp|weight|heart rate|pulse|bmi|height|temperature|oxygen|spo2|peak flow|growth)\b/i,
    tool: "get_observations",
    args: { category: "vital-signs" },
    render: (data, message) =>
      renderObservations(data as ObservationSeries[], message, "vital signs"),
  },
  {
    pattern: /\b(visit|visits|encounter|encounters|seen|appointment\w*|admission|er|ed)\b/i,
    tool: "list_encounters",
    args: { limit: 5 },
    render: (data) => renderEncounters(data as EncounterItem[]),
  },
  {
    pattern: /\b(note|notes|documentation|wrote|written)\b/i,
    tool: "read_clinical_notes",
    args: { limit: 1 },
    render: (data) => renderNotes(data as NoteItem[]),
  },
];

const DEMO_BANNER =
  "> **Demo mode** — GitHub Copilot isn't connected, so this answer was assembled with simple keyword rules. " +
  "Run `npm run doctor` to connect Copilot for real AI answers.";

/**
 * A deterministic, offline stand-in for the AI assistant. It uses the same chart tools as
 * Copilot but picks them with keyword rules. Useful for UI work, tests, and as a fallback
 * when Copilot isn't available — and as a "before AI" comparison in the lab.
 */
export class DemoAssistant implements ChatAssistant {
  readonly provider = "demo" as const;
  private readonly options: DemoAssistantOptions;

  constructor(options: DemoAssistantOptions = {}) {
    this.options = options;
  }

  status() {
    return {
      provider: this.provider,
      detail: this.options.reason ?? "Demo mode (offline rules, no AI)",
    };
  }

  async chat({ record, message, signal }: ChatTurn, emit: ChatEventSink): Promise<void> {
    const context: ChartToolContext = { today: this.options.now?.() ?? new Date() };
    const matched = INTENTS.filter((intent) => intent.pattern.test(message));
    const sections: string[] = [];

    if (matched.length === 0) {
      sections.push(
        renderOverview(this.runTool("get_patient_overview", {}, record, context, emit)),
      );
    }
    for (const intent of matched) {
      const data = this.runTool(intent.tool, intent.args ?? {}, record, context, emit);
      sections.push(intent.render(data, message));
    }

    const text = [DEMO_BANNER, ...sections].join("\n\n");
    const messageId = randomUUID();
    for (const chunk of text.match(/\S+\s*/g) ?? []) {
      if (signal.aborted) return;
      emit({ type: "delta", messageId, text: chunk });
      if (this.options.chunkDelayMs) await sleep(this.options.chunkDelayMs);
    }
    emit({ type: "message", messageId, text });
  }

  async endConversation(): Promise<void> {}

  async dispose(): Promise<void> {}

  private runTool(
    name: string,
    args: Record<string, unknown>,
    record: PatientRecord,
    context: ChartToolContext,
    emit: ChatEventSink,
  ): unknown {
    const tool = findChartTool(name);
    if (!tool) throw new Error(`Unknown chart tool ${name}`);
    emit({ type: "tool", name, label: tool.activityLabel });
    return tool.run(record, args, context);
  }
}

function renderOverview(data: unknown): string {
  const overview = data as {
    demographics: { name: string; age: number; gender: string; activeProblems: string[] };
    allergies: string[];
    activeMedicationCount: number;
    encounterCount: number;
  };
  const { demographics } = overview;
  return [
    `**${demographics.name}** is a ${demographics.age}-year-old ${demographics.gender}.`,
    `- **Active problems:** ${list(demographics.activeProblems)}`,
    `- **Allergies:** ${list(overview.allergies, "No known allergies")}`,
    `- **Active medications:** ${overview.activeMedicationCount}`,
    `- **Visits on file:** ${overview.encounterCount}`,
    "",
    "_Try asking about medications, allergies, vaccines, lab results, vitals, visits, or notes._",
  ].join("\n");
}

function renderMedicationSafety(safety: MedicationSafety): string {
  const lines = [`**Medication safety alerts — ${safety.label}**`];
  if (safety.message) lines.push(safety.message);
  for (const { reason, medications, gfr, sources } of safety.alerts) {
    const lab = gfr ? ` GFR: ${gfr.value} ${gfr.unit} [Lab · ${gfr.date}].` : "";
    const citations = sources.map(({ title, url }) => `[${title}](${url})`).join("; ");
    lines.push(
      `- ${reason} ${medications.join("; ")} [Medication list].${lab} EU source: ${citations}`,
    );
  }
  for (const gap of safety.notEvaluated) lines.push(`- Not evaluated: ${gap}`);
  return lines.join("\n");
}

function renderMedications(medications: MedicationItem[]): string {
  if (medications.length === 0) return "**Active medications:** none recorded.";
  const lines = medications.map(
    (med) =>
      `- **${med.name}** — ${med.dosage ?? "no dosage instructions"}${med.patientReported ? " _(patient-reported)_" : ""}`,
  );
  return ["**Active medications**", ...lines].join("\n");
}

function renderAllergies(data: AllergyItem[] | { message: string }): string {
  if (!Array.isArray(data)) return `**Allergies:** ${data.message}`;
  const lines = data.map(
    (allergy) =>
      `- **${allergy.substance}** — ${list(allergy.reactions, "reaction not recorded")}` +
      (allergy.criticality ? ` (${allergy.criticality} criticality)` : ""),
  );
  return ["**Allergies**", ...lines].join("\n");
}

function renderImmunizations(data: ImmunizationHistory): string {
  const limitation = "Other vaccines' due dates are not assessed by this tool.";
  if ("message" in data) {
    return `**Immunizations:** ${data.message} Overdue status cannot be determined from the chart.`;
  }
  const lines = data.immunizations.map(
    ({ name, date, dateText }) =>
      `- **${name}** — ${date ? day(date) : (dateText ?? "date not recorded")}`,
  );
  const { summary, guidance } = data.routineTetanusBooster;
  return [
    "**Recorded immunizations**",
    ...lines,
    "",
    `**Routine adult tetanus booster:** ${summary} [CDC guidance](${guidance}). ${limitation}`,
  ].join("\n");
}

function renderConditions(conditions: ConditionItem[]): string {
  if (conditions.length === 0) return "**Conditions:** none recorded.";
  const lines = conditions.map(
    (condition) =>
      `- **${condition.name}** — ${condition.status}${condition.onset ? ` since ${day(condition.onset)}` : ""}`,
  );
  return ["**Conditions**", ...lines].join("\n");
}

function renderObservations(series: ObservationSeries[], message: string, label: string): string {
  const words = message.toLowerCase();
  const mentioned = series.filter((entry) =>
    entry.name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .some((word) => word.length >= 3 && words.includes(word)),
  );
  const shown = mentioned.length > 0 ? mentioned : series;
  if (shown.length === 0) return `**${capitalize(label)}:** none recorded.`;
  const lines = shown.map((entry) => {
    const first = entry.points[0];
    const latest = entry.points.at(-1);
    if (!first || !latest) return `- **${entry.name}:** no values`;
    const flag =
      latest.interpretation && latest.interpretation !== "normal"
        ? ` ⚠️ ${latest.interpretation}`
        : "";
    return first === latest
      ? `- **${entry.name}:** ${latest.display} (${day(latest.date)})${flag}`
      : `- **${entry.name}:** ${first.display} (${day(first.date)}) → ${latest.display} (${day(latest.date)})${flag}`;
  });
  return [`**${capitalize(label)}** (first → latest)`, ...lines].join("\n");
}

function renderEncounters(encounters: EncounterItem[]): string {
  if (encounters.length === 0) return "**Recent visits:** none recorded.";
  const lines = encounters.map(
    (visit) =>
      `- ${day(visit.start)} — **${visit.type}**${visit.provider ? ` with ${visit.provider}` : ""}${visit.reason ? ` (${visit.reason})` : ""}`,
  );
  return ["**Recent visits**", ...lines].join("\n");
}

function renderNotes(notes: NoteItem[]): string {
  const note = notes[0];
  if (!note) return "**Clinical notes:** none on file.";
  const excerpt = note.text.length > 400 ? `${note.text.slice(0, 400)}…` : note.text;
  return `**Most recent note:** ${note.title} (${day(note.date)}${note.author ? `, ${note.author}` : ""})\n\n> ${excerpt.replace(/\n+/g, "\n> ")}`;
}

function list(items: string[], empty = "none"): string {
  return items.length > 0 ? items.join(", ") : empty;
}

function day(date: string): string {
  return date.slice(0, 10);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
