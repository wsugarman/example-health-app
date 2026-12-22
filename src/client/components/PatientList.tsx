import { useState } from "react";
import type { PatientSummary } from "../../shared/types";
import { capitalize, initials } from "../format";

interface PatientListProps {
  patients: PatientSummary[];
  selectedId?: string;
  onSelect: (id: string) => void;
}

export function PatientList({ patients, selectedId, onSelect }: PatientListProps) {
  const [query, setQuery] = useState("");
  const normalized = query.trim().toLowerCase();
  const visible = patients.filter(
    (patient) =>
      !normalized ||
      patient.name.toLowerCase().includes(normalized) ||
      patient.mrn.toLowerCase().includes(normalized) ||
      patient.activeProblems.some((problem) => problem.toLowerCase().includes(normalized)),
  );

  return (
    <nav className="patient-list" aria-label="Patients">
      <input
        type="search"
        placeholder="Search patients or conditions"
        aria-label="Search patients"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
      />
      <ul>
        {visible.map((patient) => (
          <li key={patient.id}>
            <button
              type="button"
              className={patient.id === selectedId ? "patient-item selected" : "patient-item"}
              aria-current={patient.id === selectedId ? "true" : undefined}
              onClick={() => onSelect(patient.id)}
            >
              <span className="avatar" aria-hidden="true">
                {initials(patient.name)}
              </span>
              <span className="patient-item-text">
                <strong className="patient-name">{patient.name}</strong>
                <span>
                  {patient.age} y · {capitalize(patient.gender)} · {patient.mrn}
                </span>
                {patient.activeProblems.length > 0 && (
                  <span className="patient-item-problems">
                    {patient.activeProblems.slice(0, 2).join(", ")}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
        {visible.length === 0 && <li className="empty">No patients match “{query}”.</li>}
      </ul>
    </nav>
  );
}
