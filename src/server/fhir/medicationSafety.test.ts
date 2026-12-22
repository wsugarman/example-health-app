import type { Observation } from "fhir/r4";
import { describe, expect, it } from "vitest";
import { TODAY, testRecord } from "../test/fixtures";
import { toMedicationSafety } from "./chart";

function gfr(value: number, date = "2020-01-01"): Observation {
  return {
    resourceType: "Observation",
    status: "final",
    category: [{ coding: [{ code: "laboratory" }] }],
    code: { text: "GFR" },
    effectiveDateTime: date,
    valueQuantity: { value, unit: "mL/min" },
  };
}

function example(value: number, mg: number) {
  const record = testRecord();
  record.observations = [gfr(value)];
  record.medications[0]!.dosageInstruction = [
    {
      doseAndRate: [{ doseQuantity: { value: mg, unit: "mg" } }],
      timing: { repeat: { frequency: 2, period: 1, periodUnit: "d" } },
    },
  ];
  return record;
}

describe("EU medication training checks", () => {
  it.each([
    ["Apixaban", "Eliquis"],
    ["Rivaroxaban", "Xarelto"],
    ["Edoxaban", "Lixiana"],
  ])("cites the individual EU warning for %s alongside the renal alert", (drug, source) => {
    const record = example(30, 750);
    record.medications.push({
      resourceType: "MedicationRequest",
      subject: { reference: "Patient/test-patient" },
      intent: "order",
      status: "active",
      medicationCodeableConcept: { text: `${drug} oral tablet` },
    });
    const { alerts } = toMedicationSafety(record, TODAY);
    expect(alerts).toMatchObject([
      {
        rule: "nsaid-anticoagulant",
        medications: expect.arrayContaining([expect.stringContaining("patient-reported")]),
        sources: [{ title: expect.stringContaining(source) }],
      },
      {
        rule: "metformin-gfr",
        reason: expect.stringContaining("1500 mg/day"),
        gfr: { date: "2020-01-01", value: 30 },
      },
    ]);
  });

  it("does not extrapolate to unsupported anticoagulants, topical products, stopped drugs or children", () => {
    const record = testRecord();
    const drug = record.medications[2]!;
    drug.medicationCodeableConcept = { text: "Apixaban oral tablet" };
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
    drug.status = "active";
    drug.medicationCodeableConcept.text = "Warfarin oral tablet";
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
    drug.medicationCodeableConcept.text = "Apixaban oral tablet";
    record.medications[1]!.medicationCodeableConcept = { text: "Diclofenac topical gel" };
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
    record.medications[1]!.medicationCodeableConcept.text = "Naproxen oral tablet";
    record.patient.birthDate = "2014-01-01";
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
  });

  it("distinguishes contraindication below 30 from the dose threshold and does not infer a dose", () => {
    const record = testRecord();
    record.observations = [gfr(29)];
    expect(toMedicationSafety(record, TODAY).alerts[0]?.reason).toContain("contraindicates");
    record.observations = [gfr(30)];
    expect(toMedicationSafety(record, TODAY).notEvaluated[0]).toContain("daily dose");
    expect(toMedicationSafety(example(44, 500), TODAY).alerts).toEqual([]);
    expect(toMedicationSafety(example(45, 1000), TODAY).alerts).toEqual([]);
  });

  it("never falls back to an older low value when a newer result is normal or unusable", () => {
    const record = example(21, 1000);
    const newer = gfr(60, "2026-09-01");
    record.observations.unshift(newer);
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
    newer.valueQuantity = { value: 24, unit: "mL/min/1.73m2" };
    expect(toMedicationSafety(record, TODAY).alerts).toEqual([]);
    delete newer.effectiveDateTime;
    expect(toMedicationSafety(record, TODAY).notEvaluated).toHaveLength(1);
  });
});
