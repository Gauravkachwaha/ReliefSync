import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError, api, getFieldErrors, toQuery } from "../src/services/api";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("api client", () => {
  let fetchMock;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.setItem("reliefsync_token", "old-token");
    localStorage.setItem("reliefsync_user", JSON.stringify({ role: "admin" }));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("retries a 401 once with the refreshed token", async () => {
    fetchMock.mockImplementation(async (url, options = {}) => {
      if (url.endsWith("/auth/refresh")) return json(200, { data: { token: "new-token" } });
      const auth = new Headers(options.headers).get("Authorization");
      return auth === "Bearer new-token" ? json(200, { success: true, data: ["ok"] }) : json(401, { message: "expired" });
    });

    const res = await api.volunteers.list();

    expect(res.data).toEqual(["ok"]);
    expect(localStorage.getItem("reliefsync_token")).toBe("new-token");
  });

  it("shares ONE refresh request between concurrent 401s (single flight)", async () => {
    let refreshCalls = 0;
    fetchMock.mockImplementation(async (url, options = {}) => {
      if (url.endsWith("/auth/refresh")) {
        refreshCalls += 1;
        await new Promise((resolve) => setTimeout(resolve, 20));
        return json(200, { data: { token: "new-token" } });
      }
      const auth = new Headers(options.headers).get("Authorization");
      return auth === "Bearer new-token" ? json(200, { success: true, data: [] }) : json(401, { message: "expired" });
    });

    await Promise.all([api.volunteers.list(), api.assignments.list(), api.needs.list()]);

    expect(refreshCalls).toBe(1);
  });

  it("clears the session and announces logout when the refresh fails", async () => {
    const onLogout = vi.fn();
    window.addEventListener("reliefsync:logout", onLogout);
    fetchMock.mockImplementation(async (url) => (url.endsWith("/auth/refresh") ? json(401, { message: "no" }) : json(401, { message: "expired" })));

    await expect(api.volunteers.list()).rejects.toBeInstanceOf(ApiError);

    expect(localStorage.getItem("reliefsync_token")).toBeNull();
    expect(localStorage.getItem("reliefsync_user")).toBeNull();
    expect(onLogout).toHaveBeenCalledTimes(1);
    window.removeEventListener("reliefsync:logout", onLogout);
  });

  it("does not try to refresh when no one is logged in", async () => {
    localStorage.clear();
    fetchMock.mockResolvedValue(json(401, { message: "login required" }));

    await expect(api.volunteers.list()).rejects.toThrow("login required");

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("logout clears the session even if the request fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));

    await expect(api.auth.logout()).rejects.toThrow("offline");

    expect(localStorage.getItem("reliefsync_token")).toBeNull();
  });

  it("turns error responses into ApiError with status, code and field errors", async () => {
    fetchMock.mockResolvedValue(json(400, { message: "Invalid", code: "VALIDATION_ERROR", errors: [{ path: "admin.password", message: "Too short" }] }));

    const error = await api.volunteers.list().catch((e) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(400);
    expect(error.code).toBe("VALIDATION_ERROR");
    expect(getFieldErrors(error)).toEqual({ "admin.password": "Too short" });
  });

  it("sends the tracking token in a header, never in the URL", async () => {
    fetchMock.mockResolvedValue(json(200, { success: true, data: {} }));

    await api.public.trackComplaint("RS-ABC123", "secret-token");

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).not.toContain("secret-token");
    expect(new Headers(options.headers).get("X-Tracking-Token")).toBe("secret-token");
  });

  it("builds query strings and skips empty values", () => {
    expect(toQuery({ page: 2, status: "", q: undefined, skill: "first aid" })).toBe("?page=2&skill=first+aid");
    expect(toQuery({})).toBe("");
  });
});
