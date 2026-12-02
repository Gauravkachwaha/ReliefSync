import React from "react";
import { render, screen } from "@testing-library/react";
import { Button } from "../src/components/ui";

describe("test harness", () => {
  it("renders a component and finds it by role", () => {
    render(<Button>Save</Button>);
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
});
