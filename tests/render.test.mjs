import test from "node:test";
import assert from "node:assert/strict";
import { SpeakerControlCard, F } from "../speaker-control-card.js";

globalThis.queueMicrotask = () => {}; // don't start loads in tests

const SONOS = F.PAUSE | F.SEEK | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA |
  F.SELECT_SOURCE | F.PLAY | F.SHUFFLE_SET | F.BROWSE_MEDIA | F.REPEAT_SET | F.GROUPING | F.MEDIA_ENQUEUE;
const ECHO = F.PAUSE | F.VOLUME_SET | F.VOLUME_MUTE | F.PREVIOUS_TRACK | F.NEXT_TRACK | F.PLAY_MEDIA | F.PLAY | F.SHUFFLE_SET | F.REPEAT_SET;

function makeHass() {
  return {
    config: { components: ["sonos", "spotify", "radio_browser"] },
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
      "media_player.spotify_me": { entity_id: "media_player.spotify_me", state: "idle", attributes: { friendly_name: "Spotify", supported_features: F.BROWSE_MEDIA | F.PLAY_MEDIA } },
    },
    entities: {
      "media_player.kitchen": { entity_id: "media_player.kitchen", platform: "sonos" },
      "media_player.living": { entity_id: "media_player.living", platform: "sonos" },
      "media_player.bath": { entity_id: "media_player.bath", platform: "sonos" },
      "media_player.echo": { entity_id: "media_player.echo", platform: "alexa_media" },
      "media_player.spotify_me": { entity_id: "media_player.spotify_me", platform: "spotify" },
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

test("every section renders for a Sonos group, default tabs", () => {
  const c = card({ layout: "stack" });
  assert.deepEqual(c._sections(), ["player", "favorites", "speakers", "volumes"]);
  c._groupEdit = "media_player.kitchen";
  c._showMembers = true;
  const html = c._html(c._cur);
  for (const s of ["player", "speakers", "favorites", "volumes"]) assert.ok(html.includes(`data-key="sec-${s}"`), s);
  assert.ok(html.includes("Song &lt;b&gt;"));
  assert.ok(!html.includes("Song <b>"));
  assert.ok(html.includes('data-action="gvol"'));
  assert.ok(html.includes('data-action="member"'));
  assert.ok(!html.includes("Line-in"), "source picker is off by default");
  assert.ok(html.includes('class="badge">+1'));
  assert.ok(!/music.assistant/i.test(html));
  const c2 = card({ layout: "stack", show_source: true });
  assert.ok(c2._html(c2._cur).includes("Line-in"));
});

test("favorites come from Sonos even when an Echo is selected; own favorites always show", () => {
  const c = card({ layout: "stack", sections: ["favorites"], favorites: [{ name: "Jazz", alexa_media: { id: "jazz", type: "AMAZON_MUSIC" } }, { name: "SonosOnly", sonos: { id: "FV:1", type: "favorite_item_id" } }] }, "media_player.echo");
  assert.equal(c._favSource(c._cur), "media_player.bath");
  const html = c._html(c._cur);
  assert.ok(html.includes(">Jazz<") && html.includes(">SonosOnly<"));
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

test("old library/browse/search sections are dropped; favorites play per speaker", async () => {
  const c = card({ sections: ["browse", "library", "search", "player"] });
  assert.deepEqual(c._sections(), ["player"]);
  const calls = [];
  const hass = makeHass();
  hass.callService = async (...a) => calls.push(a);
  const s = card({ sections: ["favorites"] }, "media_player.bath", hass);
  let msg = "";
  s._showToast = (m) => (msg = m);
  const fav = s._fromBrowse({ title: "Fav", media_content_id: "FV:1", media_content_type: "favorite_item_id", can_play: true }, "sonos");
  await s._playItem(fav);
  assert.deepEqual(calls[0], ["media_player", "play_media", { entity_id: "media_player.bath", media_content_id: "FV:1", media_content_type: "favorite_item_id" }]);
  const e = card({ sections: ["favorites"] }, "media_player.echo", hass);
  e._showToast = (m) => (msg = m);
  await e._playItem(fav);
  assert.match(msg, /can't play/);
  assert.equal(calls.length, 1);
});

test("speaker_picker: false hides the speaker pill in the player", () => {
  for (const player_style of ["large", "compact"]) {
    const on = card({ sections: ["player"], player_style });
    assert.ok(on._html(on._cur).includes('class="who"'), player_style);
    const off = card({ sections: ["player"], player_style, speaker_picker: false });
    assert.ok(!off._html(off._cur).includes('class="who"'), player_style);
  }
});

test("0.7.0: default artwork fills in for a speaker without a picture; full style puts it behind the controls", () => {
  const c = card({ sections: ["player"], player_style: "full", default_artwork: "/api/image/serve/abc/original" }, "media_player.bath");
  const html = c._html(c._cur);
  assert.ok(html.includes('class="player large full"'));
  assert.ok(html.includes('class="sec fill"'));
  assert.ok(html.includes('<div class="fart"><img src="/api/image/serve/abc/original"'));
  assert.ok(!html.includes('class="art"'), "no square artwork in the full style");
  const k = card({ sections: ["player"], player_style: "full", default_artwork: "/x.jpg" }, "media_player.kitchen");
  assert.ok(k._html(k._cur).includes("media_player_proxy"), "real artwork wins over the default");
  const plain = card({ sections: ["player"] }, "media_player.bath");
  const ph = plain._html(plain._cur);
  assert.ok(ph.includes('class="art"><ha-icon'), "no default: the icon as before");
  assert.ok(!ph.includes("full"));
});

test("0.7.0: tabs_background transparent marks the tab bar clear", () => {
  const c = card({ sections: ["favorites", "speakers"], tabs_background: "transparent" });
  assert.ok(c._html(c._cur).includes('<nav class="tabs clear">'));
  const d = card({ sections: ["favorites", "speakers"] });
  assert.ok(d._html(d._cur).includes('<nav class="tabs">'));
});

test("0.7.1: no controls while the default picture stands in for an idle speaker", () => {
  const c = card({ sections: ["player"], player_style: "full", default_artwork: "/d.jpg" }, "media_player.bath");
  const html = c._html(c._cur);
  assert.ok(html.includes('src="/d.jpg"'));
  assert.ok(!html.includes('data-action="playpause"') && !html.includes('data-action="vol"'));
  const k = card({ sections: ["player"], player_style: "full", default_artwork: "/d.jpg" }, "media_player.kitchen");
  assert.ok(k._html(k._cur).includes('data-action="playpause"'), "playing speaker keeps its controls");
  const n = card({ sections: ["player"] }, "media_player.bath");
  assert.ok(n._html(n._cur).includes('data-action="playpause"'), "without a default picture nothing changes");
});

test("0.8.0: link button in the player opens the room chips", () => {
  const c = card({ sections: ["player"], speaker_picker: false }, "media_player.bath");
  let html = c._html(c._cur);
  assert.ok(html.includes('data-action="link"'));
  assert.ok(!html.includes('data-key="link"'));
  c._link = true;
  html = c._html(c._cur);
  assert.ok(html.includes('class="overlay glass" data-key="link"') && html.includes('class="chips panel"'));
  assert.ok(html.includes('data-action="member" data-leader="media_player.bath" data-id="media_player.kitchen"'));
  const off = card({ sections: ["player"], link_button: false }, "media_player.bath");
  assert.ok(!off._html(off._cur).includes('data-action="link"'));
  const echo = card({ sections: ["player"] }, "media_player.echo");
  assert.ok(!echo._html(echo._cur).includes('data-action="link"'), "no grouping support, no button");
});

test("0.8.0: the link button sits in the control row, also when resting", () => {
  const c = card({ sections: ["player"] }, "media_player.kitchen");
  const html = c._html(c._cur);
  const ctl = html.slice(html.indexOf('<div class="ctl">'));
  assert.ok(ctl.indexOf('data-action="repeat"') < ctl.indexOf('data-action="link"'));
  assert.ok(html.includes('class="ib on" data-action="link"'), "lit while grouped");
  const r = card({ sections: ["player"], default_artwork: "/d.jpg" }, "media_player.bath");
  const rh = r._html(r._cur);
  assert.ok(rh.includes('data-action="link"') && !rh.includes('data-action="playpause"'));
});

test("0.8.2: favorites_hide drops favorites by name, case-insensitive", () => {
  const c = card({ sections: ["favorites"], favorites_browse: false, favorites_hide: ["favorite", " Old Radio "],
    favorites: [{ name: "Favorite", media_content_id: "x", media_content_type: "music" }, { name: "Jazz", media_content_id: "y", media_content_type: "music" }, { name: "old radio", media_content_id: "z", media_content_type: "music" }] });
  const html = c._html(c._cur);
  assert.ok(html.includes("Jazz"));
  assert.ok(!html.includes(">Favorite<") && !/old radio/i.test(html));
});

test("0.9.0: favorites_spotify adds the Spotify playlists browsed through the Sonos speaker", async () => {
  const c = card({ sections: ["favorites"], favorites_spotify: true }, "media_player.kitchen");
  const tree = {
    "": { children: [
      { title: "Favorites", media_content_type: "favorites", media_content_id: "", can_expand: true },
      { title: "Me", media_content_type: "spotify://library", media_content_id: "spotify://acc", can_expand: true } ] },
    "favorites|": { children: [] },
    "spotify://library|spotify://acc": { children: [
      { title: "Playlists", media_content_type: "spotify://current_user_playlists", media_content_id: "spotify://acc/current_user_playlists", can_expand: true } ] },
    "spotify://current_user_playlists|spotify://acc/current_user_playlists": { children: [
      { title: "Gym", media_content_type: "spotify://playlist", media_content_id: "spotify://acc/spotify:playlist:1", can_play: true, thumbnail: "https://i/1.jpg" },
      { title: "  ", media_content_type: "spotify://playlist", media_content_id: "spotify://acc/spotify:playlist:2", can_play: true } ] },
  };
  c._hass.callWS = async (m) => tree[m.media_content_type == null ? "" : `${m.media_content_type}|${m.media_content_id}`] || { children: [] };
  await c._loadFavorites("media_player.kitchen");
  const e = c._fav.get("media_player.kitchen");
  assert.equal(e.status, "ok");
  assert.equal(e.blocks[0].title, "Spotify playlists");
  assert.deepEqual(e.blocks[0].items.map((i) => i.name), ["Gym", "Spotify playlist"]);
  assert.deepEqual(e.blocks[0].items[0].resolve("sonos"), { media_content_id: "spotify://acc/spotify:playlist:1", media_content_type: "spotify://playlist" });
  const off = card({ sections: ["favorites"] }, "media_player.kitchen");
  off._hass.callWS = c._hass.callWS;
  await off._loadFavorites("media_player.kitchen");
  assert.equal(off._fav.get("media_player.kitchen").blocks.length, 0);
});

test("0.10.0: Favorites Edit hides whole sections and saves the choice into the dashboard", async () => {
  const conf = { type: "custom:speaker-control-card", sections: ["favorites"], favorites_browse: false,
    favorites: [{ name: "Jazz", media_content_id: "y", media_content_type: "music" }] };
  const c = card(conf, "media_player.kitchen");
  // pretend the speaker gave us Radio + Spotify blocks
  c._favSource = () => "media_player.kitchen";
  c._fav.set("media_player.kitchen", { status: "ok", blocks: [
    { title: "Radio", items: [{ name: "CNN", key: "r1", canPlay: true, resolve: () => null }] },
    { title: "Spotify playlists", items: [{ name: "Gym", key: "s1", canPlay: true, resolve: () => null }] } ] });
  let html = c._html(c._cur);
  assert.ok(html.includes('data-action="favedit"') && html.includes("CNN") && html.includes("Gym"));
  c._favEdit = true;
  html = c._html(c._cur);
  assert.ok(html.includes("Show in Favorites") && html.includes('data-action="favsec"'));
  assert.deepEqual(c._favSecs, ["My favorites", "Radio", "Spotify playlists"]);
  const dash = { views: [{ sections: [{ cards: [{ ...conf }, { type: "tile", entity: "x" }] }] }] };
  let saved = null;
  c._hass.callWS = async (m) => (m.type === "lovelace/config" ? structuredClone(dash) : ((saved = m), null));
  c._favEdit = false;
  await c._saveFavSections(["Radio", "My favorites"]);
  assert.deepEqual(saved.config.views[0].sections[0].cards[0].favorites_hide_sections, ["Radio", "My favorites"]);
  assert.equal(saved.url_path, null);
  c._fav.set("media_player.kitchen", { status: "ok", blocks: [
    { title: "Radio", items: [{ name: "CNN", key: "r1", canPlay: true, resolve: () => null }] },
    { title: "Spotify playlists", items: [{ name: "Gym", key: "s1", canPlay: true, resolve: () => null }] } ] });
  html = c._html(c._cur);
  assert.ok(html.includes("Gym") && !html.includes("CNN") && !html.includes("Jazz"));
});
