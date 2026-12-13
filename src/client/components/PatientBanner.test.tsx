import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { PatientDemographics } from "../../shared/types";
import { PatientBanner } from "./PatientBanner";

const patient: PatientDemographics = {
  id: "test-patient",
  name: "Alex Tester",
  gender: "female",
  birthDate: "1960-12-15",
  age: 65,
  mrn: "EH-000001",
  activeProblems: [],
  primaryCareProvider: "Dr. Example",
};

describe("PatientBanner", () => {
  it("shows key demographics", () => {
    render(<PatientBanner patient={patient} allergies={[]} />);

    expect(screen.getByRole("heading", { name: "Alex Tester" })).toBeInTheDocument();
    expect(
      screen.getByText(/65 y · Female · DOB Dec 15, 1960 · MRN EH-000001/),
    ).toBeInTheDocument();
  });

  it("says when there are no known allergies", () => {
    render(<PatientBanner patient={patient} allergies={[]} />);
    expect(screen.getByText("No known allergies")).toBeInTheDocument();
  });

  it("lists allergies with their reactions", () => {
    render(
      <PatientBanner
        patient={patient}
        allergies={[
          { id: "a1", substance: "Penicillin", reactions: ["Hives"], criticality: "high" },
        ]}
      />,
    );
    expect(screen.getByText(/Penicillin — Hives/)).toBeInTheDocument();
  });
});
