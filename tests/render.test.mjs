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

const PLAYLIST_NODE = {
  title: "Playlists",
  children: [
    { title: "Chill", media_content_id: "spotify://e1/spotify:playlist:1", media_content_type: "spotify://playlist", media_class: "playlist", can_play: true, can_expand: true, thumbnail: "https://i.scdn.co/1" },
    { title: "Focus", media_content_id: "spotify://e1/spotify:playlist:2", media_content_type: "spotify://playlist", media_class: "playlist", can_play: true, can_expand: true, thumbnail: "https://i.scdn.co/2" },
  ],
};

test("every section renders for a Sonos group, default tabs", () => {
  const c = card({ layout: "stack" });
  assert.deepEqual(c._sections(), ["player", "favorites", "library", "speakers", "volumes"]);
  c._groupEdit = "media_player.kitchen";
  c._showMembers = true;
  const html = c._html(c._cur);
  for (const s of ["player", "speakers", "favorites", "library", "volumes"]) assert.ok(html.includes(`data-key="sec-${s}"`), s);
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

test("old 'browse' section maps to the library", () => {
  const c = card({ sections: ["browse", "library", "player"] });
  assert.deepEqual(c._sections(), ["library", "player"]);
});

test("library shows source chips and items, independent of the speaker", () => {
  const c = card({ sections: ["library"] }, "media_player.echo");
  const srcs = c._sources();
  assert.deepEqual(srcs.map((s) => s.key), ["spotify", "radio", "sonos"]);
  c._libKey = "spotify";
  c._libs.set("spotify", { sig: "media_player.spotify_me", path: [{ media_content_id: "x", media_content_type: "y", title: "Playlists" }], node: PLAYLIST_NODE, loading: false, error: null });
  const html = c._html(c._cur);
  assert.ok(html.includes('data-action="libsrc"') && html.includes(">Spotify<") && html.includes(">Radio<"));
  assert.ok(html.includes(">Chill<") && html.includes(">Focus<"));
  assert.ok(html.includes('data-action="lback"'));
  assert.ok(html.includes('class="hdr"'), "speaker bar on a card without player");
});

test("playing a library item resolves per speaker, and the queue menu needs enqueue", async () => {
  const calls = [];
  const hass = makeHass();
  hass.callService = async (...a) => calls.push(a);
  const c = card({ sections: ["library"] }, "media_player.bath", hass);
  c._showToast = () => {};
  const item = c._fromBrowse(PLAYLIST_NODE.children[0], "spotify", "spotify");
  await c._playItem(item, { enqueue: "next" });
  assert.deepEqual(calls[0], ["media_player", "play_media", { entity_id: "media_player.bath", media_content_id: "spotify://e1/spotify:playlist:1", media_content_type: "spotify://playlist", enqueue: "next" }]);
  const e = card({ sections: ["library"] }, "media_player.echo", hass);
  e._showToast = () => {};
  await e._playItem(item);
  assert.deepEqual(calls[1][2], { entity_id: "media_player.echo", media_content_id: "Chill", media_content_type: "SPOTIFY" });
  let err = "";
  e._showToast = (m) => (err = m);
  await e._playItem(c._fromBrowse({ title: "Fav", media_content_id: "FV:1", media_content_type: "favorite_item_id", can_play: true }, "sonos"));
  assert.match(err, /can't play/);
  assert.equal(calls.length, 2);

  c._libKey = "spotify";
  c._libs.set("spotify", { sig: "media_player.spotify_me", path: [], node: { ...PLAYLIST_NODE, children: [{ ...PLAYLIST_NODE.children[0], can_expand: false, thumbnail: "" }] }, loading: false, error: null });
  assert.ok(c._html(c._cur).includes('data-action="more"'), "Sonos has a queue");
  e._libKey = "spotify";
  e._libs = c._libs;
  assert.ok(!e._html(e._cur).includes('data-action="more"'), "Echo has no queue");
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

test("compact player, empty state, no sources", () => {
  const c = card({ sections: ["player"], player_style: "compact" });
  assert.ok(c._html(c._cur).includes("player compact"));
  const e = card({ platforms: ["nothing"] });
  assert.ok(e._html(e._cur).includes("No speakers found"));
  const hass = makeHass();
  hass.config.components = ["sonos"];
  delete hass.entities["media_player.spotify_me"];
  const n = card({ sections: ["library"], sources: ["spotify"] }, null, hass);
  assert.ok(n._html(n._cur).includes("No music sources found"));
});

test("speaker_picker: false hides the speaker pill in the player", () => {
  for (const player_style of ["large", "compact"]) {
    const on = card({ sections: ["player"], player_style });
    assert.ok(on._html(on._cur).includes('class="who"'), player_style);
    const off = card({ sections: ["player"], player_style, speaker_picker: false });
    assert.ok(!off._html(off._cur).includes('class="who"'), player_style);
  }
});
