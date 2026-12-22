import type { MedicationRequest, Observation } from "fhir/r4";
import type { MedicationItem, MedicationSafety, MedicationSafetyAlert } from "../../shared/types";
import { ageOn, conceptText } from "./format";
import type { PatientRecord } from "./patientRecord";

const reviewed = "2026-12-22";
function product(name: string, section: string) {
  return {
    title: `EMA ${name} ${section}`,
    url: `https://www.ema.europa.eu/en/documents/product-information/${name.toLowerCase()}-epar-product-information_en.pdf`,
    reviewed,
  };
}

const anticoagulants = new Map([
  ["apixaban", product("Eliquis", "§§4.4–4.5")],
  ["rivaroxaban", product("Xarelto", "§4.4")],
  ["edoxaban", product("Lixiana", "§4.5")],
]);
const nsaids = new Set(["ibuprofen", "naproxen", "diclofenac", "celecoxib", "meloxicam"]);
const metforminSource = {
  title: "EMA Metformin, Annex III §§4.2–4.3",
  url: "https://www.ema.europa.eu/en/documents/referral/metformin-article-31-referral-annex-iii_en.pdf",
  reviewed,
};

// Only the simple, single-ingredient oral product names used in these training records.
function ingredient(med: MedicationItem) {
  return (
    /^([a-z]+)(?: \d+(?:\.\d+)? mg)? (?:oral )?(?:tablet|capsule)s?(?: \(over-the-counter\))?$/i
      .exec(med.name.trim())?.[1]
      ?.toLowerCase() ?? ""
  );
}

function evidence(med: MedicationItem) {
  return med.name + (med.patientReported ? " (patient-reported)" : "");
}

function checkBleeding(active: MedicationItem[], result: MedicationSafety) {
  const antiInflammatories = active.filter((med) => nsaids.has(ingredient(med)));
  const thinners = active.filter((med) => anticoagulants.has(ingredient(med)));
  if (!antiInflammatories.length || !thinners.length) return;
  result.alerts.push({
    rule: "nsaid-anticoagulant",
    reason: "Taking an NSAID with a listed anticoagulant may increase bleeding risk.",
    medications: [...antiInflammatories, ...thinners].map(evidence),
    sources: [...new Set(thinners.map((med) => anticoagulants.get(ingredient(med))!))],
  });
}

function isGfr(obs: Observation) {
  return (
    obs.category?.some((c) => c.coding?.some(({ code }) => code === "laboratory")) &&
    (obs.code.coding?.some(({ code }) => code === "98979-8") ||
      /\b(e?gfr|glomerular filtration rate)\b/i.test(conceptText(obs.code)))
  );
}

function latestGfr(observations: Observation[]): MedicationSafetyAlert["gfr"] {
  const labs = observations.filter(isGfr);
  if (
    labs.some(
      (lab) => !lab.effectiveDateTime || !Number.isFinite(Date.parse(lab.effectiveDateTime)),
    )
  )
    return;
  const time = (lab: Observation) => Date.parse(lab.effectiveDateTime!);
  const [latest, next] = labs.sort((a, b) => time(b) - time(a));
  if (!latest || (next && time(next) === time(latest))) return;
  const q = latest.valueQuantity;
  // Do not reinterpret indexed eGFR (including LOINC 98979-8) as absolute GFR.
  if (
    !["final", "amended", "corrected"].includes(latest.status) ||
    !/^(?:absolute |measured )?(?:GFR|glomerular filtration rate)$/i.test(
      conceptText(latest.code),
    ) ||
    latest.code.coding?.some(
      ({ code, display }) => code === "98979-8" || display?.includes("1.73"),
    ) ||
    !q ||
    q.comparator ||
    q.value === undefined ||
    !Number.isFinite(q.value) ||
    q.value < 0 ||
    (q.code ?? q.unit) !== "mL/min" ||
    (q.unit && q.unit !== "mL/min")
  )
    return;
  return { value: q.value, unit: "mL/min", date: latest.effectiveDateTime!.slice(0, 10) };
}

// Only fixed daily schedules with an explicit dose in mg, never tablet strength or free text.
function dailyDose(request: MedicationRequest | undefined) {
  const instructions = request?.dosageInstruction;
  if (instructions?.length !== 1 || !instructions[0]) return;
  const [dose] = instructions;
  const repeat = dose.timing?.repeat;
  const quantity = dose.doseAndRate?.[0]?.doseQuantity;
  if (
    dose.asNeededBoolean ||
    dose.asNeededCodeableConcept ||
    dose.doseAndRate?.length !== 1 ||
    !quantity?.value ||
    quantity.value <= 0 ||
    quantity.comparator ||
    (quantity.code ?? quantity.unit) !== "mg" ||
    (quantity.unit && quantity.unit !== "mg") ||
    !repeat?.frequency ||
    repeat.frequency <= 0 ||
    repeat.period !== 1 ||
    repeat.periodUnit !== "d" ||
    repeat.frequencyMax ||
    repeat.periodMax ||
    repeat.dayOfWeek?.length
  )
    return;
  return quantity.value * repeat.frequency;
}

function checkMetformin(record: PatientRecord, active: MedicationItem[], result: MedicationSafety) {
  const products = active.filter((med) => ingredient(med) === "metformin");
  if (!products.length) return;
  const gfr = latestGfr(record.observations);
  if (!gfr) {
    result.notEvaluated.push(
      "Metformin: a usable latest dated GFR in mL/min is required. Indexed eGFR cannot be substituted.",
    );
    return;
  }
  if (gfr.value >= 45) return;
  let reason = "The EU label contraindicates metformin at GFR below 30 mL/min.";
  if (gfr.value >= 30) {
    const id = products.length === 1 ? products[0]?.id : undefined;
    const dose = id ? dailyDose(record.medications.find((med) => med.id === id)) : undefined;
    if (dose === undefined) {
      result.notEvaluated.push(
        "Metformin: the total daily dose cannot be confirmed from the structured dosage.",
      );
      return;
    }
    if (dose <= 1000) return;
    reason = `Metformin ${dose} mg/day exceeds the EU label maximum of 1,000 mg/day for this GFR.`;
  }
  result.alerts.push({
    rule: "metformin-gfr",
    reason,
    medications: products.map(evidence),
    gfr,
    sources: [metforminSource],
  });
}

export function evaluateMedicationSafety(
  record: PatientRecord,
  medications: MedicationItem[],
  today: Date,
): MedicationSafety {
  const result: MedicationSafety = {
    label: "Training examples, not clinical guidance",
    alerts: [],
    notEvaluated: [],
  };
  const birth = record.patient.birthDate;
  if (!birth || !/^\d{4}-\d{2}-\d{2}$/.test(birth) || !(ageOn(birth, today) >= 18)) {
    result.notEvaluated.push("These checks require a documented adult age.");
  } else {
    const active = medications.filter((med) => med.status === "active");
    checkBleeding(active, result);
    checkMetformin(record, active, result);
  }
  if (!result.alerts.length)
    result.message = "No matching training alerts. This does not establish medication safety.";
  return result;
}
