import test from "node:test";
import assert from "node:assert/strict";
import { SpeakerControlCard, F, fromMa } from "../speaker-control-card.js";

globalThis.queueMicrotask = () => {}; // don't start loads in tests

const SONOS = F.PAUSE | F.SEEK | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA |
  F.SELECT_SOURCE | F.PLAY | F.SHUFFLE_SET | F.BROWSE_MEDIA | F.REPEAT_SET | F.GROUPING;
const ECHO = F.PAUSE | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA | F.PLAY | F.SHUFFLE_SET | F.REPEAT_SET;

function makeHass(platform = "sonos") {
  return {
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
      "media_player.kitchen": { entity_id: "media_player.kitchen", platform },
      "media_player.living": { entity_id: "media_player.living", platform },
      "media_player.bath": { entity_id: "media_player.bath", platform },
      "media_player.echo": { entity_id: "media_player.echo", platform: "alexa_media" },
    },
  };
}

function card(config, sel, hass = makeHass()) {
  const c = new SpeakerControlCard();
  c._render = () => {};
  c.setConfig(config);
  c._hass = hass;
  c._sel = sel ?? null;
  c._prepare();
  return c;
}

test("every classic section renders for a Sonos group", () => {
  const c = card({ layout: "stack" });
  c._groupEdit = "media_player.kitchen";
  c._showMembers = true;
  const html = c._html(c._cur);
  for (const s of ["player", "speakers", "favorites", "browse", "volumes"]) assert.ok(html.includes(`data-key="sec-${s}"`), s);
  assert.ok(!html.includes('data-key="sec-library"'), "no library without Music Assistant");
  assert.ok(html.includes("Song &lt;b&gt;"));
  assert.ok(!html.includes("Song <b>"));
  assert.ok(html.includes('data-action="gvol"'));
  assert.ok(html.includes('data-action="member"'));
  assert.ok(!html.includes("Line-in"), "source picker is off by default");
  assert.ok(html.includes('class="badge">+1'));
  const c2 = card({ layout: "stack", show_source: true });
  assert.ok(c2._html(c2._cur).includes("Line-in"));
});

test("Echo: no grouping, no browse, hint for favorites", () => {
  const c = card({ layout: "stack", sections: ["favorites", "browse"], favorites: [{ name: "Jazz", alexa_media: { id: "jazz", type: "AMAZON_MUSIC" } }, { name: "SonosOnly", sonos: { id: "FV:1", type: "favorite_item_id" } }] }, "media_player.echo");
  const html = c._html(c._cur);
  assert.ok(html.includes("can't be browsed"));
  assert.ok(html.includes(">Jazz<"));
  assert.ok(!html.includes(">SonosOnly<"));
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

test("Music Assistant: default sections, favorites, library, search, transfer, menu, detail", () => {
  const hass = makeHass("music_assistant");
  const c = card({ layout: "stack" }, null, hass);
  c._maCall = async () => ({});
  assert.deepEqual(c._sections(), ["player", "favorites", "library", "search", "speakers", "volumes"]);
  const playlist = fromMa({ media_type: "playlist", uri: "spotify://playlist/1", name: "Chill", image: "http://ma/p.jpg" });
  const track = fromMa({ media_type: "track", uri: "spotify://track/2", name: "Tune", artists: [{ name: "A" }] });
  c._fav.set("ma", { status: "ok", blocks: [{ title: "Playlists", items: [playlist] }, { title: "Tracks", items: [track] }] });
  c._lib = { ...c._lib, type: "playlist", key: "playlist|name|false|", items: [playlist], done: true };
  c._search = { ...c._search, q: "tu", res: { tracks: [{ media_type: "track", uri: "x://t", name: "Tune" }], artists: [] } };
  c._queue = { key: "", next: "" };
  let html = c._html(c._cur);
  assert.ok(html.includes(">Playlists<") && html.includes(">Chill<"));
  assert.ok(html.includes('data-action="libtype"'));
  assert.ok(html.includes('data-action="search"') && html.includes(">Tune<"));
  assert.ok(html.includes('data-action="more"'));
  assert.ok(html.includes('data-action="transfer"'), "transfer to the idle bath speaker");
  assert.ok(!html.includes("isn't a Music Assistant speaker"));

  c._menu = { item: track };
  c._detail = [{ item: playlist, entity: "media_player.kitchen", node: { children: [{ title: "Tune", media_content_id: "x://t", media_content_type: "track", can_play: true, can_expand: false }] }, error: null }];
  html = c._html(c._cur);
  assert.ok(html.includes('data-action="m-playnext"') && html.includes("Start radio"));
  assert.ok(html.includes('data-action="shuffleplay"'));
  assert.ok(html.includes("1 item"));

  // Echo selected: library still visible, with a note.
  const e = card({ layout: "stack", sections: ["library"] }, "media_player.echo", hass);
  e._lib = { ...e._lib, type: "playlist", key: "playlist|name|false|", items: [playlist], done: true };
  assert.ok(e._html(e._cur).includes("isn't a Music Assistant speaker"));
});
