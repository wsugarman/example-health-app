import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ImmunizationsCard } from "./ImmunizationsCard";

describe("ImmunizationsCard", () => {
  it("shows each vaccine with its recorded date", () => {
    render(
      <ImmunizationsCard
        immunizations={[
          {
            id: "tdap",
            name: "Boostrix",
            isTdap: true,
            isTd: false,
            date: "2025-10-01T22:00:00-07:00",
          },
          {
            id: "mmr",
            name: "MMR vaccine",
            isTdap: false,
            isTd: false,
            dateText: "During childhood",
          },
        ]}
      />,
    );

    const card = screen.getByRole("region", { name: "Immunizations" });
    expect(card).not.toHaveClass("card-danger", "card-tdap-missing");
    expect(within(card).queryByText("No Tdap vaccination recorded.")).not.toBeInTheDocument();
    const [first, second] = within(card).getAllByRole("listitem");
    expect(first).toHaveTextContent("Oct 1, 2025");
    expect(first).toHaveTextContent("Boostrix");
    expect(second).toHaveTextContent("During childhood");
    expect(second).toHaveTextContent("MMR vaccine");
  });

  it("highlights a populated card without a recorded Tdap dose", () => {
    render(
      <ImmunizationsCard
        immunizations={[
          { id: "flu", name: "Influenza vaccine", isTdap: false, isTd: false, date: "2025-10-01" },
        ]}
      />,
    );

    const card = screen.getByRole("region", { name: "Immunizations" });
    expect(card).toHaveClass("card-danger", "card-tdap-missing");
    expect(within(card).getByText("No Tdap vaccination recorded.")).toBeInTheDocument();
    expect(within(card).getByText("Influenza vaccine")).toBeInTheDocument();
  });

  it("highlights the empty state in red", () => {
    render(<ImmunizationsCard immunizations={[]} />);

    const card = screen.getByRole("region", { name: "Immunizations" });
    expect(card).toHaveClass("card-danger", "card-tdap-missing");
    expect(within(card).getByText("No immunizations recorded.")).toBeInTheDocument();
  });
});
