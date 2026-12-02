import React from "react";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it } from "vitest";
import RequireRole from "../src/app/RequireRole";
import { AuthProvider } from "../src/context/AuthContext";

const renderAt = (path, user) => {
  if (user) localStorage.setItem("reliefsync_user", JSON.stringify(user));

  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/login" element={<p>Login page</p>} />
          <Route path="/ngo" element={<p>NGO home</p>} />
          <Route path="/volunteer" element={<p>Volunteer home</p>} />
          <Route path="/admin" element={<p>Admin home</p>} />
          <Route element={<RequireRole roles={["admin", "coordinator"]} />}>
            <Route path="/ngo/secret" element={<p>NGO secret</p>} />
          </Route>
          <Route element={<RequireRole role="super_admin" />}>
            <Route path="/admin/secret" element={<p>Admin secret</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );
};

describe("RequireRole", () => {
  it("sends anonymous visitors to the login page", () => {
    renderAt("/ngo/secret");
    expect(screen.getByText("Login page")).toBeInTheDocument();
    expect(screen.queryByText("NGO secret")).not.toBeInTheDocument();
  });

  it.each(["admin", "coordinator"])("lets an NGO %s into the NGO area", (role) => {
    renderAt("/ngo/secret", { role });
    expect(screen.getByText("NGO secret")).toBeInTheDocument();
  });

  it("sends a volunteer who opens an NGO page to the volunteer home", () => {
    renderAt("/ngo/secret", { role: "volunteer" });
    expect(screen.getByText("Volunteer home")).toBeInTheDocument();
  });

  it("keeps NGO admins out of the super-admin area", () => {
    renderAt("/admin/secret", { role: "admin" });
    expect(screen.getByText("NGO home")).toBeInTheDocument();
    expect(screen.queryByText("Admin secret")).not.toBeInTheDocument();
  });

  it("lets a super admin into the admin area", () => {
    renderAt("/admin/secret", { role: "super_admin" });
    expect(screen.getByText("Admin secret")).toBeInTheDocument();
  });

  it("signs the user out when the session expires elsewhere", async () => {
    renderAt("/ngo/secret", { role: "admin" });
    expect(screen.getByText("NGO secret")).toBeInTheDocument();

    window.dispatchEvent(new Event("reliefsync:logout"));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });
});
