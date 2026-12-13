/**
 * `npm run validate:data` — validates every FHIR bundle in data/patients.
 * Run this after adding or editing patient data. CI runs it on every pull request.
 */
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateBundle } from "../src/server/fhir/validateBundle";

const dataDir = fileURLToPath(new URL("../data/patients", import.meta.url));
const files = (await readdir(dataDir)).filter((file) => file.endsWith(".json")).sort();
let failures = 0;

for (const file of files) {
  let errors: string[];
  try {
    const bundle: unknown = JSON.parse(await readFile(path.join(dataDir, file), "utf8"));
    errors = validateBundle(bundle);
    const patientId = (bundle as { entry?: { resource?: { id?: string } }[] }).entry?.[0]?.resource
      ?.id;
    if (patientId && `${patientId}.json` !== file) {
      errors.push(`File name should match the Patient id: expected ${patientId}.json`);
    }
  } catch (error) {
    errors = [`Could not parse JSON: ${error instanceof Error ? error.message : String(error)}`];
  }

  if (errors.length === 0) {
    console.log(`✅ ${file}`);
  } else {
    failures += 1;
    console.log(`❌ ${file}`);
    for (const error of errors) console.log(`   - ${error}`);
  }
}

if (files.length === 0) {
  console.log(`❌ No bundles found in ${dataDir}`);
  process.exitCode = 1;
} else if (failures > 0) {
  console.log(`\n${failures} of ${files.length} bundles have problems.`);
  process.exitCode = 1;
} else {
  console.log(`\nAll ${files.length} bundles are valid.`);
}
