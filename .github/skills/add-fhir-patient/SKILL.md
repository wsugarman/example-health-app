---
name: add-fhir-patient
description: Create a new synthetic patient as a FHIR R4 Bundle in data/patients, or extend an existing patient's record (new labs, visits, medications, notes). Use when asked to add, generate, or edit patient data.
---

# Add or edit a synthetic FHIR patient

All patient data in this app lives in `data/patients/<patient-id>.json`. Each file is a FHIR R4
`Bundle` of `"type": "collection"`. The app loads every file at startup. There is no database.

## Steps

1. **Read an existing bundle first** (for example `data/patients/maria-santos.json`) and copy its exact
   structure. Consistency matters more than completeness.
2. **Design the patient** before writing JSON: name, birth date, 2–4 conditions, the medications those
   conditions imply, allergies (or none), 3–6 visits, vitals at each visit, labs that trend over time,
   immunizations, and one or two short clinical notes. The story should hang together clinically.
3. **Write the bundle** following the rules below.
4. **Validate**: `npm run validate:data`. Fix every reported problem.
5. **Check it in the app**: `npm run dev`, select the patient, and confirm every card renders.
6. Run `npm run check` before finishing.

## Rules

- **Fictional only.** Made-up names; phone `555-01xx`; email `@example.com`; MRN `EH-` plus 6 digits.
- The first entry is the `Patient`, with `id` equal to the file name (lowercase-hyphenated,
  for example `sam-lee`).
- Other ids: `<patient-id>-<short-type>-<n>`, using `cond`, `med`, `alg`, `obs`, `enc`, `imm`, `doc`.
- `fullUrl`: `https://example-health.test/fhir/<ResourceType>/<id>`.
- References: `{ "reference": "Patient/<patient-id>" }`; link observations, notes, and visit
  diagnoses to an `Encounter/<id>` in the same bundle.
- No dates after today. Use full date-times with time zone for clinical events.

## Code systems (use real, correct codes)

| Resource           | Field                       | System                                                                                           |
| ------------------ | --------------------------- | ------------------------------------------------------------------------------------------------ |
| Condition          | `code`                      | `http://snomed.info/sct` + `http://hl7.org/fhir/sid/icd-10-cm`                                   |
| Condition          | `clinicalStatus`            | `http://terminology.hl7.org/CodeSystem/condition-clinical` (`active`, `resolved`)                |
| MedicationRequest  | `medicationCodeableConcept` | `http://www.nlm.nih.gov/research/umls/rxnorm` (text-only is OK if unsure of the code)            |
| AllergyIntolerance | `clinicalStatus`            | `http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical`                              |
| Observation        | `code`                      | `http://loinc.org`; values use UCUM units (`http://unitsofmeasure.org`)                          |
| Observation        | `category`                  | `http://terminology.hl7.org/CodeSystem/observation-category` (`vital-signs`, `laboratory`)       |
| Observation        | `interpretation`            | `http://terminology.hl7.org/CodeSystem/v3-ObservationInterpretation` (`N`, `H`, `L`, `HH`, `LL`) |
| Immunization       | `vaccineCode`               | `http://hl7.org/fhir/sid/cvx`                                                                    |
| DocumentReference  | `type`                      | LOINC, for example `11506-3` Progress note                                                       |
| Encounter          | `class`                     | `http://terminology.hl7.org/CodeSystem/v3-ActCode` (`AMB`, `EMER`, `IMP`, `VR`)                  |

Common LOINC codes: blood pressure panel `85354-9` (components systolic `8480-6`, diastolic `8462-4`),
heart rate `8867-4`, body weight `29463-7`, BMI `39156-5`, HbA1c `4548-4`, eGFR `98979-8`, creatinine
`2160-0`, LDL `18262-6`, potassium `2823-3`, hemoglobin `718-7`, TSH `3016-3`.

## Clinical notes

Write the note as plain text (no Markdown), then base64-encode it into
`DocumentReference.content[0].attachment.data` with `contentType: "text/plain"`:

```bash
node -e 'process.stdout.write(Buffer.from(require("fs").readFileSync(0, "utf8")).toString("base64"))' < note.txt
```

Delete any temporary files you create.
