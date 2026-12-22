import { RLLClient, rllc } from "rocket-launch-live-client";
import fetchGuild from "../../helpers/fetchGuild";
import { truncateText } from "../../helpers/truncateText";
import { LogInitiator, LogStatus, Logger } from "../../logger/Logger";
import { Providers } from "../../providers";
import { syncSpecialEvents } from "./syncSpecialEvents";

const POLL_INTERVAL_IN_MS = 5 * 60 * 1000;

// The RLL client's Watcher only covers launches, so special events are polled here
export default function SpecialEvents({ eventsBot, mcconfig }: Providers) {
  let client: RLLClient;
  try {
    client = rllc(mcconfig.providers.rll.key || "");
  } catch (err) {
    console.error("[SpecialEvents] RLL client failed to initialize:", err);
    return;
  }

  const sync = async () => {
    const response = await client.specialEvents();

    const guild = fetchGuild(eventsBot);
    if (!guild) throw new Error("Guild not found");

    const { creates, edits, deletes, errors } = await syncSpecialEvents(
      response,
      guild.scheduledEvents
    );

    // Most polls change nothing, so only report the ones that do
    if (!creates && !edits && !deletes) return;

    const logger = new Logger(
      "Special Events",
      LogInitiator.RLL,
      "Special Events Sync"
    );
    logger.addLog(
      LogStatus.INFO,
      `Special Events Sync Complete. Attempted ${creates} creates, ${edits} edits, and ${deletes} deletes.`
    );
    errors.forEach((err) => {
      console.error("[SpecialEvents] Discord update failed:", err);
      const reason = err instanceof Error ? err.message : String(err);
      logger.addLog(LogStatus.FAILURE, truncateText(reason, 1000));
    });
    logger.sendLog(eventsBot);
  };

  let syncing = false;
  const poll = async () => {
    // A slow sync must not overlap the next one, or both could create an event
    if (syncing) return;
    syncing = true;
    try {
      await sync();
    } catch (err) {
      console.error("[SpecialEvents] Sync failed:", err);
    } finally {
      syncing = false;
    }
  };

  const start = () => {
    void poll();
    setInterval(poll, POLL_INTERVAL_IN_MS);
  };

  if (eventsBot.isReady()) {
    start();
  } else {
    eventsBot.once("clientReady", start);
  }
}
