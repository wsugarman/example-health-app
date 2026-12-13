import type { ConditionItem } from "../../../shared/types";
import { capitalize, formatDate } from "../../format";
import { Card } from "./Card";

export function ProblemsCard({ conditions }: { conditions: ConditionItem[] }) {
  const active = conditions.filter((condition) => condition.status === "active");
  const past = conditions.filter((condition) => condition.status !== "active");
  return (
    <Card title="Problems" badge={active.length}>
      {active.length === 0 ? (
        <p className="muted">No active problems.</p>
      ) : (
        <ul className="item-list">
          {active.map((condition) => (
            <li key={condition.id}>
              <strong>{condition.name}</strong>
              <span className="muted">Since {formatDate(condition.onset)}</span>
            </li>
          ))}
        </ul>
      )}
      {past.length > 0 && (
        <details>
          <summary>Past and resolved ({past.length})</summary>
          <ul className="item-list">
            {past.map((condition) => (
              <li key={condition.id}>
                <strong>{condition.name}</strong>
                <span className="muted">
                  {capitalize(condition.status)} · {formatDate(condition.onset)}
                  {condition.resolved && ` – ${formatDate(condition.resolved)}`}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </Card>
  );
}
