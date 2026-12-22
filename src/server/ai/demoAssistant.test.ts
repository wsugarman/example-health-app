import { describe, expect, it } from "vitest";
import type { ChatStreamEvent } from "../../shared/types";
import { TODAY, testRecord } from "../test/fixtures";
import { DemoAssistant } from "./demoAssistant";

async function ask(message: string) {
  const events: ChatStreamEvent[] = [];
  await new DemoAssistant({ now: () => TODAY }).chat(
    {
      conversationId: "test-conversation",
      record: testRecord(),
      message,
      signal: new AbortController().signal,
    },
    (event) => events.push(event),
  );
  const final = events.find((event) => event.type === "message");
  return { events, text: final?.type === "message" ? final.text : "" };
}

describe("DemoAssistant", () => {
  it("answers medication questions with the medication tool", async () => {
    const { events, text } = await ask("What meds is she taking?");

    expect(events).toContainEqual({
      type: "tool",
      name: "list_medications",
      label: "Reviewing medications",
    });
    expect(text).toContain("**Ibuprofen 200 mg tablet**");
    expect(text).toContain("_(patient-reported)_");
    expect(text).not.toContain("Glipizide");
  });

  it("highlights the lab the user asked about with first and latest values", async () => {
    const { text } = await ask("How is her A1c trending?");
    expect(text).toContain("**Hemoglobin A1c:** 6.9% (2025-06-01) → 8.2% (2026-11-01) ⚠️ high");
  });

  it("uses the immunizations tool for vaccine questions without guessing overdue status", async () => {
    const { events, text } = await ask(
      "What is her vaccine history, and are any boosters overdue?",
    );

    expect(events[0]).toEqual({
      type: "tool",
      name: "list_immunizations",
      label: "Checking immunizations",
    });
    expect(text).toContain("**Influenza vaccine** — 2025-10-01");
    expect(text).toContain("Cannot assess the routine Td/Tdap booster interval");
  });

  it("can answer several topics in one question", async () => {
    const { events } = await ask("What are her vitals and allergies?");
    const tools = events.flatMap((event) => (event.type === "tool" ? [event.name] : []));
    expect(tools).toEqual(["list_allergies", "get_observations"]);
  });

  it("falls back to an overview for open-ended questions", async () => {
    const { events, text } = await ask("Tell me about this patient");

    expect(events[0]).toMatchObject({ type: "tool", name: "get_patient_overview" });
    expect(text).toContain("**Alex Q Tester** is a 65-year-old female.");
  });

  it("streams deltas that add up to the final message", async () => {
    const { events, text } = await ask("Any allergies?");
    const streamed = events
      .flatMap((event) => (event.type === "delta" ? [event.text] : []))
      .join("");
    expect(streamed).toBe(text);
  });
});
