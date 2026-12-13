import type { MedicationItem } from "../../../shared/types";
import { capitalize, formatDate } from "../../format";
import { Card } from "./Card";

export function MedicationsCard({ medications }: { medications: MedicationItem[] }) {
  const active = medications.filter((medication) => medication.status === "active");
  const past = medications.filter((medication) => medication.status !== "active");
  return (
    <Card title="Medications" badge={active.length}>
      {active.length === 0 ? (
        <p className="muted">No active medications.</p>
      ) : (
        <ul className="item-list">
          {active.map((medication) => (
            <li key={medication.id}>
              <strong>
                {medication.name}
                {medication.asNeeded && <span className="tag">PRN</span>}
                {medication.patientReported && (
                  <span className="tag tag-warning">Patient-reported</span>
                )}
              </strong>
              <span>{medication.dosage}</span>
              <span className="muted">
                {medication.prescriber ? `${medication.prescriber} · ` : ""}
                {formatDate(medication.authoredOn)}
              </span>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details>
          <summary>Past medications ({past.length})</summary>
          <ul className="item-list">
            {past.map((medication) => (
              <li key={medication.id}>
                <strong>{medication.name}</strong>
                <span className="muted">
                  {capitalize(medication.status)} · {formatDate(medication.authoredOn)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
