import http from "node:http";
import { describe, it, expect, vi } from "vitest";

import { createShutdown } from "../../src/utils/gracefulShutdown.js";

const silent = { info: vi.fn(), error: vi.fn() };

const listen = (handler) =>
  new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, () => resolve(server));
  });

describe("createShutdown", () => {
  it("lets an in-flight request finish, then runs cleanups in order and exits 0", async () => {
    const order = [];
    const server = await listen((req, res) => {
      setTimeout(() => {
        order.push("response");
        res.end("done");
      }, 150);
    });
    const exit = vi.fn();
    const shutdown = createShutdown({
      server,
      log: silent,
      exit,
      cleanups: [async () => order.push("cleanup-1"), async () => order.push("cleanup-2")],
    });

    const pending = fetch(`http://127.0.0.1:${server.address().port}/`).then((r) => r.text());
    await new Promise((r) => setTimeout(r, 30));
    await shutdown("SIGTERM");

    expect(await pending).toBe("done");
    expect(order).toEqual(["response", "cleanup-1", "cleanup-2"]);
    expect(exit).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("is idempotent when the signal arrives twice", async () => {
    const server = await listen((req, res) => res.end("ok"));
    const cleanup = vi.fn();
    const exit = vi.fn();
    const shutdown = createShutdown({ server, log: silent, exit, cleanups: [cleanup] });

    await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);

    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it("exits 1 when a cleanup fails", async () => {
    const server = await listen((req, res) => res.end("ok"));
    const exit = vi.fn();
    const shutdown = createShutdown({
      server,
      log: silent,
      exit,
      cleanups: [async () => { throw new Error("redis gone"); }],
    });

    await shutdown("SIGTERM");

    expect(exit).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("forces exit 1 when draining hangs past the timeout", async () => {
    const server = await listen((req) => {
      req.on("close", () => {});
      // never responds
    });
    const exit = vi.fn();
    const shutdown = createShutdown({ server, log: silent, exit, timeoutMs: 100 });

    const hung = fetch(`http://127.0.0.1:${server.address().port}/`).catch(() => {});
    await new Promise((r) => setTimeout(r, 30));
    shutdown("SIGTERM");
    await new Promise((r) => setTimeout(r, 250));

    expect(exit).toHaveBeenCalledWith(1);
    server.closeAllConnections();
    await hung;
  });
});
