import assert from "node:assert/strict";
import { Collection, GuildScheduledEventStatus } from "discord.js";
import { RLLEntity } from "rocket-launch-live-client";
import { describe, it } from "vitest";
import { syncSpecialEvents } from "./syncSpecialEvents";

const NOW = new Date("2026-12-22T12:00Z");

const special = (overrides = {}): RLLEntity.SpecialEvent => ({
  id: 14,
  title: "Special Event: Starship Catch",
  start_time: "2026-12-22T18:15Z",
  end_time: "2026-12-22T20:15Z",
  active: true,
  media: {
    id: 3059,
    media_url: "https://x.com/SpaceX/status/1",
    youtube_vidid: null,
    x_postid: "1",
    x_accountid: "SpaceX",
    bilibili_roomid: null,
    live_status: true,
  },
  ...overrides,
});

const list = (...result: RLLEntity.SpecialEvent[]) => ({
  count: result.length,
  result,
});

// Stands in for Discord: keeps events between syncs and records each call
const fakeDiscord = () => {
  const events = new Collection<string, any>();
  const calls: string[] = [];
  const toFields = (o: any) => ({
    ...(o.name && { name: o.name }),
    ...(o.description && { description: o.description }),
    ...(o.entityMetadata && { entityMetadata: o.entityMetadata }),
    ...(o.scheduledStartTime && {
      scheduledStartTimestamp: o.scheduledStartTime.getTime(),
      scheduledEndTimestamp: o.scheduledEndTime.getTime(),
    }),
  });
  const add = (fields: any) => {
    const id = String(events.size + 1);
    const event = {
      status: GuildScheduledEventStatus.Scheduled,
      ...fields,
      edit: async (o: any) => {
        calls.push("edit");
        Object.assign(event, toFields(o));
      },
      delete: async () => {
        calls.push("delete");
        events.delete(id);
      },
    };
    events.set(id, event);
    return event;
  };
  const manager: any = {
    fetch: async () => events.clone(),
    create: async (o: any) => {
      calls.push("create");
      return add(toFields(o));
    },
  };
  return { events, calls, add, manager };
};

describe("special events sync", () => {
  it("creates an event at its listed times, then leaves it alone", async () => {
    const discord = fakeDiscord();
    await syncSpecialEvents(list(special()), discord.manager, NOW);
    await syncSpecialEvents(list(special()), discord.manager, NOW);

    assert.deepEqual(discord.calls, ["create"]);
    const event = discord.events.first();
    assert.equal(event.name, "Special Event: Starship Catch");
    assert.equal(event.scheduledStartTimestamp, Date.parse("2026-12-22T18:15Z"));
    assert.equal(event.scheduledEndTimestamp, Date.parse("2026-12-22T20:15Z"));
    assert.equal(event.entityMetadata.location, "https://x.com/SpaceX/status/1");
    assert.match(event.description, /rllSpecialEventId=\[14\]/);
  });

  it("edits the event when its details change", async () => {
    const discord = fakeDiscord();
    await syncSpecialEvents(list(special()), discord.manager, NOW);
    const moved = special({
      title: "Catch delayed",
      start_time: "2026-12-22T19:00Z",
    });
    await syncSpecialEvents(list(moved), discord.manager, NOW);
    await syncSpecialEvents(list(moved), discord.manager, NOW);

    assert.deepEqual(discord.calls, ["create", "edit"]);
    const event = discord.events.first();
    assert.equal(event.name, "Catch delayed");
    assert.equal(event.scheduledStartTimestamp, Date.parse("2026-12-22T19:00Z"));
    assert.match(event.description, /^Catch delayed/);
  });

  it("skips events that started, are over 7 days out, or have no valid start", async () => {
    const discord = fakeDiscord();
    await syncSpecialEvents(
      list(
        special({ id: 1, start_time: "2026-12-22T11:00Z" }),
        special({ id: 2, start_time: "2026-12-30T12:00Z" }),
        special({ id: 3, start_time: null })
      ),
      discord.manager,
      NOW
    );
    assert.deepEqual(discord.calls, []);
  });

  it("deletes only upcoming special events that are no longer listed", async () => {
    const discord = fakeDiscord();
    discord.add({ description: "rllSpecialEventId=[9]" });
    discord.add({
      description: "rllSpecialEventId=[10]",
      status: GuildScheduledEventStatus.Active,
    });
    discord.add({ description: "rllId=[9]" });
    discord.add({ description: "Movie night [9]" });
    discord.add({ description: null });

    const result = await syncSpecialEvents(list(), discord.manager, NOW);

    assert.equal(result.deletes, 1);
    assert.deepEqual([...discord.events.keys()], ["2", "3", "4", "5"]);
  });

  it("deletes nothing when the response is malformed or incomplete", async () => {
    const discord = fakeDiscord();
    discord.add({ description: "rllSpecialEventId=[9]" });

    await assert.rejects(
      syncSpecialEvents({} as any, discord.manager, NOW),
      /result list/
    );
    await syncSpecialEvents({ count: 30, result: [] }, discord.manager, NOW);

    assert.deepEqual(discord.calls, []);
  });

  it("fits Discord's limits and tolerates missing media and end times", async () => {
    const discord = fakeDiscord();
    await syncSpecialEvents(
      list(special({ title: "x".repeat(150), media: null, end_time: null })),
      discord.manager,
      NOW
    );
    const event = discord.events.first();
    assert.equal(event.name.length, 100);
    assert.equal(event.entityMetadata.location, "Unavailable");
    assert.equal(event.scheduledEndTimestamp, Date.parse("2026-12-22T19:15Z"));
  });

  it("reports Discord failures without rejecting", async () => {
    const discord = fakeDiscord();
    discord.manager.create = async () => {
      throw new Error("Missing Permissions");
    };
    const result = await syncSpecialEvents(
      list(special()),
      discord.manager,
      NOW
    );
    assert.equal(result.errors.length, 1);
  });
});
