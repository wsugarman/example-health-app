import path from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import type { ChatStreamEvent } from "../shared/types";
import { findChartTool } from "./ai/chartTools";
import { DemoAssistant } from "./ai/demoAssistant";
import { createApp } from "./app";
import { PatientRepository } from "./fhir/patientRepository";
import { TODAY, testRecord } from "./test/fixtures";

function testApp() {
  return createApp({
    repository: new PatientRepository([testRecord()]),
    assistant: new DemoAssistant({ now: () => TODAY }),
    now: () => TODAY,
  });
}

function parseEvents(body: string): ChatStreamEvent[] {
  return body
    .split("\n")
    .filter((line) => line.startsWith("data: "))
    .map((line) => JSON.parse(line.slice(6)) as ChatStreamEvent);
}

describe("API", () => {
  it("lists patients", async () => {
    const response = await request(testApp()).get("/api/patients").expect(200);
    expect(response.body).toEqual([
      expect.objectContaining({ id: "test-patient", name: "Alex Q Tester", age: 65 }),
    ]);
  });

  it("returns a patient's chart and 404 for unknown patients", async () => {
    const app = testApp();
    const chart = await request(app).get("/api/patients/test-patient").expect(200);
    expect(chart.body.patient.preferredLanguage).toBe("Spanish");
    expect(chart.body.allergies).toHaveLength(1);

    await request(app).get("/api/patients/nobody").expect(404);
  });

  it("streams a chat answer as server-sent events", async () => {
    const response = await request(testApp())
      .post("/api/patients/test-patient/chat")
      .send({ message: "Any allergies?", conversationId: "conversation-1" })
      .expect(200)
      .expect("Content-Type", /text\/event-stream/);

    const events = parseEvents(response.text);
    expect(events).toContainEqual({
      type: "tool",
      name: "list_allergies",
      label: "Checking allergies",
    });
    expect(
      events.some((event) => event.type === "message" && event.text.includes("Penicillin")),
    ).toBe(true);
    expect(events.at(-1)).toEqual({ type: "done" });
  });

  it("rejects empty chat messages", async () => {
    const response = await request(testApp())
      .post("/api/patients/test-patient/chat")
      .send({ message: "   ", conversationId: "conversation-1" })
      .expect(400);
    expect(response.body.error).toContain("Message is required");
  });

  it("reports which assistant is active", async () => {
    const response = await request(testApp()).get("/api/assistant").expect(200);
    expect(response.body.provider).toBe("demo");
  });

  it("rejects requests addressed to an unknown host name", async () => {
    const response = await request(testApp())
      .post("/api/patients/test-patient/chat")
      .set("Host", "attacker.example:3000")
      .send({ message: "Any allergies?", conversationId: "conversation-1" })
      .expect(403);
    expect(response.body.error).toContain("not allowed");
  });

  it("returns JSON errors without stack traces when the UI middleware fails", async () => {
    const app = createApp({
      repository: new PatientRepository([testRecord()]),
      assistant: new DemoAssistant(),
      ui: [
        () => {
          throw Object.assign(new Error("Bad request"), { status: 400 });
        },
      ],
    });
    const response = await request(app).get("/some/page").expect(400);
    expect(response.body).toEqual({ error: "Bad request" });
  });
});

describe("bundled patient data", () => {
  it("shares the same EU alerts between the chart, tool and demo chat", async () => {
    const repository = await PatientRepository.loadFromDirectory(path.resolve("data/patients"));
    const app = createApp({
      repository,
      assistant: new DemoAssistant({ now: () => TODAY }),
      now: () => TODAY,
    });
    const tool = findChartTool("list_medication_safety_alerts")!;
    for (const id of [
      "eleanor-whitfield",
      "maria-santos",
      "daniel-kim",
      "james-okafor",
      "priya-raman",
    ]) {
      const { body } = await request(app).get(`/api/patients/${id}`).expect(200);
      expect(body.medicationSafety).toEqual(tool.run(repository.get(id)!, {}, { today: TODAY }));
      expect(body.medicationSafety.alerts).toHaveLength(id === "eleanor-whitfield" ? 1 : 0);
      if (id === "maria-santos")
        expect(body.medicationSafety.notEvaluated[0]).toContain("Indexed eGFR");
    }
    const response = await request(app)
      .post("/api/patients/eleanor-whitfield/chat")
      .send({
        message: "Are there any medication safety concerns?",
        conversationId: "training-alerts",
      })
      .expect(200);
    const events = parseEvents(response.text);
    expect(events).toContainEqual(
      expect.objectContaining({ type: "tool", name: "list_medication_safety_alerts" }),
    );
    const reply = events.find((event) => event.type === "message")?.text;
    expect(reply).toContain("Training examples, not clinical guidance");
    expect(reply).toContain("EMA Eliquis");
    expect(reply).toContain("patient-reported");
    expect(reply).toContain("bleeding risk");
  });

  it("loads every bundle in data/patients and maps it to a chart", async () => {
    const repository = await PatientRepository.loadFromDirectory(path.resolve("data/patients"));
    const app = createApp({ repository, assistant: new DemoAssistant() });
    const patients = await request(app).get("/api/patients").expect(200);

    expect(patients.body.length).toBeGreaterThanOrEqual(5);
    for (const patient of patients.body as { id: string }[]) {
      const chart = await request(app).get(`/api/patients/${patient.id}`).expect(200);
      expect(chart.body.patient.name).not.toBe("Unknown patient");
    }
  });
});
