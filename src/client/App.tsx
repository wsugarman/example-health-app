import { useEffect, useState } from "react";
import type { AssistantStatus, PatientChart, PatientSummary } from "../shared/types";
import { fetchAssistantStatus, fetchPatientChart, fetchPatients } from "./api";
import { ChatPanel } from "./components/ChatPanel";
import { ChartView } from "./components/chart/ChartView";
import { Header } from "./components/Header";
import { MedicationSafetyBanner } from "./components/MedicationSafetyBanner";
import { PatientBanner } from "./components/PatientBanner";
import { PatientList } from "./components/PatientList";

const HASH_PREFIX = "#/patients/";

function patientIdFromHash(): string | undefined {
  return window.location.hash.startsWith(HASH_PREFIX)
    ? decodeURIComponent(window.location.hash.slice(HASH_PREFIX.length))
    : undefined;
}

export function App() {
  const [patients, setPatients] = useState<PatientSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | undefined>(patientIdFromHash);
  const [chart, setChart] = useState<PatientChart>();
  const [assistant, setAssistant] = useState<AssistantStatus>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    fetchPatients()
      .then((list) => {
        setPatients(list);
        setSelectedId((current) => current ?? list[0]?.id);
      })
      .catch((reason: unknown) => setError(String(reason)));
    fetchAssistantStatus()
      .then(setAssistant)
      .catch(() => undefined);

    const onHashChange = () => setSelectedId(patientIdFromHash());
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    if (patientIdFromHash() !== selectedId) {
      window.history.replaceState(null, "", `${HASH_PREFIX}${encodeURIComponent(selectedId)}`);
    }
    fetchPatientChart(selectedId)
      .then((result) => {
        if (!cancelled) {
          setChart(result);
          setError(undefined);
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) setError(String(reason));
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const current = chart?.patient.id === selectedId ? chart : undefined;

  return (
    <div className="app">
      <Header assistant={assistant} />
      <div className="layout">
        <PatientList patients={patients} selectedId={selectedId} onSelect={setSelectedId} />
        <main className="chart-pane">
          {error && (
            <p className="banner-error" role="alert">
              {error}
            </p>
          )}
          {current ? (
            <>
              <PatientBanner patient={current.patient} allergies={current.allergies} />
              <MedicationSafetyBanner safety={current.medicationSafety} />
              <ChartView chart={current} />
            </>
          ) : (
            !error && <p className="muted loading">Loading chart…</p>
          )}
        </main>
        {current && (
          <ChatPanel key={current.patient.id} patient={current.patient} assistant={assistant} />
        )}
      </div>
    </div>
  );
}
