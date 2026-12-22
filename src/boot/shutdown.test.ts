import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { createShutdown } from "./shutdown";

describe("shutdown", () => {
  it("waits for every client to disconnect, then exits cleanly", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({
      clients: ["helper", "events"].map((name) => ({
        name,
        destroy: async () => {
          await new Promise((resolve) => setTimeout(resolve, 5));
          calls.push(name);
        },
      })),
      exit: (code) => calls.push(`exit ${code}`),
    });

    await shutdown("SIGTERM");

    assert.deepEqual(calls, ["helper", "events", "exit 0"]);
  });

  it("still disconnects the others and exits when one client throws", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({
      clients: [
        {
          name: "helper",
          destroy: () => {
            throw new Error("not connected");
          },
        },
        { name: "events", destroy: () => calls.push("events") },
      ],
      exit: (code) => calls.push(`exit ${code}`),
    });

    await shutdown("SIGTERM");

    assert.deepEqual(calls, ["events", "exit 0"]);
  });

  it("exits after the timeout when a client hangs", async () => {
    const exits: number[] = [];
    const shutdown = createShutdown({
      clients: [{ name: "helper", destroy: () => new Promise(() => {}) }],
      exit: (code) => exits.push(code),
      timeoutMs: 10,
    });

    await shutdown("SIGTERM");

    assert.deepEqual(exits, [0]);
  });

  it("shuts down once when signalled repeatedly", async () => {
    const calls: string[] = [];
    const shutdown = createShutdown({
      clients: [{ name: "helper", destroy: () => calls.push("helper") }],
      exit: (code) => calls.push(`exit ${code}`),
    });

    await Promise.all([shutdown("SIGTERM"), shutdown("SIGINT")]);

    assert.deepEqual(calls, ["helper", "exit 0"]);
  });
});
