import React, { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";
import { DataTable, FieldGroup, Input, Modal, PasswordInput, Select } from "../src/components/ui";

describe("FieldGroup", () => {
  it("links the label, hint and error to the control", () => {
    render(
      <FieldGroup label="Email" hint="We never share it" error="Enter a valid email">
        <Input type="email" />
      </FieldGroup>,
    );

    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    const described = input.getAttribute("aria-describedby").split(" ");
    expect(described).toHaveLength(2);
    expect(document.getElementById(described[0])).toHaveTextContent("Enter a valid email");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter a valid email");
  });

  it("is not invalid and has no alert without an error", () => {
    render(
      <FieldGroup label="Name">
        <Input />
      </FieldGroup>,
    );

    expect(screen.getByLabelText("Name")).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("labels a select and a password field", () => {
    render(
      <>
        <FieldGroup label="Status">
          <Select>
            <option>One</option>
          </Select>
        </FieldGroup>
        <FieldGroup label="Password">
          <PasswordInput />
        </FieldGroup>
      </>,
    );

    expect(screen.getByLabelText("Status")).toBeInTheDocument();
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });

  it("supports a render-prop for a wrapped control", () => {
    render(<FieldGroup label="Token">{(props) => <div><input {...props} /></div>}</FieldGroup>);
    expect(screen.getByLabelText("Token")).toBeInTheDocument();
  });

  it("toggles password visibility with an accessible button", async () => {
    const user = userEvent.setup();
    render(
      <FieldGroup label="Password">
        <PasswordInput />
      </FieldGroup>,
    );

    await user.click(screen.getByRole("button", { name: "Show password" }));

    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    expect(screen.getByRole("button", { name: "Hide password" })).toHaveAttribute("aria-pressed", "true");
  });
});

function ModalHarness({ onClose }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)}>Open</button>
      <Modal isOpen={open} onClose={() => { onClose?.(); setOpen(false); }} title="Edit thing">
        <input aria-label="First" />
        <button>Last</button>
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("is a labelled modal dialog and moves focus inside", async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);

    await user.click(screen.getByRole("button", { name: "Open" }));

    const dialog = screen.getByRole("dialog", { name: "Edit thing" });
    expect(dialog).toHaveAttribute("aria-modal", "true");
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("traps Tab inside the dialog", async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog");

    for (let i = 0; i < 6; i += 1) await user.tab();

    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<ModalHarness onClose={onClose} />);
    const trigger = screen.getByRole("button", { name: "Open" });
    await user.click(trigger);

    await user.keyboard("{Escape}");

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("closes from the labelled close button", async () => {
    const user = userEvent.setup();
    render(<ModalHarness />);
    await user.click(screen.getByRole("button", { name: "Open" }));

    await user.click(screen.getByRole("button", { name: "Close dialog" }));

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("DataTable", () => {
  const columns = [
    { key: "name", header: "Name", cell: (r) => r.name },
    { key: "status", header: "Status", cell: (r) => r.status },
    { key: "notes", header: "Notes", priority: 2, cell: (r) => r.notes },
  ];
  const rows = [
    { _id: "1", name: "Alpha", status: "Open", notes: "first" },
    { _id: "2", name: "Beta", status: "Closed", notes: "second" },
  ];
  const renderTable = (props) => render(<MemoryRouter><DataTable caption="Things" columns={columns} rows={rows} {...props} /></MemoryRouter>);

  it("renders a real table with scoped column headers and a caption", () => {
    renderTable();

    const table = screen.getByRole("table", { name: "Things" });
    const headers = within(table).getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent)).toEqual(["Name", "Status", "Notes"]);
    headers.forEach((h) => expect(h).toHaveAttribute("scope", "col"));
    expect(within(table).getAllByRole("row")).toHaveLength(3);
  });

  it("also renders a stacked list for phones", () => {
    renderTable();
    expect(screen.getByRole("list", { name: "Things" })).toBeInTheDocument();
  });

  it("shows the empty node when there are no rows", () => {
    renderTable({ rows: [], empty: <p>Nothing here</p> });
    expect(screen.getByText("Nothing here")).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("shows skeleton rows and marks the table busy while loading", () => {
    renderTable({ loading: true, rows: [] });
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  });

  it("activates a row with Enter when it is clickable", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    renderTable({ onRowClick });
    const table = screen.getByRole("table");

    const row = within(table).getAllByRole("row")[1];
    row.focus();
    await user.keyboard("{Enter}");

    expect(onRowClick).toHaveBeenCalledWith(rows[0]);
  });

  it("reports sort state with aria-sort and calls onSort", async () => {
    const user = userEvent.setup();
    const onSort = vi.fn();
    renderTable({ columns: [{ ...columns[0], sortable: true }, columns[1]], sort: { key: "name", direction: "asc" }, onSort });

    const header = screen.getByRole("columnheader", { name: "Name" });
    expect(header).toHaveAttribute("aria-sort", "ascending");
    await user.click(within(header).getByRole("button"));

    expect(onSort).toHaveBeenCalledWith("name");
  });
});
