import { Router } from "express";
import type { PatientRepository } from "../fhir/patientRepository";
import { toPatientChart, toPatientSummary } from "../fhir/chart";

export function patientsRouter(repository: PatientRepository, now: () => Date): Router {
  const router = Router();

  router.get("/patients", (_req, res) => {
    const today = now();
    const patients = repository
      .list()
      .map((record) => toPatientSummary(record, today))
      .sort((a, b) => a.name.localeCompare(b.name));
    res.json(patients);
  });

  router.get("/patients/:id", (req, res) => {
    const record = repository.get(req.params.id);
    if (!record) {
      res.status(404).json({ error: `Patient ${req.params.id} not found` });
      return;
    }
    res.json(toPatientChart(record, now()));
  });

  return router;
}
