import React from "react";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { BarChart, Sparkline } from "../src/components/ui";

describe("BarChart", () => {
  it("exposes every value as text, not only as bar length", () => {
    render(<BarChart label="Unresolved cases by severity" items={[{ label: "Critical", value: 3, tone: "critical" }, { label: "Low", value: 0, tone: "low" }]} />);

    const list = screen.getByRole("list", { name: "Unresolved cases by severity" });
    const rows = within(list).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Critical");
    expect(rows[0]).toHaveTextContent("3");
    expect(rows[1]).toHaveTextContent("0");
  });
});

describe("Sparkline", () => {
  it("is an image with a text alternative", () => {
    render(<Sparkline points={[{ label: "Mon", value: 1 }, { label: "Tue", value: 4 }]} summary="Offers per day: 1, 4" />);
    expect(screen.getByRole("img", { name: "Offers per day: 1, 4" })).toBeInTheDocument();
  });

  it("renders a single point without a path and without crashing", () => {
    const { container } = render(<Sparkline points={[{ label: "Mon", value: 2 }]} summary="One day" />);
    expect(container.querySelector("path")).toBeNull();
    expect(container.querySelector("circle")).not.toBeNull();
  });

  it("handles no points", () => {
    expect(() => render(<Sparkline points={[]} summary="No data" />)).not.toThrow();
  });
});
