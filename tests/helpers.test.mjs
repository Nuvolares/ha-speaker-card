import test from "node:test";
import assert from "node:assert/strict";
import {
  F,
  esc,
  supports,
  discoverPlayers,
  buildGroups,
  mediaPosition,
  fmtTime,
  groupVolumePlan,
  favoritePayload,
  pickAccent,
  onColor,
} from "../speaker-control-card.js";

const st = (id, attrs = {}, state = "idle") => ({ entity_id: id, state, attributes: { friendly_name: id, ...attrs } });

const HASS = {
  states: {
    "media_player.kitchen": st("media_player.kitchen", { friendly_name: "Kitchen" }),
    "media_player.living": st("media_player.living", { friendly_name: "Living Room" }),
    "media_player.echo": st("media_player.echo", { friendly_name: "Bedroom Echo" }),
    "media_player.tv": st("media_player.tv", { friendly_name: "TV" }),
    "media_player.hidden": st("media_player.hidden", { friendly_name: "Hidden" }),
  },
  entities: {
    "media_player.kitchen": { entity_id: "media_player.kitchen", platform: "sonos" },
    "media_player.living": { entity_id: "media_player.living", platform: "sonos" },
    "media_player.echo": { entity_id: "media_player.echo", platform: "alexa_media" },
    "media_player.tv": { entity_id: "media_player.tv", platform: "webostv" },
    "media_player.hidden": { entity_id: "media_player.hidden", platform: "sonos", hidden: true },
    "light.x": { entity_id: "light.x", platform: "sonos" },
  },
};

test("discoverPlayers finds Sonos and Echo by default, sorted by name", () => {
  const p = discoverPlayers(HASS, {});
  assert.deepEqual(p.map((x) => x.id), ["media_player.echo", "media_player.kitchen", "media_player.living"]);
  assert.equal(p[0].platform, "alexa_media");
});

test("discoverPlayers honours platforms, exclude and explicit entities", () => {
  assert.deepEqual(discoverPlayers(HASS, { platforms: ["webostv"] }).map((x) => x.id), ["media_player.tv"]);
  assert.deepEqual(
    discoverPlayers(HASS, { exclude: ["media_player.echo"] }).map((x) => x.id),
    ["media_player.kitchen", "media_player.living"],
  );
  const ex = discoverPlayers(HASS, { entities: ["media_player.living", { entity: "media_player.tv", name: "Telly" }, "media_player.missing"] });
  assert.deepEqual(ex.map((x) => [x.id, x.name]), [["media_player.living", "Living Room"], ["media_player.tv", "Telly"]]);
});

test("buildGroups uses group_members[0] as leader", () => {
  const players = discoverPlayers(HASS, {});
  const states = {
    ...HASS.states,
    "media_player.kitchen": st("media_player.kitchen", { group_members: ["media_player.living", "media_player.kitchen"] }),
    "media_player.living": st("media_player.living", { group_members: ["media_player.living", "media_player.kitchen"] }),
  };
  const g = buildGroups(players, states);
  assert.deepEqual(g, [
    { leader: "media_player.echo", members: ["media_player.echo"] },
    { leader: "media_player.living", members: ["media_player.living", "media_player.kitchen"] },
  ]);
});

test("buildGroups ignores a leader that doesn't agree (mid-update)", () => {
  const players = discoverPlayers(HASS, {});
  const states = {
    ...HASS.states,
    "media_player.kitchen": st("media_player.kitchen", { group_members: ["media_player.living", "media_player.kitchen"] }),
    "media_player.living": st("media_player.living", { group_members: ["media_player.living"] }),
  };
  const g = buildGroups(players, states);
  assert.equal(g.length, 3);
});

test("mediaPosition extrapolates while playing and clamps to duration", () => {
  const now = Date.parse("2026-12-03T10:00:10Z");
  const a = { media_position: 30, media_position_updated_at: "2026-12-03T10:00:00Z", media_duration: 200 };
  assert.equal(mediaPosition(a, "playing", now), 40);
  assert.equal(mediaPosition(a, "paused", now), 30);
  assert.equal(mediaPosition({ ...a, media_duration: 35 }, "playing", now), 35);
  assert.equal(mediaPosition({}, "playing", now), null);
});

test("fmtTime", () => {
  assert.equal(fmtTime(5), "0:05");
  assert.equal(fmtTime(125.9), "2:05");
  assert.equal(fmtTime(3725), "1:02:05");
  assert.equal(fmtTime(null), "");
});

test("groupVolumePlan shifts every speaker and clamps", () => {
  assert.deepEqual(groupVolumePlan({ a: 0.2, b: 0.4 }, 0.5), { a: 0.4, b: 0.6 });
  assert.deepEqual(groupVolumePlan({ a: 0.9, b: 0.5 }, 0.9), { a: 1, b: 0.7 });
  assert.deepEqual(groupVolumePlan({ a: 0.1, b: 0.3 }, 0), { a: 0, b: 0.1 });
  assert.deepEqual(groupVolumePlan({}, 0.5), {});
});

test("favoritePayload picks the platform payload, then any, then top level", () => {
  const fav = {
    name: "Chill",
    sonos: { id: "FV:2/34", type: "favorite_item_id" },
    alexa_media: { media_content_id: "Chill playlist", media_content_type: "AMAZON_MUSIC" },
  };
  assert.deepEqual(favoritePayload(fav, "sonos"), { media_content_id: "FV:2/34", media_content_type: "favorite_item_id" });
  assert.deepEqual(favoritePayload(fav, "alexa_media"), { media_content_id: "Chill playlist", media_content_type: "AMAZON_MUSIC" });
  assert.equal(favoritePayload(fav, "cast"), null);
  assert.deepEqual(favoritePayload({ any: { id: "http://x/radio.mp3", type: "music" } }, "cast").media_content_type, "music");
  const top = { media_content_id: "spotify:playlist:1", media_content_type: "playlist", platforms: ["music_assistant"] };
  assert.ok(favoritePayload(top, "music_assistant"));
  assert.equal(favoritePayload(top, "sonos"), null);
  assert.equal(favoritePayload({ id: 5, type: "x", enqueue: "add" }, "sonos").enqueue, "add");
  assert.equal(favoritePayload({ name: "nothing" }, "sonos"), null);
});

test("supports and esc", () => {
  const s = { attributes: { supported_features: F.PAUSE | F.GROUPING } };
  assert.ok(supports(s, F.GROUPING));
  assert.ok(!supports(s, F.SEEK));
  assert.ok(!supports(undefined, F.PAUSE));
  assert.equal(esc(`<a href="x">'&`), "&lt;a href=&quot;x&quot;&gt;&#39;&amp;");
});

test("pickAccent finds the dominant saturated colour", () => {
  const px = [];
  for (let i = 0; i < 80; i++) px.push(200, 30, 30, 255); // red
  for (let i = 0; i < 20; i++) px.push(30, 30, 200, 255); // blue
  for (let i = 0; i < 100; i++) px.push(128, 128, 128, 255); // grey, ignored
  assert.deepEqual(pickAccent(px), [200, 30, 30]);
  const grey = [];
  for (let i = 0; i < 50; i++) grey.push(120, 120, 120, 255);
  assert.equal(pickAccent(grey), null);
  assert.equal(onColor([250, 240, 120]), "#111");
  assert.equal(onColor([40, 40, 160]), "#fff");
});

import { dedupePlayers, fromMa, upNext, maArtists } from "../speaker-control-card.js";

test("dedupePlayers prefers the Music Assistant entity with the same name", () => {
  const list = [
    { id: "media_player.kitchen", name: "Kitchen", platform: "sonos" },
    { id: "media_player.kitchen_2", name: "Kitchen", platform: "music_assistant" },
    { id: "media_player.echo", name: "Bedroom Echo", platform: "alexa_media" },
  ];
  assert.deepEqual(dedupePlayers(list).map((p) => p.id), ["media_player.kitchen_2", "media_player.echo"]);
  const hass = {
    states: Object.fromEntries(list.map((p) => [p.id, { state: "idle", attributes: { friendly_name: p.name } }])),
    entities: Object.fromEntries(list.map((p) => [p.id, { entity_id: p.id, platform: p.platform }])),
  };
  assert.equal(discoverPlayers(hass, {}).length, 2);
  assert.equal(discoverPlayers(hass, { dedupe: false }).length, 3);
});

test("favoritePayload builds Music Assistant payloads from uri", () => {
  const fav = { name: "Mix", music_assistant: { uri: "spotify://playlist/abc", radio_mode: true }, alexa_media: { id: "mix", type: "AMAZON_MUSIC" } };
  assert.deepEqual(favoritePayload(fav, "music_assistant"), { kind: "ma", media_id: "spotify://playlist/abc", radio_mode: true });
  assert.equal(favoritePayload(fav, "alexa_media").media_content_type, "AMAZON_MUSIC");
  assert.deepEqual(favoritePayload({ uri: "library://album/3", media_type: "album" }, "music_assistant"), { kind: "ma", media_id: "library://album/3", media_type: "album" });
  assert.equal(favoritePayload({ uri: "library://album/3" }, "sonos"), null);
});

test("fromMa, maArtists and upNext", () => {
  const t = fromMa({ media_type: "track", uri: "spotify://track/1", name: "Song", version: "Live", image: "http://ma/img", artists: [{ name: "A" }, { name: "B" }], album: { name: "LP" } });
  assert.equal(t.name, "Song (Live)");
  assert.equal(t.sub, "A, B · LP");
  assert.equal(t.canExpand, false);
  assert.deepEqual(t.payload, { kind: "ma", media_id: "spotify://track/1", media_type: "track" });
  const ar = fromMa({ media_type: "artist", uri: "library://artist/9", name: "X", image: null });
  assert.ok(ar.canExpand && ar.round);
  assert.equal(ar.image, "");
  assert.equal(maArtists({ artists: ["Q"] }), "Q");
  assert.equal(upNext({ next_item: { name: "fallback", media_item: { name: "Next", artists: [{ name: "Z" }] } } }), "Next · Z");
  assert.equal(upNext({ next_item: { name: "Only name" } }), "Only name");
  assert.equal(upNext({}), "");
});

import { platformsOf } from "../speaker-control-card.js";

test("music_assistant_only limits discovery to Music Assistant", () => {
  assert.deepEqual(platformsOf({ music_assistant_only: true, platforms: ["sonos"] }), ["music_assistant"]);
  assert.deepEqual(platformsOf({ platforms: ["sonos"] }), ["sonos"]);
  const hass = {
    states: {
      "media_player.kitchen": { state: "idle", attributes: { friendly_name: "Kitchen" } },
      "media_player.kitchen_ma": { state: "idle", attributes: { friendly_name: "Kitchen MA" } },
      "media_player.echo": { state: "idle", attributes: { friendly_name: "Echo" } },
    },
    entities: {
      "media_player.kitchen": { entity_id: "media_player.kitchen", platform: "sonos" },
      "media_player.kitchen_ma": { entity_id: "media_player.kitchen_ma", platform: "music_assistant" },
      "media_player.echo": { entity_id: "media_player.echo", platform: "alexa_media" },
    },
  };
  assert.deepEqual(discoverPlayers(hass, { music_assistant_only: true }).map((p) => p.id), ["media_player.kitchen_ma"]);
});

test("dedupePlayers keeps the Alexa Media Player Echo over the Alexa Devices one", () => {
  const list = [
    { id: "media_player.echo_amp", name: "Kitchen Echo", platform: "alexa_media" },
    { id: "media_player.echo_official", name: "Kitchen Echo", platform: "alexa_devices" },
    { id: "media_player.dot", name: "Office Dot", platform: "alexa_devices" },
  ];
  assert.deepEqual(dedupePlayers(list).map((p) => p.id), ["media_player.echo_amp", "media_player.dot"]);
});
