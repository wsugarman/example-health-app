---
applyTo: "data/**"
---

# Synthetic FHIR data guidelines

- Every file in `data/patients/` is one FHIR R4 `Bundle` (`"type": "collection"`) for one patient,
  named `<patient-id>.json`. The `Patient` resource is the first entry.
- **All data must be fictional.** Use made-up names, `555-01xx` phone numbers, `example.com` emails, and
  MRNs of the form `EH-123456`. Never copy data from a real person or real record.
- Resource ids follow `<patient-id>-<short-type>-<n>` (for example `maria-santos-obs-12`), and
  `fullUrl` is `https://example-health.test/fhir/<ResourceType>/<id>`.
- References use the `ResourceType/id` form and must point to resources in the same bundle.
- Use real code systems with correct codes: SNOMED CT and ICD-10-CM for conditions, LOINC for
  observations and note types, RxNorm for medications, CVX for vaccines, and UCUM units.
- Labs should have a `referenceRange` and an `interpretation` (`N`, `H`, `L`, ...). Give key labs
  several data points so trends make sense.
- No future dates. Clinical notes are base64-encoded plain text in `DocumentReference.content[0].attachment.data`.
- Run `npm run validate:data` after every change.
