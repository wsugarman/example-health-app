import { describe, expect, it } from "vitest";
import type { MedicationItem, ObservationSeries } from "../../shared/types";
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
});
