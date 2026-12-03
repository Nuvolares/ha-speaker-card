import test from "node:test";
import assert from "node:assert/strict";
import { SpeakerControlCard, discoverPlayers, buildGroups, F, SECTIONS } from "../speaker-control-card.js";

globalThis.queueMicrotask = () => {}; // don't start browse loads in tests

const SONOS = F.PAUSE | F.SEEK | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA |
  F.SELECT_SOURCE | F.PLAY | F.SHUFFLE_SET | F.BROWSE_MEDIA | F.REPEAT_SET | F.GROUPING;
const ECHO = F.PAUSE | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA | F.PLAY | F.SHUFFLE_SET | F.REPEAT_SET;

const hass = {
  states: {
    "media_player.kitchen": { entity_id: "media_player.kitchen", state: "playing", attributes: {
      friendly_name: "Kitchen", supported_features: SONOS, volume_level: 0.3, media_title: "Song <b>", media_artist: "Artist",
      media_duration: 200, media_position: 20, media_position_updated_at: new Date().toISOString(),
      entity_picture: "/api/media_player_proxy/media_player.kitchen?token=x", group_members: ["media_player.kitchen", "media_player.living"],
      source_list: ["Line-in", "TV"], shuffle: true, repeat: "all" } },
    "media_player.living": { entity_id: "media_player.living", state: "playing", attributes: {
      friendly_name: "Living", supported_features: SONOS, volume_level: 0.5, group_members: ["media_player.kitchen", "media_player.living"] } },
    "media_player.bath": { entity_id: "media_player.bath", state: "idle", attributes: { friendly_name: "Bath", supported_features: SONOS, volume_level: 0.1 } },
    "media_player.echo": { entity_id: "media_player.echo", state: "standby", attributes: { friendly_name: "Echo", supported_features: ECHO, volume_level: 0.4 } },
  },
  entities: {
    "media_player.kitchen": { entity_id: "media_player.kitchen", platform: "sonos" },
    "media_player.living": { entity_id: "media_player.living", platform: "sonos" },
    "media_player.bath": { entity_id: "media_player.bath", platform: "sonos" },
    "media_player.echo": { entity_id: "media_player.echo", platform: "alexa_media" },
  },
};

function card(config, sel) {
  const c = new SpeakerControlCard();
  c._render = () => {};
  c.setConfig(config);
  c._hass = hass;
  c._players = discoverPlayers(hass, c._config);
  c._groups = buildGroups(c._players, hass.states);
  c._sel = sel ?? null;
  c._cur = c._current();
  return c;
}

test("every section renders for a Sonos group", () => {
  const c = card({ layout: "stack" });
  c._groupEdit = "media_player.kitchen";
  c._showMembers = true;
  const html = c._html(c._cur);
  for (const s of SECTIONS) assert.ok(html.includes(`data-key="sec-${s}"`), s);
  assert.ok(html.includes("Song &lt;b&gt;"));
  assert.ok(!html.includes("Song <b>"));
  assert.ok(html.includes('data-action="gvol"'));
  assert.ok(html.includes('data-action="member"'));
  assert.ok(html.includes("Line-in"));
  assert.ok(html.includes('class="badge">+1'));
});

test("Echo: no grouping, no browse, hint for favorites", () => {
  const c = card({ layout: "stack", favorites: [{ name: "Jazz", alexa_media: { id: "jazz", type: "AMAZON_MUSIC" } }, { name: "SonosOnly", sonos: { id: "FV:1", type: "favorite_item_id" } }] }, "media_player.echo");
  const html = c._html(c._cur);
  assert.ok(html.includes("can't be browsed"));
  assert.ok(html.includes(">Jazz<"));
  assert.ok(!html.includes(">SonosOnly<"));
  assert.equal(c._favItems.length, 1);
});

test("favorites-only card gets the speaker bar, tabs layout shows one section", () => {
  const c = card({ sections: ["favorites"] });
  assert.ok(c._html(c._cur).includes('class="hdr"'));
  const t = card({ sections: ["player", "speakers"] });
  const html = t._html(t._cur);
  assert.ok(html.includes('data-key="sec-player"') && !html.includes('data-key="sec-speakers"'));
  assert.ok(html.includes('class="tabs"'));
  assert.ok(!html.includes('class="hdr"'));
});

test("compact player and empty state", () => {
  const c = card({ sections: ["player"], player_style: "compact" });
  assert.ok(c._html(c._cur).includes("player compact"));
  const e = card({ platforms: ["nothing"] });
  assert.ok(e._html(e._cur).includes("No speakers found"));
});
