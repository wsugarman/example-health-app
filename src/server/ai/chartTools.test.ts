import { beforeAll, describe, expect, it } from "vitest";
import type { MedicationItem, ObservationSeries } from "../../shared/types";
import { PatientRepository } from "../fhir/patientRepository";
import { TODAY, testRecord } from "../test/fixtures";
import { chartTools, findChartTool } from "./chartTools";

const context = { today: TODAY };

function runTool(name: string, args: unknown = {}) {
  const tool = findChartTool(name);
  if (!tool) throw new Error(`Missing tool ${name}`);
  return tool.run(testRecord(), args, context);
}

describe("chart tools", () => {
  it("never let the model choose which patient to read", () => {
    for (const tool of chartTools) {
      const parameterNames = Object.keys(tool.parameters.shape);
      expect(
        parameterNames.filter((name) => /patient|person|subject|mrn/i.test(name)),
        tool.name,
      ).toEqual([]);
    }
  });

  it("filters medications by status", () => {
    const active = runTool("list_medications", { status: "active" }) as MedicationItem[];
    const all = runTool("list_medications") as MedicationItem[];

    expect(active.map((med) => med.name)).not.toContain("Glipizide 5 mg tablet");
    expect(all).toHaveLength(3);
  });

  it("searches observations by name or LOINC code", () => {
    const byName = runTool("get_observations", { search: "a1c" }) as ObservationSeries[];
    const byCode = runTool("get_observations", { search: "4548-4" }) as ObservationSeries[];

    expect(byName.map((series) => series.name)).toEqual(["Hemoglobin A1c"]);
    expect(byCode).toEqual(byName);
  });

  it("rejects invalid arguments", () => {
    expect(() => runTool("list_medications", { status: "everything" })).toThrow();
  });

  it("returns a message instead of an empty list when there are no allergies", () => {
    const record = { ...testRecord(), allergies: [] };
    expect(findChartTool("list_allergies")!.run(record, {}, context)).toEqual({
      message: "No allergies are recorded for this patient.",
    });
  });

  describe("list_immunizations", () => {
    let repository: PatientRepository;
    beforeAll(async () => {
      repository = await PatientRepository.loadFromDirectory("data/patients");
    });

    it("lists vaccine doses newest first and flags a potentially overdue adult booster", () => {
      const record = repository.get("james-okafor")!;
      const tool = findChartTool("list_immunizations")!;
      expect(tool.run(record, {}, context)).toMatchObject({
        immunizations: [
          { date: "2025-10-09T08:57:00-04:00" },
          { date: "2025-10-09T08:55:00-04:00" },
          { name: "Tdap", date: "2019-06-18T11:00:00-04:00" },
        ],
        routineTetanusBooster: { summary: expect.stringContaining("Not yet due") },
      });
      expect(tool.run(record, {}, { today: new Date("2030-01-01T12:00:00Z") })).toMatchObject({
        routineTetanusBooster: { summary: expect.stringContaining("Potentially overdue") },
      });
    });

    it("counts a newer Td dose toward the routine ten-year interval", () => {
      const record = repository.get("james-okafor")!;
      const withTd = {
        ...record,
        immunizations: [
          ...record.immunizations,
          {
            resourceType: "Immunization" as const,
            status: "completed" as const,
            vaccineCode: { coding: [{ system: "http://hl7.org/fhir/sid/cvx", code: "113" }] },
            patient: { reference: "Patient/james-okafor" },
            occurrenceDateTime: "2026-03-01",
          },
        ],
      };
      expect(
        findChartTool("list_immunizations")!.run(withTd, {}, { today: new Date("2030-01-01") }),
      ).toMatchObject({
        routineTetanusBooster: { summary: expect.stringContaining("10-year mark 2036-03-01") },
      });
    });

    it("does not infer overdue status from absent dose dates or empty history", () => {
      const tool = findChartTool("list_immunizations")!;
      expect(tool.run(testRecord(), {}, context)).toMatchObject({
        routineTetanusBooster: { summary: expect.stringContaining("Cannot assess") },
      });
      expect(tool.run({ ...testRecord(), immunizations: [] }, {}, context)).toEqual({
        message: "No immunizations recorded.",
      });
    });
  });
});
