import assert from "node:assert/strict";
import { describe, it } from "vitest";
import {
  createRllIdTag,
  createRllSpecialEventIdTag,
  getRllIdFromText,
  getRllSpecialEventIdFromText,
} from "./getRllId";

describe("RocketLaunch.live id tags", () => {
  it("reads the launch tag already present on existing Discord events", () => {
    const text = "A launch\n\nrllId=[123]\n\nData provided by RocketLaunch.live";
    assert.equal(getRllIdFromText(text), 123);
    assert.equal(getRllSpecialEventIdFromText(text), null);
    assert.equal(createRllIdTag(123), "rllId=[123]");
  });

  it("keeps special event ids separate from launch ids", () => {
    const text = `Something\n\n${createRllSpecialEventIdTag(14)}`;
    assert.equal(getRllSpecialEventIdFromText(text), 14);
    assert.equal(getRllIdFromText(text), null);
  });

  it("ignores unrelated bracketed text, even before a real tag", () => {
    assert.equal(getRllIdFromText("Movie night [bring snacks] [42]"), null);
    assert.equal(getRllIdFromText("[NET] Launch\n\nrllId=[7]"), 7);
  });
});
