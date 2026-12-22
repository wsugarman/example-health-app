import { describe, expect, it } from "vitest";
import { TODAY, testRecord } from "../test/fixtures";
import {
  toImmunizations,
  toMedications,
  toNotes,
  toObservationSeries,
  toPatientChart,
  toPatientSummary,
} from "./chart";

describe("chart mapping", () => {
  it("summarizes demographics with age as of today and only active problem-list items", () => {
    expect(toPatientSummary(testRecord(), TODAY)).toEqual({
      id: "test-patient",
      name: "Alex Q Tester",
      gender: "female",
      birthDate: "1960-12-15",
      age: 65,
      mrn: "EH-000001",
      activeProblems: ["Type 2 diabetes mellitus"],
    });
  });

  it("lists active medications first and flags patient-reported and as-needed drugs", () => {
    const medications = toMedications(testRecord());

    expect(medications.map((med) => med.name)).toEqual([
      "Ibuprofen 200 mg tablet",
      "Metformin 500 mg tablet",
      "Glipizide 5 mg tablet",
    ]);
    expect(medications[0]).toMatchObject({ patientReported: true, asNeeded: true });
    expect(medications[1]).toMatchObject({
      patientReported: false,
      asNeeded: false,
      prescriber: "Dr. Example",
    });
  });

  it("combines blood pressure components and sorts points oldest to newest", () => {
    const bloodPressure = toObservationSeries(testRecord()).find(
      (series) => series.name === "Blood pressure",
    );

    expect(bloodPressure?.points.map((point) => point.display)).toEqual([
      "142/88 mmHg",
      "128/80 mmHg",
    ]);
    expect(bloodPressure?.points[1]?.value).toBe(128);
  });

  it("keeps lab interpretations and reference ranges", () => {
    const chart = toPatientChart(testRecord(), TODAY);
    const a1c = chart.labs.find((series) => series.code === "4548-4");

    expect(a1c).toMatchObject({
      name: "Hemoglobin A1c",
      referenceRange: "≤ 5.7 %",
      category: "laboratory",
    });
    expect(a1c?.points.at(-1)).toMatchObject({ display: "8.2%", interpretation: "high" });
    expect(chart.vitals.map((series) => series.name)).toEqual(["Blood pressure"]);
  });

  it("lists vaccine administrations newest first, with free-text dates last", () => {
    const record = testRecord();
    const patient = { reference: "Patient/test-patient" };
    record.immunizations.push(
      {
        resourceType: "Immunization",
        id: "boostrix",
        status: "completed",
        vaccineCode: {
          coding: [{ system: "http://hl7.org/fhir/sid/cvx", code: "115", display: "Boostrix" }],
        },
        patient,
        occurrenceDateTime: "2025-10-01T22:00:00-07:00",
      },
      {
        resourceType: "Immunization",
        id: "tetanus",
        status: "completed",
        vaccineCode: { text: "Tetanus vaccine" },
        patient,
        occurrenceDateTime: "2025-10-02T03:00:00Z",
      },
      {
        resourceType: "Immunization",
        id: "mmr",
        status: "completed",
        vaccineCode: { text: "MMR vaccine" },
        patient,
        occurrenceString: "During childhood",
      },
      {
        resourceType: "Immunization",
        status: "not-done",
        vaccineCode: { text: "Pneumococcal vaccine" },
        patient,
        occurrenceDateTime: "2025-10-03",
      },
    );

    expect(toPatientChart(record, TODAY).immunizations).toEqual([
      {
        id: "boostrix",
        name: "Boostrix",
        isTdap: true,
        isTd: false,
        date: "2025-10-01T22:00:00-07:00",
      },
      {
        id: "tetanus",
        name: "Tetanus vaccine",
        isTdap: false,
        isTd: false,
        date: "2025-10-02T03:00:00Z",
      },
      {
        id: "test-patient-imm-1",
        name: "Influenza vaccine",
        isTdap: false,
        isTd: false,
        date: "2025-10-01",
      },
      { id: "mmr", name: "MMR vaccine", isTdap: false, isTd: false, dateText: "During childhood" },
    ]);
  });

  it("recognizes a Tdap name when the record has no CVX code", () => {
    const record = testRecord();
    record.immunizations = record.immunizations.map((immunization) => ({
      ...immunization,
      vaccineCode: { text: "Tdap booster" },
    }));

    expect(toImmunizations(record)[0]).toMatchObject({ isTdap: true });
  });

  it("returns no immunizations when none are recorded", () => {
    expect(toImmunizations({ ...testRecord(), immunizations: [] })).toEqual([]);
  });

  it("decodes base64 clinical notes", () => {
    expect(toNotes(testRecord())[0]).toMatchObject({
      title: "Diabetes follow-up note",
      author: "Dr. Example",
      text: "A1c rising. Discussed diet.",
    });
  });
});
