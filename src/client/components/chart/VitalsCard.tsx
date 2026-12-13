import type { ObservationSeries } from "../../../shared/types";
import { formatDate } from "../../format";
import { Card } from "./Card";
import { Sparkline } from "./Sparkline";

export function VitalsCard({ vitals }: { vitals: ObservationSeries[] }) {
  const latestDate = vitals
    .map((series) => series.points.at(-1)?.date ?? "")
    .sort()
    .at(-1);
  return (
    <Card title="Vitals" badge={latestDate ? `Latest ${formatDate(latestDate)}` : undefined}>
      {vitals.length === 0 ? (
        <p className="muted">No vitals recorded.</p>
      ) : (
        <div className="vitals-grid">
          {vitals.map((series) => {
            const latest = series.points.at(-1);
            return (
              <div key={series.code} className="vital">
                <span className="vital-name">{series.name}</span>
                <span className="vital-value">{latest?.display ?? "—"}</span>
                <Sparkline points={series.points} />
                <span className="muted">{formatDate(latest?.date)}</span>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
