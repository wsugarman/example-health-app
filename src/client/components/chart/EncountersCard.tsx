import type { EncounterItem } from "../../../shared/types";
import { formatDate } from "../../format";
import { Card } from "./Card";

export function EncountersCard({ encounters }: { encounters: EncounterItem[] }) {
  return (
    <Card title="Visits" badge={encounters.length}>
      {encounters.length === 0 ? (
        <p className="muted">No visits recorded.</p>
      ) : (
        <ol className="timeline">
          {encounters.map((encounter) => (
            <li key={encounter.id}>
              <span className="timeline-date">{formatDate(encounter.start)}</span>
              <strong>{encounter.type}</strong>
              <span className="muted">
                {[encounter.class, encounter.provider, encounter.location]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              {encounter.reason && <span>Reason: {encounter.reason}</span>}
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
