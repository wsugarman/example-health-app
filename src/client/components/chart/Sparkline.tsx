import type { ObservationPoint } from "../../../shared/types";

/** A tiny inline trend line for a numeric series. Renders nothing for fewer than two values. */
export function Sparkline({
  points,
  width = 84,
  height = 24,
}: {
  points: ObservationPoint[];
  width?: number;
  height?: number;
}) {
  const values = points
    .map((point) => point.value)
    .filter((value): value is number => value !== undefined);
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const step = (width - 4) / (values.length - 1);
  const coordinates = values.map(
    (value, index) =>
      [2 + index * step, height - 2 - ((value - min) / range) * (height - 4)] as const,
  );
  const last = coordinates.at(-1)!;
  return (
    <svg
      className="sparkline"
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      <polyline
        points={coordinates.map(([x, y]) => `${x},${y}`).join(" ")}
        fill="none"
        strokeWidth="1.5"
      />
      <circle cx={last[0]} cy={last[1]} r="2.5" />
    </svg>
  );
}
