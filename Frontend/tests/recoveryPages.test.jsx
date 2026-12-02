import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ForgotPassword from "../src/pages/public/ForgotPassword";
import ResetPassword from "../src/pages/public/ResetPassword";
import VerifyEmail from "../src/pages/public/VerifyEmail";
import { VerifyEmailBanner } from "../src/components/domain";
import { AuthProvider } from "../src/context/AuthContext";
import { ToastProvider } from "../src/context/ToastContext";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const renderAt = (path, ui = null) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { mutations: { retry: false } } })}>
      <ToastProvider>
        <AuthProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/login" element={<p>Login page</p>} />
              <Route path="/banner" element={ui} />
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>,
  );

describe("account recovery pages", () => {
  let fetchMock;
  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("forgot password shows the same neutral confirmation", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(json(200, { success: true }));
    renderAt("/forgot-password");

    await user.type(screen.getByLabelText(/email/i), "someone@example.org");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(await screen.findByText(/if that address has an account/i)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ email: "someone@example.org" });
  });

  it("forgot password explains when email is unavailable (503)", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(json(503, { message: "x", code: "DEPENDENCY_UNAVAILABLE" }));
    renderAt("/forgot-password");

    await user.type(screen.getByLabelText(/email/i), "a@b.org");
    await user.click(screen.getByRole("button", { name: /send reset link/i }));

    expect(await screen.findByText(/cannot send email right now/i)).toBeInTheDocument();
  });

  it("reset checks the passwords match before calling the server", async () => {
    const user = userEvent.setup();
    renderAt(`/reset-password?token=${"a".repeat(64)}`);

    await user.type(screen.getByLabelText(/^New password/), "Longenough1");
    await user.type(screen.getByLabelText(/^Confirm new password/), "Different11");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText(/do not match/i)).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reset sends the token, removes it from the address bar and goes to login", async () => {
    const user = userEvent.setup();
    const token = "c".repeat(64);
    fetchMock.mockResolvedValue(json(200, { success: true }));
    window.history.pushState(null, "", `/reset-password?token=${token}`);
    renderAt(`/reset-password?token=${token}`);

    await user.type(screen.getByLabelText(/^New password/), "Longenough1");
    await user.type(screen.getByLabelText(/^Confirm new password/), "Longenough1");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText("Login page")).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ token, password: "Longenough1" });
    expect(window.location.search).toBe("");
  });

  it("reset shows a clear message for a used or expired link", async () => {
    const user = userEvent.setup();
    fetchMock.mockResolvedValue(json(400, { message: "This link is invalid or has expired." }));
    renderAt(`/reset-password?token=${"d".repeat(64)}`);

    await user.type(screen.getByLabelText(/^New password/), "Longenough1");
    await user.type(screen.getByLabelText(/^Confirm new password/), "Longenough1");
    await user.click(screen.getByRole("button", { name: /change password/i }));

    expect(await screen.findByText(/invalid, already used or has expired/i)).toBeInTheDocument();
  });

  it("reset without a token asks for a new link", () => {
    renderAt("/reset-password");
    expect(screen.getByText(/this link is incomplete/i)).toBeInTheDocument();
  });

  it("verify email confirms on arrival, once", async () => {
    fetchMock.mockResolvedValue(json(200, { success: true }));
    renderAt(`/verify-email?token=${"e".repeat(64)}`);

    expect(await screen.findByText(/your email is confirmed/i)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("verify email reports a failed link", async () => {
    fetchMock.mockResolvedValue(json(400, { message: "invalid" }));
    renderAt(`/verify-email?token=${"f".repeat(64)}`);

    expect(await screen.findByText(/this link did not work/i)).toBeInTheDocument();
  });
});

describe("VerifyEmailBanner", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json(200, { success: true, data: { alreadyVerified: false } }))));
  afterEach(() => vi.unstubAllGlobals());

  it("shows for an unverified user and sends the email", async () => {
    const user = userEvent.setup();
    localStorage.setItem("reliefsync_user", JSON.stringify({ role: "admin", emailVerifiedAt: null }));
    renderAt("/banner", <VerifyEmailBanner />);

    await user.click(screen.getByRole("button", { name: /send verification email/i }));

    await waitFor(() => expect(screen.getByText(/check your inbox/i)).toBeInTheDocument());
  });

  it("stays hidden for a verified user, a missing field and after dismissal", async () => {
    const user = userEvent.setup();
    localStorage.setItem("reliefsync_user", JSON.stringify({ role: "admin", emailVerifiedAt: "2026-01-01T00:00:00Z" }));
    const verified = renderAt("/banner", <VerifyEmailBanner />);
    expect(screen.queryByRole("region", { name: /email verification/i })).not.toBeInTheDocument();
    verified.unmount();

    localStorage.setItem("reliefsync_user", JSON.stringify({ role: "admin" }));
    const missing = renderAt("/banner", <VerifyEmailBanner />);
    expect(screen.queryByRole("region", { name: /email verification/i })).not.toBeInTheDocument();
    missing.unmount();

    localStorage.setItem("reliefsync_user", JSON.stringify({ role: "admin", emailVerifiedAt: null }));
    renderAt("/banner", <VerifyEmailBanner />);
    await user.click(screen.getByRole("button", { name: /dismiss/i }));
    expect(screen.queryByRole("region", { name: /email verification/i })).not.toBeInTheDocument();
  });
});
