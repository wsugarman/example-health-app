import type { MedicationSafety } from "../../shared/types";
import { formatDate } from "../format";

export function MedicationSafetyBanner({ safety }: { safety: MedicationSafety }) {
  if (!safety.alerts.length) return null;
  return (
    <section className="medication-safety" aria-labelledby="medication-safety-heading">
      <h2 id="medication-safety-heading">Medication safety alerts</h2>
      <strong>{safety.label}</strong>
      <ul>
        {safety.alerts.map(({ rule, reason, medications, gfr, sources }) => (
          <li key={rule}>
            <strong>{reason}</strong>
            <div>Active list: {medications.join("; ")}</div>
            {gfr && (
              <div>
                GFR: {gfr.value} {gfr.unit} · {formatDate(gfr.date)}
              </div>
            )}
            EU source:{" "}
            {sources.map(({ title, url }, index) => (
              <span key={url}>
                {index > 0 && "; "}
                <a href={url} target="_blank" rel="noreferrer">
                  {title}
                </a>
              </span>
            ))}
          </li>
        ))}
      </ul>
    </section>
  );
}
