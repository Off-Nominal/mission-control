export type ShutdownClient = {
  name: string;
  destroy: () => unknown;
};

export type ShutdownOptions = {
  clients: ShutdownClient[];
  exit?: (code: number) => void;
  timeoutMs?: number;
};

// Docker sends SIGKILL after its own grace period, so finish well before that.
export const SHUTDOWN_TIMEOUT_MS = 5_000;

// Disconnects every Discord client, then exits. A client that fails or hangs
// does not keep the process alive. Repeat calls share the first shutdown.
export function createShutdown({
  clients,
  exit = (code) => process.exit(code),
  timeoutMs = SHUTDOWN_TIMEOUT_MS,
}: ShutdownOptions): (signal: string) => Promise<void> {
  let running: Promise<void> | undefined;

  const run = async (signal: string) => {
    console.log(`[Shutdown] ${signal} received, disconnecting from Discord`);

    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<"timeout">((resolve) => {
      timer = setTimeout(() => resolve("timeout"), timeoutMs);
    });
    const disconnected = Promise.all(
      clients.map(async ({ name, destroy }) => {
        try {
          await destroy();
        } catch (err) {
          console.error(`[Shutdown] ${name} failed to disconnect:`, err);
        }
      }),
    );

    const result = await Promise.race([disconnected, timeout]);
    clearTimeout(timer);

    if (result === "timeout") {
      console.error(
        `[Shutdown] Discord did not disconnect within ${timeoutMs}ms, exiting anyway`,
      );
    } else {
      console.log("[Shutdown] Complete");
    }
    exit(0);
  };

  return (signal) => (running ??= run(signal));
}

// Node runs as PID 1 in the container, where Linux ignores SIGTERM unless the
// process handles it. Without this the old container runs until it is killed.
export function registerShutdown(options: ShutdownOptions): void {
  const shutdown = createShutdown(options);
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
  process.on("SIGINT", () => void shutdown("SIGINT"));
}
