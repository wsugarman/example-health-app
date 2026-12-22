import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { MedicationSafetyBanner } from "./MedicationSafetyBanner";

it("shows the evidence and EU source, then clears the banner when switching to a chart without alerts", () => {
  const empty = { label: "Training examples, not clinical guidance", alerts: [], notEvaluated: [] };
  const { rerender } = render(
    <MedicationSafetyBanner
      safety={{
        ...empty,
        alerts: [
          {
            rule: "metformin-gfr",
            reason: "Example renal alert",
            medications: ["Metformin 500 mg tablet"],
            gfr: { value: 29, unit: "mL/min", date: "2026-10-01" },
            sources: [
              { title: "EMA Metformin", url: "https://www.ema.europa.eu/", reviewed: "2026-12-22" },
            ],
          },
        ],
      }}
    />,
  );
  const banner = screen.getByRole("region", { name: "Medication safety alerts" });
  expect(banner).toHaveTextContent(empty.label);
  expect(banner).toHaveTextContent("29 mL/min · Oct 1, 2026");
  expect(screen.getByRole("link", { name: "EMA Metformin" })).toHaveAttribute(
    "href",
    "https://www.ema.europa.eu/",
  );
  rerender(<MedicationSafetyBanner safety={empty} />);
  expect(banner).not.toBeInTheDocument();
});
