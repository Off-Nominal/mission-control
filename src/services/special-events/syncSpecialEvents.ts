import { add, isAfter } from "date-fns";
import {
  GuildScheduledEventManager,
  GuildScheduledEventStatus,
} from "discord.js";
import { RLLSpecialEventsResponse } from "rocket-launch-live-client";
import { isRejected } from "../../helpers/allSettledTypeGuard";
import { getRllSpecialEventIdFromEvent } from "../../helpers/getRllId";
import {
  generateCreateOptions,
  generateEditOptions,
  getEventDetails,
} from "./helpers";

const MAX_WINDOW_IN_DAYS = 7;

export type SyncResult = {
  creates: number;
  edits: number;
  deletes: number;
  errors: unknown[];
};

export async function syncSpecialEvents(
  response: RLLSpecialEventsResponse,
  eventsManager: Pick<GuildScheduledEventManager, "fetch" | "create">,
  now: Date = new Date()
): Promise<SyncResult> {
  // Missing events get deleted from Discord, so never act on a malformed response
  if (!Array.isArray(response?.result)) {
    throw new Error("Special events response did not include a result list.");
  }

  const specialEvents = response.result;
  const currentEvents = await eventsManager.fetch();
  const result: SyncResult = { creates: 0, edits: 0, deletes: 0, errors: [] };
  const promises: Promise<unknown>[] = [];

  for (const specialEvent of specialEvents) {
    const details = getEventDetails(specialEvent);

    // Discord does not accept start times in the past
    if (!details || !isAfter(details.start, now)) continue;

    const event = currentEvents.find(
      (event) => getRllSpecialEventIdFromEvent(event) === specialEvent.id
    );

    if (event) {
      // Once an event is under way in Discord its start time is fixed
      if (event.status !== GuildScheduledEventStatus.Scheduled) continue;

      const options = generateEditOptions(event, details);
      if (options) {
        result.edits++;
        promises.push(event.edit(options));
      }
      continue;
    }

    if (isAfter(details.start, add(now, { days: MAX_WINDOW_IN_DAYS }))) {
      continue;
    }

    result.creates++;
    promises.push(eventsManager.create(generateCreateOptions(details)));
  }

  // The endpoint returns everything in one response and ignores `page`. If that
  // changes, an event we can't see may still exist, so leave Discord's copy alone.
  const isCompleteList = response.count === specialEvents.length;

  if (isCompleteList) {
    const listedIds = new Set(specialEvents.map(({ id }) => id));

    for (const event of currentEvents.values()) {
      if (event.status !== GuildScheduledEventStatus.Scheduled) continue;

      const id = getRllSpecialEventIdFromEvent(event);
      if (id === null || listedIds.has(id)) continue;

      result.deletes++;
      promises.push(event.delete());
    }
  }

  const settled = await Promise.allSettled(promises);
  result.errors = settled.filter(isRejected).map(({ reason }) => reason);

  return result;
}
