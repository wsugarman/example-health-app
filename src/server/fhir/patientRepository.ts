import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import type { Bundle, FhirResource } from "fhir/r4";
import { buildPatientRecord, type PatientRecord } from "./patientRecord";
import { validateBundle } from "./validateBundle";

/** In-memory store of patient records loaded from FHIR Bundle JSON files. */
export class PatientRepository {
  private readonly records: Map<string, PatientRecord>;

  constructor(records: PatientRecord[]) {
    this.records = new Map(records.map((record) => [record.patient.id ?? "", record]));
  }

  /** Loads every `*.json` bundle in a directory. Throws if any bundle is invalid. */
  static async loadFromDirectory(directory: string): Promise<PatientRepository> {
    const files = (await readdir(directory)).filter((file) => file.endsWith(".json")).sort();
    const records: PatientRecord[] = [];
    for (const file of files) {
      const json: unknown = JSON.parse(await readFile(path.join(directory, file), "utf8"));
      const errors = validateBundle(json);
      if (errors.length > 0) {
        throw new Error(`Invalid FHIR bundle ${file}:\n  - ${errors.join("\n  - ")}`);
      }
      records.push(buildPatientRecord(json as Bundle<FhirResource>));
    }
    return new PatientRepository(records);
  }

  list(): PatientRecord[] {
    return [...this.records.values()];
  }

  get(id: string): PatientRecord | undefined {
    return this.records.get(id);
  }
}
