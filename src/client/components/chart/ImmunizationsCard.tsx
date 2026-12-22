import type { ImmunizationItem } from "../../../shared/types";
import { formatDate } from "../../format";
import { Card } from "./Card";

export function ImmunizationsCard({ immunizations }: { immunizations: ImmunizationItem[] }) {
  const isEmpty = immunizations.length === 0;
  const missingTdap = !immunizations.some((immunization) => immunization.isTdap);
  return (
    <Card
      title="Immunizations"
      badge={immunizations.length}
      className={missingTdap ? "card-danger card-tdap-missing" : undefined}
    >
      {missingTdap && <p className="card-notice">No Tdap vaccination recorded.</p>}
      {isEmpty ? (
        <p>No immunizations recorded.</p>
      ) : (
        <ol className="timeline">
          {immunizations.map(({ id, name, date, dateText }) => (
            <li key={id}>
              <span className="timeline-date">
                {date
                  ? date.length < 10
                    ? date
                    : formatDate(date.slice(0, 10))
                  : (dateText ?? formatDate(undefined))}
              </span>
              <strong>{name}</strong>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}
