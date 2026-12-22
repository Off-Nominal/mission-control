import { GuildScheduledEvent } from "discord.js";

// Launches and special events have separate id sequences on RocketLaunch.live, so
// each gets its own tag. The tags are written into Discord event descriptions and
// read back to match a Discord event to its source.
const LAUNCH_TAG = "rllId";
const SPECIAL_EVENT_TAG = "rllSpecialEventId";

const createTag = (tag: string, id: number): string => `${tag}=[${id}]`;

const getTaggedId = (tag: string, text: string): number | null => {
  const match = text.match(new RegExp(`\\b${tag}=\\[(\\d+)\\]`));
  return match ? parseInt(match[1]) : null;
};

export const createRllIdTag = (id: number): string => createTag(LAUNCH_TAG, id);

export const createRllSpecialEventIdTag = (id: number): string =>
  createTag(SPECIAL_EVENT_TAG, id);

export const getRllIdFromText = (text: string): number | null =>
  getTaggedId(LAUNCH_TAG, text);

export const getRllSpecialEventIdFromText = (text: string): number | null =>
  getTaggedId(SPECIAL_EVENT_TAG, text);

export const getRllIdFromEvent = (event: GuildScheduledEvent): number | null =>
  getRllIdFromText(event.description ?? "");

export const getRllSpecialEventIdFromEvent = (
  event: GuildScheduledEvent
): number | null => getRllSpecialEventIdFromText(event.description ?? "");
