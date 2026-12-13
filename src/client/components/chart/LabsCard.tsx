import type { ObservationPoint, ObservationSeries } from "../../../shared/types";
import { formatDate } from "../../format";
import { Card } from "./Card";
import { Sparkline } from "./Sparkline";

function flagClass(point: ObservationPoint | undefined): string {
  if (!point?.interpretation || point.interpretation === "normal") return "";
  return point.interpretation === "critical" ? "flag-critical" : "flag-abnormal";
}

function flagLabel(point: ObservationPoint | undefined): string | undefined {
  if (!point?.interpretation || point.interpretation === "normal") return undefined;
  return { high: "H", low: "L", critical: "!!", abnormal: "A" }[point.interpretation];
}

export function LabsCard({ labs }: { labs: ObservationSeries[] }) {
  const abnormal = labs.filter((series) => flagLabel(series.points.at(-1)) !== undefined).length;
  return (
    <Card
      title="Lab results"
      badge={abnormal > 0 ? `${abnormal} flagged` : labs.length}
      className="card-wide"
    >
      {labs.length === 0 ? (
        <p className="muted">No lab results.</p>
      ) : (
        <table className="labs-table">
          <thead>
            <tr>
              <th scope="col">Test</th>
              <th scope="col">Latest</th>
              <th scope="col">Previous</th>
              <th scope="col">Trend</th>
              <th scope="col">Reference</th>
            </tr>
          </thead>
          <tbody>
            {labs.map((series) => {
              const latest = series.points.at(-1);
              const previous = series.points.at(-2);
              const flag = flagLabel(latest);
              return (
                <tr key={series.code}>
                  <th scope="row">{series.name}</th>
                  <td className={flagClass(latest)}>
                    {latest?.display ?? "—"}
                    {flag && <span className="flag">{flag}</span>}
                    <div className="muted">{formatDate(latest?.date)}</div>
                  </td>
                  <td>
                    {previous?.display ?? "—"}
                    {previous && <div className="muted">{formatDate(previous.date)}</div>}
                  </td>
                  <td>
                    <Sparkline points={series.points} />
                  </td>
                  <td className="muted">{series.referenceRange ?? "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
    </Card>
  );
}
