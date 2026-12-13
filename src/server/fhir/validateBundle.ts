const FHIR_ID = /^[A-Za-z0-9\-.]{1,64}$/;
const REFERENCE = /^([A-Za-z]+)\/([A-Za-z0-9\-.]{1,64})$/;

const SUPPORTED_TYPES = new Set([
  "Patient",
  "Condition",
  "MedicationRequest",
  "AllergyIntolerance",
  "Observation",
  "Encounter",
  "Immunization",
  "DocumentReference",
]);

interface UnknownResource {
  resourceType?: unknown;
  id?: unknown;
  [key: string]: unknown;
}

/**
 * Checks that a parsed JSON value is a single-patient FHIR R4 Bundle this app can load.
 * This is a pragmatic structural check, not full FHIR profile validation.
 *
 * @returns a list of human-readable problems; an empty list means the bundle is valid.
 */
export function validateBundle(value: unknown, options: { today?: Date } = {}): string[] {
  const errors: string[] = [];
  const today = options.today ?? new Date();

  if (!isObject(value) || value.resourceType !== "Bundle") {
    return ['Expected a FHIR resource with "resourceType": "Bundle"'];
  }
  if (value.type !== "collection") {
    errors.push(`Bundle.type should be "collection" but was ${JSON.stringify(value.type)}`);
  }
  if (!Array.isArray(value.entry) || value.entry.length === 0) {
    return [...errors, "Bundle.entry must be a non-empty array"];
  }

  const resources: UnknownResource[] = [];
  const keys = new Set<string>();

  value.entry.forEach((entry: unknown, index: number) => {
    const where = `entry[${index}]`;
    if (!isObject(entry) || !isObject(entry.resource)) {
      errors.push(`${where} is missing a resource`);
      return;
    }
    const resource = entry.resource as UnknownResource;
    const type = resource.resourceType;
    const id = resource.id;
    if (typeof type !== "string" || !SUPPORTED_TYPES.has(type)) {
      errors.push(`${where} has unsupported resourceType ${JSON.stringify(type)}`);
      return;
    }
    if (typeof id !== "string" || !FHIR_ID.test(id)) {
      errors.push(`${where} (${type}) has an invalid id ${JSON.stringify(id)}`);
      return;
    }
    const key = `${type}/${id}`;
    if (keys.has(key)) {
      errors.push(`${where} duplicates ${key}`);
    }
    keys.add(key);
    if (typeof entry.fullUrl === "string" && !entry.fullUrl.endsWith(`/${key}`)) {
      errors.push(`${where} fullUrl ${entry.fullUrl} does not end with /${key}`);
    }
    resources.push(resource);
  });

  const patients = resources.filter((resource) => resource.resourceType === "Patient");
  if (patients.length !== 1) {
    errors.push(`Bundle must contain exactly one Patient (found ${patients.length})`);
  } else if (resources[0]?.resourceType !== "Patient") {
    errors.push("The Patient resource must be the first entry");
  }

  for (const resource of resources) {
    const label = `${String(resource.resourceType)}/${String(resource.id)}`;
    for (const reference of collectReferences(resource)) {
      const match = REFERENCE.exec(reference);
      if (!match) {
        errors.push(`${label} has a malformed reference ${JSON.stringify(reference)}`);
      } else if (!keys.has(reference)) {
        errors.push(`${label} references ${reference}, which is not in the bundle`);
      }
    }
    for (const [path, date] of collectDates(resource)) {
      const parsed = new Date(date);
      if (Number.isNaN(parsed.getTime())) {
        errors.push(`${label} ${path} is not a valid date: ${date}`);
      } else if (parsed.getTime() > today.getTime()) {
        errors.push(`${label} ${path} is in the future: ${date}`);
      }
    }
    if (resource.resourceType === "Observation") {
      const valueCount = [
        "valueQuantity",
        "valueCodeableConcept",
        "valueString",
        "component",
      ].filter((field) => resource[field] !== undefined).length;
      if (valueCount !== 1) {
        errors.push(`${label} must have exactly one value (found ${valueCount})`);
      }
    }
  }

  return errors;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function collectReferences(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) {
    value.forEach((item) => collectReferences(item, found));
  } else if (isObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      if (key === "reference" && typeof child === "string") {
        found.push(child);
      } else {
        collectReferences(child, found);
      }
    }
  }
  return found;
}

const DATE_FIELDS = new Set([
  "birthDate",
  "onsetDateTime",
  "abatementDateTime",
  "recordedDate",
  "authoredOn",
  "effectiveDateTime",
  "issued",
  "occurrenceDateTime",
  "date",
  "start",
  "end",
]);

function collectDates(
  value: unknown,
  path = "",
  found: [string, string][] = [],
): [string, string][] {
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectDates(item, `${path}[${index}]`, found));
  } else if (isObject(value)) {
    for (const [key, child] of Object.entries(value)) {
      const childPath = path ? `${path}.${key}` : key;
      if (DATE_FIELDS.has(key) && typeof child === "string") {
        found.push([childPath, child]);
      } else {
        collectDates(child, childPath, found);
      }
    }
  }
  return found;
}
