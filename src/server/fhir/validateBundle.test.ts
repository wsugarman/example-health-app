import { describe, expect, it } from "vitest";
import { TODAY, testBundle } from "../test/fixtures";
import { validateBundle } from "./validateBundle";

describe("validateBundle", () => {
  it("accepts a well-formed single-patient bundle", () => {
    expect(validateBundle(testBundle(), { today: TODAY })).toEqual([]);
  });

  it("rejects values that are not bundles", () => {
    expect(validateBundle({ resourceType: "Patient" })).toEqual([
      'Expected a FHIR resource with "resourceType": "Bundle"',
    ]);
  });

  it("reports references to resources missing from the bundle", () => {
    const bundle = testBundle();
    const note = bundle.entry!.find(
      (entry) => entry.resource?.resourceType === "DocumentReference",
    )!;
    Object.assign(note.resource!, {
      context: { encounter: [{ reference: "Encounter/does-not-exist" }] },
    });

    expect(validateBundle(bundle, { today: TODAY })).toContain(
      "DocumentReference/test-patient-doc-1 references Encounter/does-not-exist, which is not in the bundle",
    );
  });

  it("reports dates in the future", () => {
    const errors = validateBundle(testBundle(), { today: new Date("2026-06-01T00:00:00Z") });
    expect(errors.some((error) => error.includes("is in the future"))).toBe(true);
  });

  it("requires the Patient to be the first entry", () => {
    const bundle = testBundle();
    bundle.entry!.reverse();
    expect(validateBundle(bundle, { today: TODAY })).toContain(
      "The Patient resource must be the first entry",
    );
  });

  it("requires every observation to have exactly one value", () => {
    const bundle = testBundle();
    const observation = bundle.entry!.find(
      (entry) => entry.resource?.resourceType === "Observation",
    )!;
    delete (observation.resource as { component?: unknown }).component;

    expect(validateBundle(bundle, { today: TODAY })).toContain(
      "Observation/test-patient-obs-1 must have exactly one value (found 0)",
    );
  });
});
