import { add, isAfter } from "date-fns";
import {
  GuildScheduledEvent,
  GuildScheduledEventCreateOptions,
  GuildScheduledEventEditOptions,
  GuildScheduledEventEntityType,
  GuildScheduledEventPrivacyLevel,
  GuildScheduledEventStatus,
  time,
  TimestampStyles,
} from "discord.js";
import { RLLEntity } from "rocket-launch-live-client";
import { createRllSpecialEventIdTag } from "../../helpers/getRllId";
import { getStreamUrl, STREAM_UNAVAILABLE } from "../../helpers/getStreamUrl";

// Discord rejects events with a longer name or location
const MAX_NAME_LENGTH = 100;
const MAX_LOCATION_LENGTH = 100;

type EventDetails = {
  name: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
};

const parseDate = (value: string | null): Date | null => {
  const date = new Date(value ?? NaN);
  return isNaN(date.getTime()) ? null : date;
};

// Returns null when there is no usable start time to build a Discord event from
export const getEventDetails = (
  specialEvent: RLLEntity.SpecialEvent
): EventDetails | null => {
  const start = parseDate(specialEvent.start_time);
  if (!start) return null;

  const listedEnd = parseDate(specialEvent.end_time);
  const end =
    listedEnd && isAfter(listedEnd, start)
      ? listedEnd
      : add(start, { minutes: 60 });

  const url = getStreamUrl(specialEvent.media);

  return {
    name: specialEvent.title.trim().slice(0, MAX_NAME_LENGTH).trim(),
    description: [
      specialEvent.title,
      `Your local start time is ${time(
        start,
        TimestampStyles.LongDateTime
      )}, ${time(start, TimestampStyles.RelativeTime)}`,
      createRllSpecialEventIdTag(specialEvent.id),
      "Data provided by RocketLaunch.live",
    ].join("\n\n"),
    location: url.length > MAX_LOCATION_LENGTH ? STREAM_UNAVAILABLE : url,
    start,
    end,
  };
};

export const generateCreateOptions = (
  details: EventDetails
): GuildScheduledEventCreateOptions => ({
  name: details.name,
  description: details.description,
  scheduledStartTime: details.start,
  scheduledEndTime: details.end,
  privacyLevel: GuildScheduledEventPrivacyLevel.GuildOnly,
  entityType: GuildScheduledEventEntityType.External,
  entityMetadata: { location: details.location },
});

type EditOptions = GuildScheduledEventEditOptions<
  GuildScheduledEventStatus.Scheduled,
  GuildScheduledEventStatus.Active
>;

// Returns null when the Discord event already matches
export const generateEditOptions = (
  event: GuildScheduledEvent,
  details: EventDetails
): EditOptions | null => {
  const options: EditOptions = {};

  if (event.name !== details.name) {
    options.name = details.name;
  }

  if (event.entityMetadata?.location !== details.location) {
    options.entityMetadata = { location: details.location };
  }

  if (
    event.scheduledStartTimestamp !== details.start.getTime() ||
    event.scheduledEndTimestamp !== details.end.getTime()
  ) {
    options.scheduledStartTime = details.start;
    options.scheduledEndTime = details.end;
  }

  if (!Object.keys(options).length) return null;

  // The description repeats the title and start time
  options.description = details.description;
  return options;
};
