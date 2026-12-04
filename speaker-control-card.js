/*
 * Speaker Control Card
 * One card for every speaker in Home Assistant: Music Assistant, Sonos, Echo devices
 * (alexa_media), Cast and anything else that is a media_player.
 * Split it into several cards on a dashboard (a big player, a favorites strip,
 * a library, search...). Cards with the same `sync_group` share the selected speaker.
 * It uses Home Assistant's media_player services, media_player/browse_media, and
 * the music_assistant.* actions (play_media, search, get_library, get_queue, transfer_queue).
 */

const VERSION = "0.4.2";
const CARD = "speaker-control-card";
const BUS = `${CARD}:select`;
const MA = "music_assistant";

/** MediaPlayerEntityFeature bits. */
export const F = {
  PAUSE: 1,
  SEEK: 2,
  VOLUME_SET: 4,
  VOLUME_MUTE: 8,
  PREVIOUS_TRACK: 16,
  NEXT_TRACK: 32,
  TURN_ON: 128,
  TURN_OFF: 256,
  PLAY_MEDIA: 512,
  SELECT_SOURCE: 2048,
  STOP: 4096,
  PLAY: 16384,
  SHUFFLE_SET: 32768,
  BROWSE_MEDIA: 131072,
  REPEAT_SET: 262144,
  GROUPING: 524288,
};

export const SECTIONS = ["player", "speakers", "favorites", "library", "search", "browse", "volumes"];
export const DEFAULT_PLATFORMS = [MA, "sonos", "alexa_media", "alexa_devices"];
const ECHO = new Set(["alexa_media", "alexa_devices"]);
const DEFAULT_SECTIONS = ["player", "speakers", "favorites", "browse", "volumes"];
const DEFAULT_SECTIONS_MA = ["player", "favorites", "library", "search", "speakers", "volumes"];

const SECTION_LABEL = {
  player: "Player",
  speakers: "Speakers",
  favorites: "Favorites",
  library: "Library",
  search: "Search",
  browse: "Browse",
  volumes: "Volumes",
};
const SECTION_ICON = {
  player: "mdi:play-circle-outline",
  speakers: "mdi:speaker-multiple",
  favorites: "mdi:star-outline",
  library: "mdi:bookshelf",
  search: "mdi:magnify",
  browse: "mdi:folder-music-outline",
  volumes: "mdi:tune-vertical",
};
const PLATFORM_ICON = {
  sonos: "mdi:speaker",
  alexa_media: "mdi:amazon-alexa",
  alexa_devices: "mdi:amazon-alexa",
  music_assistant: "mdi:speaker-wireless",
  cast: "mdi:cast-audio",
};
const STATE_LABEL = {
  playing: "Playing",
  paused: "Paused",
  idle: "Idle",
  standby: "Standby",
  off: "Off",
  on: "On",
  buffering: "Buffering",
  unavailable: "Unavailable",
  unknown: "Unknown",
};
const CLASS_ICON = {
  album: "mdi:album",
  artist: "mdi:account-music",
  playlist: "mdi:playlist-music",
  track: "mdi:music-note",
  podcast: "mdi:podcast",
  episode: "mdi:podcast",
  channel: "mdi:radio",
  radio: "mdi:radio",
  audiobook: "mdi:book-music",
  genre: "mdi:tag-music",
  composer: "mdi:account-music",
  app: "mdi:apps",
  music: "mdi:music",
  directory: "mdi:folder-music",
  folder: "mdi:folder-music",
};
/** Music Assistant media types: label for headings and tabs. */
export const MA_TYPES = {
  playlist: "Playlists",
  album: "Albums",
  artist: "Artists",
  track: "Tracks",
  radio: "Radio",
  podcast: "Podcasts",
  audiobook: "Audiobooks",
};
const MA_EXPANDABLE = new Set(["playlist", "album", "artist", "podcast", "audiobook"]);
const MA_ORDER = [
  ["name", "A–Z"],
  ["timestamp_added_desc", "Recently added"],
  ["last_played_desc", "Recently played"],
  ["play_count_desc", "Most played"],
];
const PAGE = 60;

/* ------------------------------------------------------------------ */
/* Pure helpers (unit tested)                                         */
/* ------------------------------------------------------------------ */

export function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

export function supports(st, flag) {
  return ((st?.attributes?.supported_features ?? 0) & flag) === flag;
}

const norm = (s) => String(s || "").toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/**
 * Music Assistant creates its own entity for each speaker it plays on. Drop the
 * original Sonos/Echo/... entity when a Music Assistant one has the same name.
 */
export function dedupePlayers(list) {
  const ma = new Set(list.filter((p) => p.platform === MA).map((p) => norm(p.name)));
  const amp = new Set(list.filter((p) => p.platform === "alexa_media").map((p) => norm(p.name)));
  return list.filter((p) => {
    if (p.platform === MA) return true;
    if (ma.has(norm(p.name))) return false;
    // Echo in both Alexa Media Player and the official Alexa Devices: keep the Alexa Media Player one.
    return !(p.platform === "alexa_devices" && amp.has(norm(p.name)));
  });
}

/** Integrations to find speakers from. `music_assistant_only` wins over `platforms`. */
export function platformsOf(config = {}) {
  if (config.music_assistant_only) return [MA];
  return config.platforms?.length ? config.platforms : DEFAULT_PLATFORMS;
}

/** The media_player entities this card manages, as [{id, name, platform}]. */
export function discoverPlayers(hass, config = {}) {
  const states = hass?.states || {};
  const reg = hass?.entities || {};
  const exclude = new Set(config.exclude || []);
  const names = {};
  const explicit = (config.entities || [])
    .map((e) => (typeof e === "string" ? { entity: e } : e))
    .filter((e) => e && typeof e.entity === "string");
  let ids;
  if (explicit.length) {
    for (const e of explicit) if (e.name) names[e.entity] = e.name;
    ids = explicit.map((e) => e.entity);
  } else {
    const platforms = platformsOf(config);
    ids = Object.values(reg)
      .filter((e) => e?.entity_id?.startsWith("media_player.") && platforms.includes(e.platform) && !e.hidden)
      .map((e) => e.entity_id);
  }
  let list = [...new Set(ids)]
    .filter((id) => states[id] && !exclude.has(id))
    .map((id) => ({ id, name: names[id] || states[id].attributes?.friendly_name || id, platform: reg[id]?.platform || "" }));
  if (!explicit.length) {
    if (config.dedupe !== false) list = dedupePlayers(list);
    list.sort((a, b) => a.name.localeCompare(b.name));
  }
  return list;
}

/**
 * Speakers grouped the way the speaker system groups them: [{leader, members}].
 * The leader (group coordinator) is group_members[0], as Home Assistant reports it.
 */
export function buildGroups(players, states) {
  const ids = new Set(players.map((p) => p.id));
  const members = (id) => {
    const gm = states[id]?.attributes?.group_members;
    return Array.isArray(gm) && gm.length > 1 ? gm : null;
  };
  const leaderOf = (id) => {
    const gm = members(id);
    if (!gm || !ids.has(gm[0])) return id;
    const lg = members(gm[0]);
    // Only trust the leader if it agrees that it leads (states can be mid-update).
    return gm[0] === id || (lg && lg[0] === gm[0]) ? gm[0] : id;
  };
  const map = new Map();
  for (const p of players) {
    const l = leaderOf(p.id);
    if (!map.has(l)) map.set(l, []);
    map.get(l).push(p.id);
  }
  return [...map.entries()].map(([leader, m]) => ({ leader, members: [leader, ...m.filter((x) => x !== leader)] }));
}

/** Current position in seconds, extrapolated while playing. */
export function mediaPosition(attrs, state, now = Date.now()) {
  const pos = Number(attrs?.media_position);
  if (attrs?.media_position == null || !Number.isFinite(pos)) return null;
  let p = pos;
  if (state === "playing" && attrs.media_position_updated_at) {
    const t = Date.parse(attrs.media_position_updated_at);
    if (Number.isFinite(t)) p += Math.max(0, now - t) / 1000;
  }
  const d = Number(attrs.media_duration);
  if (Number.isFinite(d) && d > 0) p = Math.min(p, d);
  return Math.max(0, p);
}

export function fmtTime(sec) {
  if (sec == null || !Number.isFinite(sec)) return "";
  const s = Math.floor(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${r}` : `${m}:${r}`;
}

/** New level per speaker so the group's average becomes `target`, keeping their balance. */
export function groupVolumePlan(levels, target) {
  const ids = Object.keys(levels);
  if (!ids.length) return {};
  const avg = ids.reduce((s, id) => s + levels[id], 0) / ids.length;
  const delta = target - avg;
  const out = {};
  for (const id of ids) out[id] = Math.round(Math.min(1, Math.max(0, levels[id] + delta)) * 100) / 100;
  return out;
}

/**
 * What to play for a custom favorite on a speaker of `platform`.
 * A favorite can carry one payload per platform (`music_assistant:`, `sonos:`, `alexa_media:`...),
 * an `any:` payload, or media_content_id/media_content_type (or `uri`) at the top level.
 * Music Assistant payloads use `uri` (or media_id) and return {kind: "ma", ...}.
 */
export function favoritePayload(item, platform) {
  if (!item || typeof item !== "object") return null;
  let raw = platform && item[platform];
  if (!raw) raw = item.any;
  if (!raw && (item.media_content_id != null || item.id != null || item.uri != null)) {
    if (Array.isArray(item.platforms) && !item.platforms.includes(platform)) return null;
    raw = item;
  }
  if (!raw || typeof raw !== "object") return null;
  const uri = raw.uri ?? raw.media_id;
  if (uri != null) {
    if (platform !== MA) return null;
    const out = { kind: "ma", media_id: String(uri) };
    if (raw.media_type) out.media_type = String(raw.media_type);
    if (raw.enqueue) out.enqueue = raw.enqueue;
    if (raw.radio_mode) out.radio_mode = true;
    return out;
  }
  const id = raw.media_content_id ?? raw.id;
  const type = raw.media_content_type ?? raw.type;
  if (id == null || !type) return null;
  const out = { media_content_id: String(id), media_content_type: String(type) };
  if (raw.enqueue) out.enqueue = raw.enqueue;
  return out;
}

/** "Artist A, Artist B" from a Music Assistant item. */
export function maArtists(x) {
  const a = x?.artists;
  if (Array.isArray(a)) return a.map((y) => (typeof y === "string" ? y : y?.name)).filter(Boolean).join(", ");
  return typeof x?.artist === "string" ? x.artist : "";
}

/** Card item from a Music Assistant library/search result. */
export function fromMa(x) {
  const type = x.media_type || "track";
  const sub = [maArtists(x), type === "track" && x.album?.name ? x.album.name : ""].filter(Boolean).join(" · ") || (x.owner ? String(x.owner) : "");
  return {
    name: x.name + (x.version ? ` (${x.version})` : ""),
    sub,
    image: typeof x.image === "string" ? x.image : x.image?.path || "",
    icon: CLASS_ICON[type] || "mdi:music",
    type,
    canPlay: true,
    canExpand: MA_EXPANDABLE.has(type),
    round: type === "artist",
    payload: { kind: "ma", media_id: x.uri, media_type: type },
    browse: { media_content_id: x.uri, media_content_type: type },
  };
}

/** "Title · Artist" of the next queue item from a music_assistant.get_queue response entry. */
export function upNext(q) {
  const n = q?.next_item;
  if (!n) return "";
  const m = n.media_item;
  if (m?.name) return [m.name, maArtists(m)].filter(Boolean).join(" · ");
  return n.name || "";
}

/** Dominant, reasonably saturated colour of an RGBA pixel array, as [r,g,b], or null. */
export function pickAccent(data) {
  const bins = Array.from({ length: 12 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
  let n = 0;
  for (let i = 0; i + 3 < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (data[i + 3] < 128) continue;
    n++;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const c = (max - min) / 255;
    const l = (max + min) / 510;
    if (c < 0.18 || l < 0.15 || l > 0.88) continue;
    let h;
    if (max === r) h = ((g - b) / (max - min)) % 6;
    else if (max === g) h = (b - r) / (max - min) + 2;
    else h = (r - g) / (max - min) + 4;
    const deg = (h * 60 + 360) % 360;
    const bin = bins[Math.floor(deg / 30) % 12];
    bin.w += c;
    bin.r += r * c;
    bin.g += g * c;
    bin.b += b * c;
  }
  const best = bins.reduce((a, b) => (b.w > a.w ? b : a));
  if (!n || best.w < n * 0.04) return null;
  return [best.r, best.g, best.b].map((v) => Math.round(v / best.w));
}

/** Text colour that reads on top of [r,g,b]. */
export function onColor(rgb) {
  const lin = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return lum > 0.4 ? "#111" : "#fff";
}

/**
 * Bring `from`'s children in line with `to`'s, reusing nodes where possible so images
 * don't reload and sliders being dragged keep their position. `keep(el)` → leave el alone.
 */
export function morph(from, to, keep = () => false) {
  const a = Array.from(from.childNodes);
  const b = Array.from(to.childNodes);
  for (let i = 0; i < b.length; i++) {
    const n = b[i];
    const o = a[i];
    if (!o) {
      from.appendChild(n);
      continue;
    }
    const same =
      o.nodeType === n.nodeType &&
      o.nodeName === n.nodeName &&
      (o.nodeType !== 1 || o.getAttribute("data-key") === n.getAttribute("data-key"));
    if (!same) {
      from.replaceChild(n, o);
      continue;
    }
    if (o.nodeType !== 1) {
      if (o.nodeValue !== n.nodeValue) o.nodeValue = n.nodeValue;
      continue;
    }
    if (keep(o)) continue;
    for (const at of Array.from(o.attributes)) if (!n.hasAttribute(at.name)) o.removeAttribute(at.name);
    for (const at of Array.from(n.attributes)) if (o.getAttribute(at.name) !== at.value) o.setAttribute(at.name, at.value);
    morph(o, n, keep);
    if (o.tagName === "INPUT" && n.hasAttribute("value") && o.value !== n.getAttribute("value")) o.value = n.getAttribute("value");
    if (o.tagName === "SELECT") {
      const sel = Array.from(n.children).findIndex((x) => x.hasAttribute("selected"));
      if (sel >= 0 && o.selectedIndex !== sel) o.selectedIndex = sel;
    }
  }
  while (from.childNodes.length > b.length) from.removeChild(from.lastChild);
}

function readStored(group) {
  try {
    return globalThis.localStorage?.getItem(`${CARD}:${group}`) || null;
  } catch {
    return null;
  }
}

function writeStored(group, id) {
  try {
    globalThis.localStorage?.setItem(`${CARD}:${group}`, id);
  } catch {
    /* private mode etc. */
  }
}

/* ------------------------------------------------------------------ */
/* Styles                                                             */
/* ------------------------------------------------------------------ */

const CSS = `
:host {
  --sc-accent: var(--primary-color);
  --sc-on-accent: var(--text-primary-color, #fff);
  --sc-bg: var(--ha-card-background, var(--card-background-color, #fff));
  --sc-muted: var(--secondary-text-color);
  --sc-line: var(--divider-color, rgba(127,127,127,.2));
  --sc-soft: color-mix(in srgb, var(--primary-text-color) 7%, transparent);
  --sc-track: color-mix(in srgb, var(--primary-text-color) 15%, transparent);
  display: block;
  height: 100%;
}
ha-card { position: relative; overflow: hidden; height: 100%; display: flex; flex-direction: column; color: var(--primary-text-color); }
.bg { position: absolute; inset: -25%; background-size: cover; background-position: center; filter: blur(50px) saturate(1.6);
  opacity: 0; transition: opacity .7s ease; pointer-events: none; }
.bg.on { opacity: .6; }
.veil { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity .7s ease;
  background: linear-gradient(180deg, color-mix(in srgb, var(--sc-bg) 45%, transparent) 0%, color-mix(in srgb, var(--sc-bg) 80%, transparent) 55%, var(--sc-bg) 100%); }
.veil.on { opacity: 1; }
.root { position: relative; z-index: 1; display: flex; flex-direction: column; flex: 1; min-height: 0; }
.ver { position: absolute; right: 10px; bottom: 1px; font-size: .55rem; opacity: .35; z-index: 2; pointer-events: none; }
button { font: inherit; color: inherit; background: none; border: 0; padding: 0; margin: 0; cursor: pointer; -webkit-tap-highlight-color: transparent; }
button:focus-visible, [role=button]:focus-visible { outline: 2px solid var(--sc-accent); outline-offset: 2px; }
.ell { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ib { width: 40px; height: 40px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none;
  color: var(--primary-text-color); transition: background .15s, transform .1s, color .2s; }
.ib:hover { background: var(--sc-soft); }
.ib:active { transform: scale(.9); }
.ib.on { color: var(--sc-accent); }
.ib.sm { width: 34px; height: 34px; }
.ib.sm ha-icon { --mdc-icon-size: 20px; }
.title { padding: 14px 18px 0; font-size: 1.05rem; font-weight: 600; }
/* When the dashboard gives the card a fixed height, sections scroll instead of spilling under the tab bar,
   and the player shrinks its artwork first. */
.sec { display: flex; flex-direction: column; flex: 0 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
.sec > * { flex-shrink: 0; }
.sec > .player.large { flex-shrink: 1; min-height: 0; }
.scroll { overflow-y: auto; overscroll-behavior: contain; }

/* who / badge */
.who { display: inline-flex; align-items: center; gap: 6px; padding: 6px 10px 6px 8px; border-radius: 999px; background: var(--sc-soft);
  font-weight: 500; font-size: .88rem; max-width: 100%; min-width: 0; transition: background .15s; }
.who:hover { background: color-mix(in srgb, var(--primary-text-color) 11%, transparent); }
.who ha-icon { --mdc-icon-size: 18px; flex: none; }
.who .chev { opacity: .6; }
.badge { background: var(--sc-accent); color: var(--sc-on-accent); border-radius: 999px; font-size: .68rem; padding: 1px 7px; font-weight: 600; flex: none; }

/* large player */
.player { padding: 14px 20px 14px; display: flex; flex-direction: column; align-items: center; gap: 14px; container-type: inline-size; }
.ptop { align-self: stretch; display: flex; align-items: center; justify-content: space-between; gap: 8px; min-height: 36px; }
.art { height: min(100cqw, var(--sc-art, 300px)); width: auto; aspect-ratio: 1; min-height: 64px; border-radius: 18px; overflow: hidden; flex: 0 1 auto;
  box-shadow: 0 14px 36px rgba(0,0,0,.28), 0 2px 6px rgba(0,0,0,.12);
  background: color-mix(in srgb, var(--sc-accent) 18%, var(--sc-bg)); display: flex; align-items: center; justify-content: center; }
.art img { width: 100%; height: 100%; object-fit: cover; display: block; }
.art ha-icon { --mdc-icon-size: 72px; color: var(--sc-accent); opacity: .65; }
.meta { text-align: center; width: 100%; min-width: 0; }
.meta .t { font-size: 1.3rem; font-weight: 650; line-height: 1.3; letter-spacing: -.01em; }
.meta .a { color: var(--sc-muted); margin-top: 3px; font-size: .95rem; }
.upnext { font-size: .78rem; color: var(--sc-muted); margin-top: 6px; display: flex; justify-content: center; gap: 4px; }
.upnext b { font-weight: 600; color: var(--primary-text-color); opacity: .8; flex: none; }
.prog { width: 100%; }
.bar { height: 6px; border-radius: 3px; background: var(--sc-track); position: relative; }
.bar.seek { cursor: pointer; }
.bar.seek::after { content: ""; position: absolute; inset: -10px 0; }
.bar i { position: absolute; left: 0; top: 0; bottom: 0; background: var(--sc-accent); border-radius: 3px; transition: width .9s linear; }
.times { display: flex; justify-content: space-between; font-size: .72rem; color: var(--sc-muted); margin-top: 6px; font-variant-numeric: tabular-nums; }
.ctl { display: flex; align-items: center; justify-content: center; gap: 12px; }
.ctl .ib ha-icon { --mdc-icon-size: 26px; }
.play { width: 64px; height: 64px; border-radius: 50%; background: var(--sc-accent); color: var(--sc-on-accent); flex: none;
  display: inline-flex; align-items: center; justify-content: center; transition: transform .1s, background .4s;
  box-shadow: 0 8px 20px color-mix(in srgb, var(--sc-accent) 45%, transparent); }
.play:active { transform: scale(.93); }
.play ha-icon { --mdc-icon-size: 34px; }
.power { display: inline-flex; align-items: center; gap: 8px; padding: 10px 18px; border-radius: 999px; background: var(--sc-accent);
  color: var(--sc-on-accent); font-weight: 600; }
.vol { width: 100%; display: flex; align-items: center; gap: 6px; }
.vol .pct { width: 3.2ch; text-align: right; font-size: .8rem; color: var(--sc-muted); font-variant-numeric: tabular-nums; flex: none; }
.vol .nm { width: 30%; max-width: 140px; font-size: .85rem; flex: none; }
.members { width: 100%; display: flex; flex-direction: column; gap: 2px; padding: 6px 10px; border-radius: 14px; background: var(--sc-soft); box-sizing: border-box; }
.srcsel, .sel { font: inherit; font-size: .85rem; color: var(--primary-text-color); background: var(--sc-soft); border: 0; border-radius: 10px; padding: 8px 10px; }
.srcsel { align-self: stretch; }

/* compact player and header */
.player.compact { flex-direction: row; flex-wrap: wrap; align-items: center; gap: 10px 12px; padding: 12px 14px; }
.player.compact .art { width: 64px; border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,.2); }
.player.compact .art ha-icon { --mdc-icon-size: 30px; }
.player.compact .meta { flex: 1; text-align: left; }
.player.compact .meta .t { font-size: 1rem; }
.player.compact .meta .a { font-size: .82rem; }
.player.compact .upnext { justify-content: flex-start; }
.player.compact .who { padding: 2px 8px 2px 6px; font-size: .76rem; margin-bottom: 4px; }
.player.compact .ctl { gap: 0; }
.player.compact .play { width: 44px; height: 44px; box-shadow: none; }
.player.compact .play ha-icon { --mdc-icon-size: 26px; }
.player.compact .prog, .player.compact .vol, .player.compact .members { flex-basis: 100%; }
.player.compact .bar { height: 4px; }
.hdr { display: flex; align-items: center; gap: 6px; padding: 10px 10px 6px 12px; }
.hdr .pick { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; text-align: left; padding: 4px; border-radius: 12px; }
.hdr .pick:hover { background: var(--sc-soft); }
.hdr .info small { display: block; color: var(--sc-muted); font-size: .78rem; }

/* sliders */
input[type=range] { -webkit-appearance: none; appearance: none; flex: 1; min-width: 0; height: 30px; background: transparent; margin: 0; --p: 50%; cursor: pointer; }
input[type=range]:focus { outline: none; }
input[type=range]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px;
  background: linear-gradient(to right, var(--sc-accent) var(--p), var(--sc-track) var(--p)); }
input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 18px; border-radius: 50%; background: #fff;
  margin-top: -6px; box-shadow: 0 1px 4px rgba(0,0,0,.4); transition: transform .1s; }
input[type=range]:active::-webkit-slider-thumb { transform: scale(1.2); }
input[type=range]::-moz-range-track { height: 6px; border-radius: 3px; background: var(--sc-track); }
input[type=range]::-moz-range-progress { height: 6px; border-radius: 3px; background: var(--sc-accent); }
input[type=range]::-moz-range-thumb { width: 18px; height: 18px; border: 0; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0,0,0,.4); }

/* section heads */
.shead { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 16px 4px; font-weight: 600; font-size: .95rem; }
.act { font-size: .8rem; font-weight: 500; color: var(--sc-accent); padding: 5px 9px; border-radius: 8px; }
.act:hover { background: var(--sc-soft); }
.note { margin: 8px 16px 0; padding: 10px 12px; border-radius: 12px; background: var(--sc-soft); font-size: .82rem; color: var(--sc-muted); display: flex; gap: 8px; align-items: center; }
.note ha-icon { --mdc-icon-size: 18px; flex: none; }

/* speakers */
.list { display: flex; flex-direction: column; gap: 2px; padding: 4px 8px 10px; }
.spk { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 14px; cursor: pointer; transition: background .15s; }
.spk:hover { background: var(--sc-soft); }
.spk.sel { background: color-mix(in srgb, var(--sc-accent) 15%, transparent); }
.thumb { width: 46px; height: 46px; border-radius: 11px; overflow: hidden; flex: none; position: relative; background: var(--sc-soft);
  display: flex; align-items: center; justify-content: center; }
.thumb.round { border-radius: 50%; }
.thumb img { width: 100%; height: 100%; object-fit: cover; }
.thumb ha-icon { --mdc-icon-size: 24px; color: var(--sc-muted); }
.eq { position: absolute; right: 3px; bottom: 3px; display: flex; gap: 2px; align-items: flex-end; height: 11px; padding: 2px 3px; background: rgba(0,0,0,.5); border-radius: 4px; }
.eq i { width: 2px; height: 3px; background: #fff; border-radius: 1px; animation: eq 1s ease-in-out infinite; }
.eq i:nth-child(2) { animation-delay: -.35s; }
.eq i:nth-child(3) { animation-delay: -.7s; }
@keyframes eq { 0%, 100% { height: 3px; } 50% { height: 11px; } }
.info { flex: 1; min-width: 0; }
.info .n { font-weight: 500; }
.plus { color: var(--sc-muted); font-weight: 400; }
.info .s { font-size: .8rem; color: var(--sc-muted); margin-top: 1px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 8px 10px 66px; }
.chip { padding: 6px 12px; border-radius: 999px; border: 1px solid var(--sc-line); font-size: .82rem; display: inline-flex; gap: 6px; align-items: center;
  transition: background .15s, color .15s; white-space: nowrap; flex: none; }
.chip ha-icon { --mdc-icon-size: 16px; }
.chip.on { background: var(--sc-accent); color: var(--sc-on-accent); border-color: transparent; }
.chip.fixed { opacity: .75; cursor: default; }
.chip.txt { border-style: dashed; }

/* volumes */
.vols { display: flex; flex-direction: column; gap: 2px; padding: 4px 16px 12px; }
.vols .vol.master .nm { font-weight: 600; }

/* tiles and rows */
.grid { display: grid; gap: 14px 12px; padding: 8px 16px 16px; }
.grid.row { grid-auto-flow: column; grid-auto-columns: var(--sc-tile, 104px); overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; padding-bottom: 12px; }
.grid.row::-webkit-scrollbar { display: none; }
.grid.row .tile { scroll-snap-align: start; }
.tile { display: flex; flex-direction: column; gap: 7px; text-align: left; min-width: 0; cursor: pointer; }
.cover { aspect-ratio: 1; border-radius: 13px; overflow: hidden; position: relative; display: flex; align-items: center; justify-content: center;
  background: color-mix(in srgb, var(--sc-accent) 16%, var(--sc-bg)); box-shadow: 0 2px 8px rgba(0,0,0,.14); transition: transform .18s, box-shadow .18s; }
.tile.round .cover { border-radius: 50%; }
.tile:hover .cover { transform: translateY(-2px); box-shadow: 0 10px 22px rgba(0,0,0,.22); }
.tile:active .cover { transform: scale(.97); }
.cover img { width: 100%; height: 100%; object-fit: cover; display: block; }
.cover > ha-icon { --mdc-icon-size: 36px; color: var(--sc-accent); opacity: .75; }
.pl { position: absolute; right: 6px; bottom: 6px; width: 34px; height: 34px; border-radius: 50%; background: var(--sc-accent); color: var(--sc-on-accent);
  display: flex; align-items: center; justify-content: center; opacity: 0; transform: translateY(4px); transition: opacity .15s, transform .15s;
  box-shadow: 0 3px 10px rgba(0,0,0,.3); }
.tile.round .pl { right: 2px; bottom: 2px; }
.pl ha-icon { --mdc-icon-size: 20px; }
.tile:hover .pl, .tile:focus-visible .pl { opacity: 1; transform: none; }
@media (hover: none) { .pl.touch { opacity: 1; transform: none; } }
.tn { font-size: .8rem; line-height: 1.25; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tile.round .tn { text-align: center; }
.ts { font-size: .72rem; color: var(--sc-muted); margin-top: -4px; }
.tile.round .ts { text-align: center; }
.fh { padding: 10px 16px 0; font-size: .72rem; text-transform: uppercase; letter-spacing: .07em; color: var(--sc-muted); font-weight: 600;
  display: flex; justify-content: space-between; align-items: center; }
.crumb { display: flex; align-items: center; gap: 4px; padding: 8px 10px 0; min-height: 40px; }
.crumb .ct { font-weight: 600; font-size: .95rem; flex: 1; min-width: 0; }
.blist { display: flex; flex-direction: column; padding: 4px 8px 12px; }
.bitem { display: flex; align-items: center; gap: 12px; padding: 6px 4px 6px 8px; border-radius: 12px; text-align: left; width: 100%; box-sizing: border-box; cursor: pointer; }
.bitem:hover { background: var(--sc-soft); }
.bitem .thumb { width: 42px; height: 42px; border-radius: 8px; }
.bitem .thumb.round { border-radius: 50%; }
.bitem > ha-icon { opacity: .5; flex: none; }
.more { display: flex; justify-content: center; padding: 0 16px 16px; }
.more .act { border: 1px solid var(--sc-line); padding: 8px 16px; border-radius: 999px; }

/* library / search controls */
.tabsrow { display: flex; gap: 6px; padding: 12px 16px 4px; overflow-x: auto; scrollbar-width: none; }
.tabsrow::-webkit-scrollbar { display: none; }
.tools { display: flex; gap: 8px; padding: 8px 16px 0; align-items: center; }
.field { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; background: var(--sc-soft); border-radius: 12px; padding: 0 12px; height: 40px; }
.field ha-icon { --mdc-icon-size: 20px; color: var(--sc-muted); flex: none; }
.field input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; font: inherit; font-size: .92rem; color: var(--primary-text-color); height: 100%; }
.field input::placeholder { color: var(--sc-muted); }
.field input::-webkit-search-cancel-button { display: none; }
.field .ib { margin-right: -8px; }
.tools .ib.on { background: color-mix(in srgb, var(--sc-accent) 15%, transparent); }

/* detail overlay */
.dhead { display: flex; gap: 14px; padding: 4px 16px 8px; align-items: flex-end; }
.dhead .dcover { width: 112px; height: 112px; border-radius: 14px; overflow: hidden; flex: none; box-shadow: 0 8px 22px rgba(0,0,0,.25);
  background: color-mix(in srgb, var(--sc-accent) 16%, var(--sc-bg)); display: flex; align-items: center; justify-content: center; }
.dhead .dcover.round { border-radius: 50%; }
.dhead .dcover img { width: 100%; height: 100%; object-fit: cover; }
.dhead .dcover ha-icon { --mdc-icon-size: 44px; color: var(--sc-accent); }
.dhead .dt { font-size: 1.15rem; font-weight: 650; line-height: 1.25; }
.dhead .ds { color: var(--sc-muted); font-size: .85rem; margin-top: 2px; }
.dbtns { display: flex; gap: 8px; padding: 4px 16px 6px; flex-wrap: wrap; }
.pill { display: inline-flex; align-items: center; gap: 6px; padding: 8px 16px; border-radius: 999px; font-weight: 600; font-size: .85rem; background: var(--sc-soft); }
.pill.main { background: var(--sc-accent); color: var(--sc-on-accent); }
.pill ha-icon { --mdc-icon-size: 18px; }

/* menu sheet */
.scrim { position: absolute; inset: 0; z-index: 8; background: rgba(0,0,0,.35); display: flex; align-items: flex-end; animation: fade .15s ease; }
@keyframes fade { from { opacity: 0; } }
.sheet { width: 100%; background: var(--sc-bg); border-radius: 18px 18px 0 0; padding: 8px 8px 12px; box-shadow: 0 -8px 30px rgba(0,0,0,.25); animation: rise .18s ease; }
.sheet .sh { padding: 10px 12px 8px; display: flex; gap: 12px; align-items: center; border-bottom: 1px solid var(--sc-line); margin-bottom: 4px; }
.sheet .opt { display: flex; align-items: center; gap: 14px; width: 100%; padding: 12px 14px; border-radius: 12px; text-align: left; font-size: .92rem; }
.sheet .opt:hover { background: var(--sc-soft); }
.sheet .opt ha-icon { --mdc-icon-size: 22px; color: var(--sc-muted); }

/* misc */
.tabs { display: flex; flex: none; border-top: 1px solid var(--sc-line); padding: 4px 6px 12px; margin-top: auto; position: relative; z-index: 1; background: color-mix(in srgb, var(--sc-bg) 70%, transparent); }
.tab { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 0 2px; border-radius: 10px; font-size: .64rem; color: var(--sc-muted); transition: color .2s; }
.tab span { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tab ha-icon { --mdc-icon-size: 22px; }
.tab.on { color: var(--sc-accent); font-weight: 600; }
.overlay { position: absolute; inset: 0; z-index: 5; background: var(--sc-bg); display: flex; flex-direction: column; overflow-y: auto; animation: rise .18s ease; }
@keyframes rise { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.empty { padding: 28px 20px; text-align: center; color: var(--sc-muted); display: flex; flex-direction: column; align-items: center; gap: 8px; font-size: .9rem; }
.empty ha-icon { --mdc-icon-size: 40px; opacity: .5; }
.empty code { font-size: .8rem; }
.spin { width: 22px; height: 22px; border-radius: 50%; border: 2.5px solid var(--sc-track); border-top-color: var(--sc-accent); animation: spin .8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
.toast { position: absolute; left: 12px; right: 12px; bottom: 64px; z-index: 9; padding: 10px 14px; border-radius: 12px; font-size: .85rem;
  background: var(--primary-text-color); color: var(--sc-bg); box-shadow: 0 6px 20px rgba(0,0,0,.25); animation: rise .18s ease; }
.toast.err { background: var(--error-color, #db4437); color: #fff; }
`;

/* ------------------------------------------------------------------ */
/* Card                                                               */
/* ------------------------------------------------------------------ */

const Base = globalThis.HTMLElement ?? class {};

class SpeakerControlCard extends Base {
  constructor() {
    super();
    this._tab = null;
    this._sel = null;
    this._picker = false;
    this._groupEdit = null;
    this._showMembers = false;
    this._fav = new Map();
    this._br = null;
    this._lib = { type: null, order: "name", favorite: false, q: "", key: "", items: [], done: false, loading: false, error: null };
    this._search = { q: "", type: "all", res: null, loading: false, seq: 0, error: null };
    this._detail = [];
    this._menu = null;
    this._queue = { key: "", next: "" };
    this._items = [];
    this._signed = new Map();
    this._accent = new Map();
    this._hold = null;
    this._dragging = null;
    this._timers = new Map();
    this._toast = null;
    this._raf = 0;
    this._onBus = (e) => {
      const d = e.detail || {};
      if (d.from === this || d.group !== this._group || d.id === this._sel) return;
      this._sel = d.id;
      this._groupEdit = null;
      this._render();
    };
    this._onUp = () => {
      if (!this._dragging) return;
      this._hold = { key: this._dragging.dataset.hold, until: performance.now() + 2500 };
      this._dragging = null;
    };
  }

  static getStubConfig() {
    return {};
  }

  static getConfigElement() {
    return document.createElement(`${CARD}-editor`);
  }

  setConfig(config) {
    if (!config) throw new Error("Invalid configuration");
    let sections = null;
    if (config.sections?.length) {
      sections = config.sections.filter((s) => SECTIONS.includes(s));
      if (!sections.length) throw new Error(`'sections' must list some of: ${SECTIONS.join(", ")}`);
    }
    if (config.favorites != null && !Array.isArray(config.favorites)) throw new Error("'favorites' must be a list");
    this._config = {
      layout: "tabs",
      player_style: "large",
      background: "artwork",
      accent: "artwork",
      sync_group: "default",
      favorites_browse: true,
      favorites_style: "grid",
      volumes_scope: "group",
      ...config,
      sections,
    };
    this._group = String(this._config.sync_group);
    if (this._sel == null) this._sel = readStored(this._group);
    this._render();
  }

  set hass(hass) {
    const old = this._hass;
    this._hass = hass;
    if (!this._config) return;
    if (!old || old.entities !== hass.entities || (this._watch || []).some((id) => old.states[id] !== hass.states[id])) this._render();
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    window.addEventListener(BUS, this._onBus);
    window.addEventListener("pointerup", this._onUp);
    window.addEventListener("pointercancel", this._onUp);
    this._tick = setInterval(() => {
      if (this._cur?.st?.state === "playing" && this._shows("player")) this._render();
    }, 1000);
    this._render();
  }

  disconnectedCallback() {
    window.removeEventListener(BUS, this._onBus);
    window.removeEventListener("pointerup", this._onUp);
    window.removeEventListener("pointercancel", this._onUp);
    clearInterval(this._tick);
  }

  getCardSize() {
    const size = { player: this._config?.player_style === "compact" ? 3 : 8, speakers: 4, favorites: 4, library: 6, search: 6, browse: 5, volumes: 3 };
    const secs = this._visibleSections();
    return secs.reduce((s, x) => s + (size[x] || 3), 0) + (secs.length > 1 && this._config?.layout !== "stack" ? 1 : 0);
  }

  getGridOptions() {
    return { columns: 12, min_columns: 4, rows: "auto" };
  }

  /* ---------------- state ---------------- */

  /** Sections from the config, or a default that depends on whether Music Assistant is there. */
  _sections() {
    const c = this._config;
    if (c?.sections) return c.sections;
    return this._players?.some((p) => p.platform === MA) ? DEFAULT_SECTIONS_MA : DEFAULT_SECTIONS;
  }

  _visibleSections() {
    const c = this._config;
    if (!c) return [];
    const secs = this._sections();
    if (!secs.includes(this._tab)) this._tab = secs[0];
    return c.layout === "stack" || secs.length === 1 ? secs : [this._tab];
  }

  _shows(section) {
    return this._visibleSections().includes(section);
  }

  _current() {
    const groups = this._groups;
    if (!groups?.length) return null;
    const states = this._hass.states;
    let g = this._sel && groups.find((x) => x.members.includes(this._sel));
    if (!g) g = groups.find((x) => states[x.leader]?.state === "playing") || groups[0];
    return { group: g, id: g.leader, st: states[g.leader], player: this._player(g.leader) };
  }

  _player(id) {
    return this._players.find((p) => p.id === id);
  }

  _name(id) {
    return this._player(id)?.name || this._hass.states[id]?.attributes?.friendly_name || id;
  }

  _isMa(id) {
    return this._player(id)?.platform === MA || this._hass.entities?.[id]?.platform === MA;
  }

  /** Any Music Assistant entity, for library lookups that don't depend on the speaker. */
  _anyMa(cur) {
    if (cur && this._isMa(cur.id)) return cur.id;
    return (
      this._players.find((p) => p.platform === MA)?.id ||
      Object.values(this._hass.entities || {}).find((e) => e.platform === MA && e.entity_id.startsWith("media_player."))?.entity_id ||
      null
    );
  }

  _hasMa() {
    return !!this._anyMa(null);
  }

  _select(id) {
    this._sel = id;
    this._groupEdit = null;
    this._showMembers = false;
    writeStored(this._group, id);
    window.dispatchEvent(new CustomEvent(BUS, { detail: { group: this._group, id, from: this } }));
    this._render();
  }

  _art(st) {
    const a = st?.attributes || {};
    return a.entity_picture_local || a.entity_picture || "";
  }

  /** Browse thumbnails under /api/ need a signed URL. */
  _thumb(url) {
    if (!url) return "";
    if (!url.startsWith("/api/") || url.includes("authSig=") || url.includes("token=")) return url;
    const hit = this._signed.get(url);
    if (hit) return hit === "pending" ? "" : hit;
    this._signed.set(url, "pending");
    this._hass
      .callWS({ type: "auth/sign_path", path: url, expires: 86400 })
      .then((r) => this._signed.set(url, r.path))
      .catch(() => this._signed.set(url, url))
      .finally(() => this._render());
    return "";
  }

  /** Register an item for click handling during this render; returns its index. */
  _reg(item) {
    this._items.push(item);
    return this._items.length - 1;
  }

  /* ---------------- Music Assistant calls ---------------- */

  async _maCall(service, data, target) {
    const msg = { type: "call_service", domain: MA, service, service_data: data || {}, return_response: true };
    if (target) msg.target = target;
    const r = await this._hass.callWS(msg);
    return r?.response;
  }

  /** The Music Assistant config entry id (needed for search and get_library). */
  async _maEntry() {
    if (this._config.music_assistant_entry) return this._config.music_assistant_entry;
    if (this._maEntryId) return this._maEntryId;
    if (!this._maEntryP) {
      this._maEntryP = (async () => {
        try {
          const r = await this._hass.callWS({ type: "config_entries/get", domain: MA });
          const e = (r || []).find((x) => x.state === "loaded") || (r || [])[0];
          if (e) return e.entry_id;
        } catch {
          /* not admin: fall back to the device's config entries */
        }
        const ids = new Set();
        for (const e of Object.values(this._hass.entities || {})) {
          if (e.platform !== MA) continue;
          for (const x of this._hass.devices?.[e.device_id]?.config_entries || []) ids.add(x);
        }
        for (const id of ids) {
          try {
            await this._maCall("get_library", { config_entry_id: id, media_type: "playlist", limit: 1 });
            return id;
          } catch {
            /* not the Music Assistant entry */
          }
        }
        throw new Error("Couldn't find Music Assistant. Set 'music_assistant_entry' in the card.");
      })();
    }
    try {
      this._maEntryId = await this._maEntryP;
      return this._maEntryId;
    } finally {
      this._maEntryP = null;
    }
  }

  /* ---------------- render ---------------- */

  _render() {
    if (this._raf) return;
    const run = () => {
      this._raf = 0;
      this._draw();
    };
    this._raf = globalThis.requestAnimationFrame ? requestAnimationFrame(run) : setTimeout(run, 16);
  }

  _prepare() {
    this._players = discoverPlayers(this._hass, this._config);
    this._groups = buildGroups(this._players, this._hass.states);
    this._watch = [...this._players.map((p) => p.id), this._config.favorites_source].filter(Boolean);
    this._cur = this._current();
    return this._cur;
  }

  _draw() {
    if (!this._hass || !this._config) return;
    if (!this.shadowRoot) {
      this.attachShadow({ mode: "open" });
      this.shadowRoot.innerHTML = `<style>${CSS}</style><ha-card><div class="bg"></div><div class="veil"></div><div class="root"></div><div class="ver">v${VERSION}</div></ha-card>`;
      this._bind();
    }
    const cur = this._prepare();
    const tpl = document.createElement("template");
    tpl.innerHTML = this._html(cur);
    morph(this.shadowRoot.querySelector(".root"), tpl.content, (el) => this._held(el));
    this._paint(cur);
  }

  _held(el) {
    if (el.tagName !== "INPUT") return false;
    if (el.type !== "range") return el === this.shadowRoot?.activeElement;
    if (!el.dataset.hold) return false;
    if (el === this._dragging) return true;
    return !!this._hold && this._hold.key === el.dataset.hold && performance.now() < this._hold.until;
  }

  _paint(cur) {
    const card = this.shadowRoot.querySelector("ha-card");
    const art = cur ? this._art(cur.st) : "";
    const showBg = this._config.background === "artwork" && !!art && this._shows("player") && !this._picker && !this._detail.length;
    const bg = this.shadowRoot.querySelector(".bg");
    if (showBg && bg.dataset.url !== art) {
      bg.style.backgroundImage = `url("${art.replace(/"/g, "%22")}")`;
      bg.dataset.url = art;
    }
    bg.classList.toggle("on", showBg);
    this.shadowRoot.querySelector(".veil").classList.toggle("on", showBg);
    let rgb = null;
    if (this._config.accent === "artwork" && art) {
      if (!this._accent.has(art)) this._loadAccent(art);
      rgb = this._accent.get(art);
    }
    if (rgb) {
      card.style.setProperty("--sc-accent", `rgb(${rgb.join(",")})`);
      card.style.setProperty("--sc-on-accent", onColor(rgb));
    } else {
      card.style.removeProperty("--sc-accent");
      card.style.removeProperty("--sc-on-accent");
    }
  }

  _loadAccent(url) {
    this._accent.set(url, null);
    if (this._accent.size > 60) this._accent.delete(this._accent.keys().next().value);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const cv = document.createElement("canvas");
        cv.width = cv.height = 24;
        const ctx = cv.getContext("2d", { willReadFrequently: true });
        ctx.drawImage(img, 0, 0, 24, 24);
        const rgb = pickAccent(ctx.getImageData(0, 0, 24, 24).data);
        if (rgb) {
          this._accent.set(url, rgb);
          this._render();
        }
      } catch {
        /* cross-origin artwork: keep the theme colour */
      }
    };
    img.src = url;
  }

  _html(cur) {
    const c = this._config;
    this._items = [];
    let out = c.title ? `<div class="title ell">${esc(c.title)}</div>` : "";
    if (!cur) {
      return (
        out +
        `<div class="empty"><ha-icon icon="mdi:speaker-off"></ha-icon><div>No speakers found</div>
        <div>${c.music_assistant_only ? "Music Assistant only is on, and Home Assistant has no Music Assistant speakers. Check the Music Assistant integration under Settings → Devices &amp; services." : `Set <code>entities</code>, or <code>platforms</code> (now: ${esc(platformsOf(c).join(", "))}).`}</div></div>`
      );
    }
    const secs = this._sections();
    const visible = this._visibleSections();
    const header = c.show_header ?? !visible.includes("player");
    if (header) out += this._headerHtml(cur);
    const style = c.max_height ? ` style="max-height:${Number(c.max_height)}px"` : "";
    out += visible
      .map((s) => `<div class="sec ${s === "player" ? "" : "scroll"}" data-key="sec-${s}"${s === "player" ? "" : style}>${this._sectionHtml(s, cur)}</div>`)
      .join("");
    if (c.layout !== "stack" && secs.length > 1) {
      out += `<nav class="tabs">${secs
        .map(
          (s) =>
            `<button class="tab ${s === this._tab ? "on" : ""}" data-action="tab" data-tab="${s}" data-key="tab-${s}"><ha-icon icon="${SECTION_ICON[s]}"></ha-icon><span>${SECTION_LABEL[s]}</span></button>`,
        )
        .join("")}</nav>`;
    }
    if (this._detail.length) out += this._detailHtml(cur);
    if (this._picker) {
      out += `<div class="overlay" data-key="picker"><div class="shead"><span>Choose a speaker</span>
        <button class="ib sm" data-action="picker" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button></div>
        ${this._speakerList(cur, true)}</div>`;
    }
    if (this._menu) out += this._menuHtml(cur);
    if (this._toast) out += `<div class="toast ${this._toast.err ? "err" : ""}" data-key="toast">${esc(this._toast.msg)}</div>`;
    return out;
  }

  _sectionHtml(s, cur) {
    switch (s) {
      case "player":
        return this._config.player_style === "compact" ? this._compactHtml(cur) : this._playerHtml(cur);
      case "speakers":
        return this._speakersHtml(cur);
      case "favorites":
        return this._favoritesHtml(cur);
      case "library":
        return this._libraryHtml(cur);
      case "search":
        return this._searchHtml(cur);
      case "browse":
        return this._browseHtml(cur);
      case "volumes":
        return this._volumesHtml(cur);
      default:
        return "";
    }
  }

  _icon(id) {
    return PLATFORM_ICON[this._player(id)?.platform] || "mdi:speaker";
  }

  _whoHtml(cur) {
    const extra = cur.group.members.length - 1;
    return `<button class="who" data-action="picker" title="Choose speaker"><ha-icon icon="${this._icon(cur.id)}"></ha-icon>
      <span class="ell">${esc(this._name(cur.id))}</span>${extra ? `<span class="badge">+${extra}</span>` : ""}
      <ha-icon class="chev" icon="mdi:chevron-down"></ha-icon></button>`;
  }

  _meta(st) {
    const a = st.attributes;
    const off = ["off", "unavailable", "unknown", "standby"].includes(st.state);
    const title = a.media_title || a.media_channel || (off ? STATE_LABEL[st.state] || st.state : a.source || "Nothing playing");
    const sub = [a.media_artist || a.media_album_artist, a.media_album_name].filter(Boolean).join(" · ") || (a.media_title && a.source ? a.source : "");
    return { title, sub };
  }

  _playIcon(st) {
    if (st.state === "playing") return supports(st, F.PAUSE) ? "mdi:pause" : "mdi:stop";
    return "mdi:play";
  }

  _ctlHtml(cur, big) {
    const { st, id } = cur;
    const a = st.attributes;
    let h = "";
    if (big && supports(st, F.SHUFFLE_SET))
      h += `<button class="ib ${a.shuffle ? "on" : ""}" data-action="shuffle" data-id="${id}" aria-label="Shuffle"><ha-icon icon="${a.shuffle ? "mdi:shuffle" : "mdi:shuffle-disabled"}"></ha-icon></button>`;
    if (supports(st, F.PREVIOUS_TRACK))
      h += `<button class="ib" data-action="prev" data-id="${id}" aria-label="Previous"><ha-icon icon="mdi:skip-previous"></ha-icon></button>`;
    h += `<button class="play" data-action="playpause" data-id="${id}" aria-label="Play/pause"><ha-icon icon="${this._playIcon(st)}"></ha-icon></button>`;
    if (supports(st, F.NEXT_TRACK))
      h += `<button class="ib" data-action="next" data-id="${id}" aria-label="Next"><ha-icon icon="mdi:skip-next"></ha-icon></button>`;
    if (big && supports(st, F.REPEAT_SET)) {
      const r = a.repeat || "off";
      const icon = r === "one" ? "mdi:repeat-once" : r === "all" ? "mdi:repeat" : "mdi:repeat-off";
      h += `<button class="ib ${r !== "off" ? "on" : ""}" data-action="repeat" data-id="${id}" aria-label="Repeat"><ha-icon icon="${icon}"></ha-icon></button>`;
    }
    return `<div class="ctl">${h}</div>`;
  }

  _progHtml(st, times) {
    const a = st.attributes;
    const dur = Number(a.media_duration);
    const pos = mediaPosition(a, st.state);
    if (pos == null || !(dur > 0)) return "";
    const pct = Math.min(100, (pos / dur) * 100).toFixed(2);
    const seek = supports(st, F.SEEK);
    return `<div class="prog"><div class="bar ${seek ? "seek" : ""}" ${seek ? `data-action="seek" data-id="${st.entity_id}"` : ""}><i style="width:${pct}%"></i></div>
      ${times ? `<div class="times"><span>${fmtTime(pos)}</span><span>-${fmtTime(Math.max(0, dur - pos))}</span></div>` : ""}</div>`;
  }

  /** "Up next" line for Music Assistant speakers (from music_assistant.get_queue). */
  _upNextHtml(cur) {
    if (!this._isMa(cur.id) || this._config.show_up_next === false) return "";
    const a = cur.st.attributes;
    const key = `${cur.id}|${a.media_title || ""}|${a.media_content_id || ""}|${cur.st.state}`;
    if (this._queue.key !== key) {
      this._queue = { key, next: this._queue.key.split("|")[0] === cur.id ? this._queue.next : "" };
      if (cur.st.state === "playing" || cur.st.state === "paused") {
        const id = cur.id;
        this._maCall("get_queue", {}, { entity_id: id })
          .then((r) => {
            if (this._queue.key !== key) return;
            const next = upNext(r?.[id] || Object.values(r || {})[0]);
            if (next !== this._queue.next) {
              this._queue.next = next;
              this._render();
            }
          })
          .catch(() => {});
      } else this._queue.next = "";
    }
    return this._queue.next ? `<div class="upnext"><b>Up next</b><span class="ell">${esc(this._queue.next)}</span></div>` : "";
  }

  _sliderHtml(action, id, level, label) {
    const v = Math.round((level ?? 0) * 100);
    return `<input type="range" min="0" max="100" step="1" value="${v}" style="--p:${v}%" data-action="${action}" data-id="${id}" data-hold="${action}:${id}" aria-label="${esc(label)}">
      <span class="pct">${v}</span>`;
  }

  _volRow(id, { name, master } = {}) {
    const st = this._hass.states[id];
    if (!st || !supports(st, F.VOLUME_SET)) return "";
    const a = st.attributes;
    const mute = supports(st, F.VOLUME_MUTE)
      ? `<button class="ib sm" data-action="mute" data-id="${id}" aria-label="Mute"><ha-icon icon="${a.is_volume_muted ? "mdi:volume-off" : "mdi:volume-high"}"></ha-icon></button>`
      : `<span class="ib sm"><ha-icon icon="mdi:volume-high"></ha-icon></span>`;
    return `<div class="vol ${master ? "master" : ""}" data-key="vol-${id}">${name ? `<span class="nm ell">${esc(name)}</span>` : ""}${mute}${this._sliderHtml("vol", id, a.volume_level, name || "Volume")}</div>`;
  }

  _groupLevels(cur) {
    const levels = {};
    for (const m of cur.group.members) {
      const st = this._hass.states[m];
      if (st && supports(st, F.VOLUME_SET) && st.attributes.volume_level != null) levels[m] = Number(st.attributes.volume_level);
    }
    return levels;
  }

  _mainVolHtml(cur) {
    const multi = cur.group.members.length > 1;
    if (!multi) return this._volRow(cur.id);
    const levels = this._groupLevels(cur);
    const ids = Object.keys(levels);
    if (!ids.length) return "";
    const avg = ids.reduce((s, id) => s + levels[id], 0) / ids.length;
    const allMuted = cur.group.members.every((m) => this._hass.states[m]?.attributes?.is_volume_muted);
    let h = `<div class="vol" data-key="gvol"><button class="ib sm" data-action="gmute" data-id="${cur.id}" aria-label="Mute group"><ha-icon icon="${allMuted ? "mdi:volume-off" : "mdi:volume-high"}"></ha-icon></button>
      ${this._sliderHtml("gvol", cur.id, avg, "Group volume")}
      <button class="ib sm ${this._showMembers ? "on" : ""}" data-action="members" aria-label="Speaker volumes"><ha-icon icon="${this._showMembers ? "mdi:chevron-up" : "mdi:tune-vertical"}"></ha-icon></button></div>`;
    if (this._showMembers) h += `<div class="members">${cur.group.members.map((m) => this._volRow(m, { name: this._name(m) })).join("")}</div>`;
    return h;
  }

  _sourceHtml(st) {
    const list = st.attributes.source_list;
    if (!supports(st, F.SELECT_SOURCE) || !Array.isArray(list) || !list.length || this._config.show_source !== true) return "";
    const cur = st.attributes.source;
    const opts = [cur && !list.includes(cur) ? cur : null, ...list].filter(Boolean);
    return `<select class="srcsel" data-action="source" data-id="${st.entity_id}" aria-label="Source">
      ${cur ? "" : `<option value="" selected disabled>Source…</option>`}
      ${opts.map((s) => `<option value="${esc(s)}" ${s === cur ? "selected" : ""}>${esc(s)}</option>`).join("")}</select>`;
  }

  _artHtml(st, icon) {
    const art = this._art(st);
    return `<div class="art">${art ? `<img src="${esc(art)}" alt="">` : `<ha-icon icon="${icon}"></ha-icon>`}</div>`;
  }

  _playerHtml(cur) {
    const { st, id } = cur;
    const off = ["off", "unavailable"].includes(st.state);
    const m = this._meta(st);
    const power =
      supports(st, F.TURN_OFF) && !off
        ? `<button class="ib sm" data-action="power" data-id="${id}" aria-label="Turn off"><ha-icon icon="mdi:power"></ha-icon></button>`
        : "";
    let h = `<div class="player large">
      <div class="ptop">${this._whoHtml(cur)}${power}</div>
      ${this._artHtml(st, this._icon(id))}
      <div class="meta"><div class="t ell">${esc(m.title)}</div>${m.sub ? `<div class="a ell">${esc(m.sub)}</div>` : ""}${this._upNextHtml(cur)}</div>`;
    if (st.state === "off" && supports(st, F.TURN_ON)) {
      h += `<button class="power" data-action="power" data-id="${id}"><ha-icon icon="mdi:power"></ha-icon>Turn on</button>`;
    } else if (st.state !== "unavailable") {
      h += this._progHtml(st, true) + this._ctlHtml(cur, true) + this._mainVolHtml(cur) + this._sourceHtml(st);
    }
    return h + `</div>`;
  }

  _compactHtml(cur) {
    const { st, id } = cur;
    const m = this._meta(st);
    return `<div class="player compact">
      ${this._artHtml(st, this._icon(id))}
      <div class="meta">${this._whoHtml(cur)}<div class="t ell">${esc(m.title)}</div>${m.sub ? `<div class="a ell">${esc(m.sub)}</div>` : ""}${this._upNextHtml(cur)}</div>
      ${st.state === "unavailable" ? "" : this._ctlHtml(cur, false)}
      ${this._progHtml(st, false)}${this._config.compact_volume === false ? "" : this._mainVolHtml(cur)}</div>`;
  }

  _headerHtml(cur) {
    const { st, id } = cur;
    const m = this._meta(st);
    const extra = cur.group.members.length - 1;
    const art = this._art(st);
    return `<div class="hdr" data-key="hdr"><button class="pick" data-action="picker" title="Choose speaker">
      <span class="thumb">${art ? `<img src="${esc(art)}" alt="">` : `<ha-icon icon="${this._icon(id)}"></ha-icon>`}${st.state === "playing" ? `<span class="eq"><i></i><i></i><i></i></span>` : ""}</span>
      <span class="info"><span class="n ell" style="display:block">${esc(this._name(id))}${extra ? ` <span class="badge">+${extra}</span>` : ""}</span>
      <small class="ell">${esc(st.state === "playing" || st.state === "paused" ? [m.title, m.sub].filter(Boolean).join(" — ") : STATE_LABEL[st.state] || st.state)}</small></span>
      <ha-icon icon="mdi:chevron-down" style="opacity:.6;flex:none"></ha-icon></button>
      ${st.state === "unavailable" ? "" : `<button class="ib" data-action="playpause" data-id="${id}" aria-label="Play/pause"><ha-icon icon="${this._playIcon(st)}"></ha-icon></button>`}</div>`;
  }

  /* ---------------- speakers ---------------- */

  _speakersHtml(cur) {
    const anyPlaying = this._groups.some((g) => this._hass.states[g.leader]?.state === "playing");
    return `<div class="shead"><span>Speakers</span>${anyPlaying ? `<button class="act" data-action="pauseall">Pause all</button>` : ""}</div>${this._speakerList(cur, false)}`;
  }

  _canGroup(id) {
    return supports(this._hass.states[id], F.GROUPING);
  }

  _speakerList(cur, picker) {
    const states = this._hass.states;
    const curActive = ["playing", "paused"].includes(cur.st.state);
    const canTransfer = curActive && this._isMa(cur.id);
    const rows = this._groups.map((g) => {
      const st = states[g.leader];
      const a = st.attributes;
      const sel = g.leader === cur.id;
      const names = g.members.map((m) => this._name(m));
      const active = st.state === "playing" || st.state === "paused";
      const line = active ? [a.media_title, a.media_artist].filter(Boolean).join(" · ") || STATE_LABEL[st.state] : STATE_LABEL[st.state] || st.state;
      const art = this._art(st);
      let h = `<div class="spk ${sel ? "sel" : ""}" data-action="select" data-id="${g.leader}" data-key="spk-${g.leader}" role="button" tabindex="0">
        <span class="thumb">${art && active ? `<img src="${esc(art)}" alt="">` : `<ha-icon icon="${this._icon(g.leader)}"></ha-icon>`}${st.state === "playing" ? `<span class="eq"><i></i><i></i><i></i></span>` : ""}</span>
        <span class="info"><div class="n ell">${esc(names[0])}${names.length > 1 ? ` <span class="plus">+ ${esc(names.slice(1).join(", "))}</span>` : ""}</div><div class="s ell">${esc(line)}</div></span>`;
      if (!sel && canTransfer && this._isMa(g.leader) && st.state !== "unavailable")
        h += `<button class="ib sm" data-action="transfer" data-id="${g.leader}" title="Move the music from ${esc(this._name(cur.id))} here" aria-label="Move music here"><ha-icon icon="mdi:swap-horizontal"></ha-icon></button>`;
      if (!picker && this._canGroup(g.leader) && this._candidates(g.leader).length)
        h += `<button class="ib sm ${this._groupEdit === g.leader ? "on" : ""}" data-action="groupedit" data-id="${g.leader}" aria-label="Group speakers"><ha-icon icon="mdi:link-variant"></ha-icon></button>`;
      if (active || supports(st, F.PLAY))
        h += `<button class="ib sm" data-action="playpause" data-id="${g.leader}" aria-label="Play/pause"><ha-icon icon="${this._playIcon(st)}"></ha-icon></button>`;
      h += `</div>`;
      if (!picker && this._groupEdit === g.leader) h += this._chipsHtml(g);
      return h;
    });
    return `<div class="list">${rows.join("")}</div>`;
  }

  /** Speakers that can join `leader`: same integration and grouping support. */
  _candidates(leader) {
    const plat = this._player(leader)?.platform;
    return this._players.filter((p) => p.id !== leader && p.platform === plat && this._canGroup(p.id));
  }

  _chipsHtml(g) {
    const cands = this._candidates(g.leader);
    const chips = [`<span class="chip on fixed"><ha-icon icon="mdi:crown-outline"></ha-icon>${esc(this._name(g.leader))}</span>`];
    for (const p of cands) {
      const on = g.members.includes(p.id);
      chips.push(
        `<button class="chip ${on ? "on" : ""}" data-action="member" data-leader="${g.leader}" data-id="${p.id}"><ha-icon icon="${on ? "mdi:check" : "mdi:plus"}"></ha-icon>${esc(p.name)}</button>`,
      );
    }
    if (cands.length > 1) {
      chips.push(`<button class="chip txt" data-action="joinall" data-leader="${g.leader}">All</button>`);
      if (g.members.length > 1) chips.push(`<button class="chip txt" data-action="ungroup" data-leader="${g.leader}">Ungroup</button>`);
    }
    return `<div class="chips" data-key="chips-${g.leader}">${chips.join("")}</div>`;
  }

  /* ---------------- volumes ---------------- */

  _volumesHtml(cur) {
    if (this._config.volumes_scope === "all") {
      return `<div class="shead"><span>Volumes</span></div><div class="vols">${this._players.map((p) => this._volRow(p.id, { name: p.name })).join("")}</div>`;
    }
    const multi = cur.group.members.length > 1;
    let h = "";
    if (multi) {
      const levels = this._groupLevels(cur);
      const ids = Object.keys(levels);
      if (ids.length) {
        const avg = ids.reduce((s, id) => s + levels[id], 0) / ids.length;
        h += `<div class="vol master" data-key="gvol-m"><span class="nm ell">All</span><span class="ib sm"><ha-icon icon="mdi:speaker-multiple"></ha-icon></span>${this._sliderHtml("gvol", cur.id, avg, "Group volume")}</div>`;
      }
    }
    h += cur.group.members.map((m) => this._volRow(m, { name: this._name(m) })).join("");
    return `<div class="shead"><span>Volumes</span></div><div class="vols">${h || `<div class="empty">This speaker has no volume control in Home Assistant.</div>`}</div>`;
  }

  /* ---------------- shared item rendering ---------------- */

  /** A cover tile. action "fav" plays on tap; "item" opens albums/playlists and plays everything else. */
  _tileHtml(f, action) {
    const i = this._reg(f);
    const img = this._thumb(f.image);
    const play =
      action === "item" && f.canPlay && f.canExpand
        ? `<span class="pl touch" data-action="play" data-i="${i}" role="button" aria-label="Play"><ha-icon icon="mdi:play"></ha-icon></span>`
        : `<span class="pl"><ha-icon icon="mdi:play"></ha-icon></span>`;
    return `<div class="tile ${f.round ? "round" : ""}" role="button" tabindex="0" data-action="${action}" data-i="${i}" data-key="t-${esc(f.payload?.media_id || f.payload?.media_content_id || f.name)}" title="${esc(f.name)}">
      <span class="cover">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<ha-icon icon="${f.icon || "mdi:music"}"></ha-icon>`}${f.canPlay ? play : ""}</span>
      <span class="tn">${esc(f.name)}</span>${f.sub && this._config.tile_subtitles !== false ? `<span class="ts ell">${esc(f.sub)}</span>` : ""}</div>`;
  }

  /** A list row: tap opens or plays; ⋮ opens the queue menu for Music Assistant items. */
  _rowHtml(f) {
    const i = this._reg(f);
    const img = this._thumb(f.image);
    const more = f.payload?.kind === "ma" ? `<button class="ib sm" data-action="more" data-i="${i}" aria-label="More"><ha-icon icon="mdi:dots-vertical"></ha-icon></button>` : "";
    const tail = f.canExpand ? `<ha-icon icon="mdi:chevron-right"></ha-icon>` : "";
    return `<div class="bitem" role="button" tabindex="0" data-action="item" data-i="${i}" data-key="r-${esc(f.payload?.media_id || f.payload?.media_content_id || f.name)}">
      <span class="thumb ${f.round ? "round" : ""}">${img ? `<img src="${esc(img)}" alt="" loading="lazy">` : `<ha-icon icon="${f.icon || "mdi:music"}"></ha-icon>`}</span>
      <span class="info"><div class="n ell">${esc(f.name)}</div>${f.sub ? `<div class="s ell">${esc(f.sub)}</div>` : ""}</span>${more}${tail}</div>`;
  }

  _itemsHtml(items, { rows, style, cols } = {}) {
    if (rows) return `<div class="blist">${items.map((f) => this._rowHtml(f)).join("")}</div>`;
    const gridStyle =
      style === "row"
        ? ""
        : ` style="grid-template-columns:${Number(cols) > 0 ? `repeat(${Number(cols)},minmax(0,1fr))` : "repeat(auto-fill,minmax(var(--sc-tile,96px),1fr))"}"`;
    return `<div class="grid ${style === "row" ? "row" : ""}"${gridStyle}>${items.map((f) => this._tileHtml(f, "item")).join("")}</div>`;
  }

  _maNoteHtml(cur) {
    if (this._isMa(cur.id)) return "";
    return `<div class="note"><ha-icon icon="mdi:information-outline"></ha-icon><span>${esc(this._name(cur.id))} isn't a Music Assistant speaker. Choose one to play from your library.</span></div>`;
  }

  _spinner() {
    return `<div class="empty"><div class="spin"></div></div>`;
  }

  /* ---------------- favorites ---------------- */

  _favSource(cur) {
    const c = this._config;
    if (c.favorites_browse === false) return null;
    if (this._isMa(cur.id) && c.favorites_source == null) return "ma";
    const src = c.favorites_source || cur.id;
    const st = this._hass.states[src];
    if (!st || !supports(st, F.BROWSE_MEDIA)) return null;
    const plat = this._hass.entities?.[src]?.platform;
    // Favorites from one integration only play on speakers of the same integration.
    if (src !== cur.id && plat && plat !== cur.player?.platform) return null;
    return src;
  }

  _favoritesHtml(cur) {
    const c = this._config;
    const plat = cur.player?.platform;
    const blocks = [];
    const custom = (c.favorites || [])
      .map((f) => ({ name: f.name || "Favorite", image: f.image || "", icon: f.icon, canPlay: true, payload: favoritePayload(f, plat) }))
      .filter((f) => f.payload);
    if (custom.length) blocks.push({ title: c.favorites_custom_title || "", items: custom });
    const src = this._favSource(cur);
    let status = "ok";
    if (src) {
      const entry = this._fav.get(src);
      if (!entry) {
        status = "loading";
        queueMicrotask(() => (src === "ma" ? this._loadMaFavorites() : this._loadFavorites(src)));
      } else {
        status = entry.status;
        for (const b of entry.blocks) blocks.push(b);
      }
    }
    const count = blocks.reduce((s, b) => s + b.items.length, 0);
    const style = c.favorites_style === "row" ? "row" : "grid";
    const cols = Number(c.favorites_columns) > 0 ? `grid-template-columns:repeat(${Number(c.favorites_columns)},minmax(0,1fr))` : "grid-template-columns:repeat(auto-fill,minmax(var(--sc-tile,96px),1fr))";
    const gridStyle = style === "row" ? "" : ` style="${cols}"`;
    let h =
      c.favorites_title === false
        ? ""
        : `<div class="shead"><span>${esc(c.favorites_title || "Favorites")}</span>${src ? `<button class="act" data-action="favrefresh" data-id="${src}">Refresh</button>` : ""}</div>`;
    for (const b of blocks) {
      if (!b.items.length) continue;
      if (b.title && blocks.length > 1) h += `<div class="fh">${esc(b.title)}</div>`;
      h += `<div class="grid ${style}"${gridStyle}>${b.items.map((f) => this._tileHtml(f, "fav")).join("")}</div>`;
    }
    if (status === "loading" && !count) h += this._spinner();
    else if (status === "error") h += `<div class="empty">Couldn't load favorites${src === "ma" ? " from Music Assistant" : ` from ${esc(this._name(src))}`}.</div>`;
    else if (!count) {
      const hint =
        src === "ma"
          ? "Mark playlists, albums, songs or stations as favorites (♥) in Music Assistant and they show up here."
          : ECHO.has(plat)
            ? `Echo devices can't list favorites; add them under <code>favorites:</code> with an <code>${esc(plat)}:</code> payload.`
            : "Add favorites in the speaker's app, or under <code>favorites:</code> in the card.";
      h += `<div class="empty"><ha-icon icon="mdi:star-off-outline"></ha-icon><div>No favorites yet.</div><div>${hint}</div></div>`;
    }
    return h;
  }

  async _loadMaFavorites() {
    if (this._fav.has("ma")) return;
    this._fav.set("ma", { status: "loading", blocks: [] });
    try {
      const entry = await this._maEntry();
      const types = this._config.favorites_types?.length ? this._config.favorites_types : ["playlist", "album", "radio", "track", "artist", "podcast", "audiobook"];
      const res = await Promise.all(
        types.map((t) =>
          this._maCall("get_library", { config_entry_id: entry, media_type: t, favorite: true, limit: 100, order_by: "name" }).catch(() => null),
        ),
      );
      const blocks = types.map((t, k) => ({ title: MA_TYPES[t] || t, items: (res[k]?.items || []).map(fromMa) })).filter((b) => b.items.length);
      this._fav.set("ma", { status: "ok", blocks });
    } catch (e) {
      this._fav.set("ma", { status: "error", blocks: [], error: e?.message });
    }
    this._render();
  }

  async _browseWs(entity, id, type) {
    const msg = { type: "media_player/browse_media", entity_id: entity };
    if (id != null && type != null) {
      msg.media_content_id = id;
      msg.media_content_type = type;
    }
    return this._hass.callWS(msg);
  }

  /** Card item from a media_player/browse_media child. */
  _fromBrowse(x, ma) {
    const item = {
      name: x.title,
      image: x.thumbnail || "",
      icon: CLASS_ICON[x.media_class] || (x.can_expand ? "mdi:folder-music" : "mdi:music"),
      canPlay: !!x.can_play,
      canExpand: !!x.can_expand,
      round: x.media_class === "artist",
      browse: { media_content_id: x.media_content_id, media_content_type: x.media_content_type },
      payload: { media_content_id: x.media_content_id, media_content_type: x.media_content_type },
    };
    if (ma) {
      item.payload = { kind: "ma", media_id: x.media_content_id };
      if (MA_TYPES[x.media_content_type]) item.payload.media_type = x.media_content_type;
    }
    return item;
  }

  async _loadFavorites(src) {
    if (this._fav.has(src)) return;
    this._fav.set(src, { status: "loading", blocks: [] });
    try {
      const root = await this._browseWs(src);
      const node = (root.children || []).find((ch) => ch.media_content_type === "favorites" || /favou?rite/i.test(ch.title || ""));
      const blocks = [];
      if (node) {
        const fav = await this._browseWs(src, node.media_content_id, node.media_content_type);
        const loose = [];
        const folders = [];
        for (const ch of fav.children || []) {
          if (ch.can_play) loose.push(ch);
          else if (ch.can_expand) folders.push(ch);
        }
        const subs = await Promise.all(
          folders.map((f) => this._browseWs(src, f.media_content_id, f.media_content_type).catch(() => ({ children: [] }))),
        );
        if (loose.length) blocks.push({ title: "", items: loose.map((x) => this._fromBrowse(x)) });
        subs.forEach((s, k) => {
          const items = (s.children || []).filter((x) => x.can_play).map((x) => this._fromBrowse(x));
          if (items.length) blocks.push({ title: folders[k].title, items });
        });
      }
      this._fav.set(src, { status: node ? "ok" : "none", blocks });
    } catch (e) {
      this._fav.set(src, { status: "error", blocks: [], error: e?.message });
    }
    this._render();
  }

  /* ---------------- library (Music Assistant) ---------------- */

  _libTypes() {
    const t = this._config.library_types;
    return Array.isArray(t) && t.length ? t.filter((x) => MA_TYPES[x]) : ["playlist", "album", "artist", "track", "radio"];
  }

  _libraryHtml(cur) {
    if (!this._hasMa()) return `<div class="empty"><ha-icon icon="mdi:bookshelf"></ha-icon><div>The library needs Music Assistant.</div></div>`;
    const lib = this._lib;
    const types = this._libTypes();
    if (!types.includes(lib.type)) lib.type = types[0];
    const key = `${lib.type}|${lib.order}|${lib.favorite}|${lib.q}`;
    if (lib.key !== key) {
      lib.key = key;
      lib.items = [];
      lib.done = false;
      lib.error = null;
      queueMicrotask(() => this._loadLibrary());
    }
    let h = `<div class="tabsrow">${types
      .map((t) => `<button class="chip ${t === lib.type ? "on" : ""}" data-action="libtype" data-type="${t}">${MA_TYPES[t]}</button>`)
      .join("")}</div>
      <div class="tools"><label class="field"><ha-icon icon="mdi:filter-variant"></ha-icon>
        <input type="search" data-action="libq" placeholder="Filter ${esc(MA_TYPES[lib.type].toLowerCase())}…" value="${esc(lib.q)}" autocomplete="off"></label>
        <button class="ib ${lib.favorite ? "on" : ""}" data-action="libfav" title="Favorites only" aria-label="Favorites only"><ha-icon icon="${lib.favorite ? "mdi:heart" : "mdi:heart-outline"}"></ha-icon></button>
        <select class="sel" data-action="liborder" aria-label="Sort">${MA_ORDER.map(([v, l]) => `<option value="${v}" ${v === lib.order ? "selected" : ""}>${l}</option>`).join("")}</select></div>`;
    h += this._maNoteHtml(cur);
    if (lib.error) return h + `<div class="empty">${esc(lib.error)}</div>`;
    if (!lib.items.length) return h + (lib.loading || !lib.done ? this._spinner() : `<div class="empty">Nothing here${lib.q ? ` for “${esc(lib.q)}”` : ""}.</div>`);
    h += this._itemsHtml(lib.items, { rows: lib.type === "track" });
    if (!lib.done) h += `<div class="more">${lib.loading ? `<div class="spin"></div>` : `<button class="act" data-action="libmore">Show more</button>`}</div>`;
    return h;
  }

  async _loadLibrary() {
    const lib = this._lib;
    if (lib.loading || lib.done) return;
    const key = lib.key;
    lib.loading = true;
    this._render();
    try {
      const entry = await this._maEntry();
      const data = { config_entry_id: entry, media_type: lib.type, limit: PAGE, offset: lib.items.length, order_by: lib.order };
      if (lib.favorite) data.favorite = true;
      if (lib.q) data.search = lib.q;
      const r = await this._maCall("get_library", data);
      if (lib.key !== key) return;
      const items = (r?.items || []).map(fromMa);
      lib.items = lib.items.concat(items);
      lib.done = items.length < PAGE;
    } catch (e) {
      if (lib.key === key) lib.error = e?.message || "Couldn't load the library.";
    } finally {
      if (lib.key === key) lib.loading = false;
      this._render();
    }
  }

  /* ---------------- search (Music Assistant) ---------------- */

  _searchHtml(cur) {
    if (!this._hasMa()) return `<div class="empty"><ha-icon icon="mdi:magnify"></ha-icon><div>Search needs Music Assistant.</div></div>`;
    const s = this._search;
    const types = ["all", "track", "artist", "album", "playlist", "radio"];
    let h = `<div class="tools" style="padding-top:12px"><label class="field"><ha-icon icon="mdi:magnify"></ha-icon>
      <input type="search" data-action="search" placeholder="Songs, artists, albums, playlists, radio…" value="${esc(s.q)}" autocomplete="off" enterkeyhint="search">
      ${s.q ? `<button class="ib sm" data-action="searchclear" aria-label="Clear"><ha-icon icon="mdi:close"></ha-icon></button>` : ""}</label></div>
      <div class="tabsrow" style="padding-top:8px">${types
        .map((t) => `<button class="chip ${t === s.type ? "on" : ""}" data-action="searchtype" data-type="${t}">${t === "all" ? "All" : MA_TYPES[t]}</button>`)
        .join("")}</div>`;
    h += this._maNoteHtml(cur);
    if (s.q.trim().length < 2) {
      return h + `<div class="empty"><ha-icon icon="mdi:music-note-outline"></ha-icon><div>Search all your music services at once.</div></div>`;
    }
    if (s.error) return h + `<div class="empty">${esc(s.error)}</div>`;
    if (!s.res) return h + this._spinner();
    const groups = [
      ["track", s.res.tracks],
      ["artist", s.res.artists],
      ["album", s.res.albums],
      ["playlist", s.res.playlists],
      ["radio", s.res.radio],
    ].filter(([t, list]) => (s.type === "all" || s.type === t) && Array.isArray(list) && list.length);
    if (!groups.length) return h + (s.loading ? this._spinner() : `<div class="empty">No results for “${esc(s.q)}”.</div>`);
    for (const [t, list] of groups) {
      const items = list.map(fromMa);
      if (s.type === "all") {
        h += `<div class="fh"><span>${MA_TYPES[t]}</span>${list.length > 6 ? `<button class="act" data-action="searchtype" data-type="${t}">See all</button>` : ""}</div>`;
        h += t === "track" ? this._itemsHtml(items.slice(0, 5), { rows: true }) : this._itemsHtml(items.slice(0, 12), { style: "row" });
      } else {
        h += this._itemsHtml(items, { rows: t === "track" });
      }
    }
    return h;
  }

  async _runSearch() {
    const s = this._search;
    const q = s.q.trim();
    if (q.length < 2) return;
    const seq = ++s.seq;
    s.loading = true;
    s.error = null;
    this._render();
    try {
      const entry = await this._maEntry();
      const r = await this._maCall("search", { config_entry_id: entry, name: q, limit: Number(this._config.search_limit) || 20 });
      if (seq !== s.seq) return;
      s.res = r || {};
    } catch (e) {
      if (seq === s.seq) s.error = e?.message || "Search failed.";
    } finally {
      if (seq === s.seq) s.loading = false;
      this._render();
    }
  }

  /* ---------------- detail (album / playlist / artist) ---------------- */

  _openDetail(item, cur) {
    const entity = item.payload?.kind === "ma" ? this._anyMa(cur) : cur.id;
    const d = { item, entity, node: null, error: null };
    this._detail.push(d);
    this._render();
    this._browseWs(entity, item.browse.media_content_id, item.browse.media_content_type)
      .then((node) => (d.node = node))
      .catch((e) => (d.error = e?.message || "Couldn't open this."))
      .finally(() => this._render());
  }

  _detailHtml(cur) {
    const d = this._detail[this._detail.length - 1];
    const it = d.item;
    const i = this._reg(it);
    const img = this._thumb(it.image || d.node?.thumbnail);
    const isMa = it.payload?.kind === "ma";
    let h = `<div class="overlay" data-key="detail-${this._detail.length}">
      <div class="crumb"><button class="ib sm" data-action="dback" aria-label="Back"><ha-icon icon="mdi:arrow-left"></ha-icon></button><span class="ct"></span>
        ${this._detail.length > 1 ? `<button class="ib sm" data-action="dclose" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>` : ""}</div>
      <div class="dhead"><div class="dcover ${it.round ? "round" : ""}">${img ? `<img src="${esc(img)}" alt="">` : `<ha-icon icon="${it.icon || "mdi:music"}"></ha-icon>`}</div>
        <div style="min-width:0"><div class="dt">${esc(it.name)}</div>${it.sub ? `<div class="ds ell">${esc(it.sub)}</div>` : ""}
        ${d.node?.children ? `<div class="ds">${d.node.children.length} ${d.node.children.length === 1 ? "item" : "items"}</div>` : ""}</div></div>`;
    if (it.canPlay) {
      h += `<div class="dbtns"><button class="pill main" data-action="play" data-i="${i}"><ha-icon icon="mdi:play"></ha-icon>Play</button>`;
      if (isMa) {
        h += `<button class="pill" data-action="shuffleplay" data-i="${i}"><ha-icon icon="mdi:shuffle"></ha-icon>Shuffle</button>`;
        h += `<button class="pill" data-action="more" data-i="${i}"><ha-icon icon="mdi:dots-horizontal"></ha-icon>More</button>`;
      }
      h += `</div>`;
      if (isMa) h += this._maNoteHtml(cur);
    }
    if (d.error) h += `<div class="empty">${esc(d.error)}</div>`;
    else if (!d.node) h += this._spinner();
    else {
      const kids = (d.node.children || []).map((x) => this._fromBrowse(x, isMa));
      if (!kids.length) h += `<div class="empty">Nothing in here.</div>`;
      else {
        const tiles = kids.every((k) => k.canExpand) && kids.filter((k) => k.image).length >= kids.length / 2;
        h += this._itemsHtml(kids, { rows: !tiles });
      }
    }
    return h + `</div>`;
  }

  /* ---------------- queue menu ---------------- */

  _menuHtml() {
    const it = this._menu.item;
    if (!it) return "";
    const i = this._reg(it);
    const img = this._thumb(it.image);
    const opts = [
      ["play", "mdi:play", "Play now"],
      ["playnext", "mdi:playlist-play", "Play next"],
      ["enqueue", "mdi:playlist-plus", "Add to queue"],
      ["replace", "mdi:playlist-remove", "Replace queue"],
      ["radio", "mdi:radio-tower", "Start radio"],
    ];
    if (it.canExpand) opts.push(["open", "mdi:chevron-right", "Open"]);
    return `<div class="scrim" data-action="menuclose" data-key="menu"><div class="sheet" data-action="noop">
      <div class="sh"><span class="thumb ${it.round ? "round" : ""}">${img ? `<img src="${esc(img)}" alt="">` : `<ha-icon icon="${it.icon || "mdi:music"}"></ha-icon>`}</span>
        <span class="info"><div class="n ell">${esc(it.name)}</div>${it.sub ? `<div class="s ell">${esc(it.sub)}</div>` : ""}</span></div>
      ${opts.map(([a, icon, label]) => `<button class="opt" data-action="m-${a}" data-i="${i}"><ha-icon icon="${icon}"></ha-icon>${label}</button>`).join("")}
    </div></div>`;
  }

  /* ---------------- browse ---------------- */

  _browseHtml(cur) {
    const st = cur.st;
    if (!supports(st, F.BROWSE_MEDIA)) {
      return `<div class="empty"><ha-icon icon="mdi:folder-off-outline"></ha-icon><div>${esc(this._name(cur.id))} can't be browsed from Home Assistant.</div>
        ${ECHO.has(cur.player?.platform) ? `<div>Use favorites with an <code>${esc(cur.player.platform)}:</code> payload for Echo devices.</div>` : ""}</div>`;
    }
    if (!this._br || this._br.entity !== cur.id) {
      this._br = { entity: cur.id, path: [], node: null, loading: false, error: null };
      queueMicrotask(() => this._browseTo(cur.id, null));
    }
    const br = this._br;
    const title = br.node?.title || "Library";
    let h = `<div class="crumb">${br.path.length > 1 ? `<button class="ib sm" data-action="bback" aria-label="Back"><ha-icon icon="mdi:arrow-left"></ha-icon></button>` : ""}
      <span class="ct ell">${esc(title)}</span>
      ${br.path.length > 1 ? `<button class="ib sm" data-action="bhome" aria-label="Library"><ha-icon icon="mdi:home-outline"></ha-icon></button>` : ""}</div>`;
    if (br.loading && !br.node) return h + this._spinner();
    if (br.error) return h + `<div class="empty">${esc(br.error)}</div>`;
    const isMa = this._isMa(cur.id);
    const items = (br.node?.children || []).map((x) => ({ ...this._fromBrowse(x, isMa), viaBrowse: true }));
    if (!items.length) return h + `<div class="empty">Nothing here.</div>`;
    const tiles = items.filter((x) => x.image).length >= items.length / 2 && br.node?.children_media_class !== "track";
    return h + this._itemsHtml(items, { rows: !tiles });
  }

  async _browseTo(entity, item, { back } = {}) {
    const br = this._br;
    if (!br || br.entity !== entity) return;
    br.loading = true;
    br.error = null;
    this._render();
    try {
      const node = item ? await this._browseWs(entity, item.media_content_id, item.media_content_type) : await this._browseWs(entity);
      if (this._br !== br) return;
      br.node = node;
      if (back) br.path.pop();
      else if (item) br.path.push(item);
      else br.path = [null];
    } catch (e) {
      if (this._br === br) br.error = e?.message || "Couldn't browse this speaker.";
    }
    br.loading = false;
    this._render();
  }

  /* ---------------- events ---------------- */

  _bind() {
    const r = this.shadowRoot;
    r.addEventListener("click", (e) => this._onClick(e));
    r.addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[role=button]")) {
        e.preventDefault();
        this._onClick(e);
      }
      if (e.key === "Escape" && (this._menu || this._detail.length || this._picker)) {
        if (this._menu) this._menu = null;
        else if (this._detail.length) this._detail.pop();
        else this._picker = false;
        this._render();
      }
    });
    r.addEventListener("input", (e) => this._onInput(e));
    r.addEventListener("change", (e) => this._onChange(e));
    r.addEventListener("pointerdown", (e) => {
      const t = e.target.closest?.("input[type=range]");
      if (t) this._dragging = t;
    });
  }

  async _call(service, data, domain = "media_player") {
    try {
      await this._hass.callService(domain, service, data);
      return true;
    } catch (e) {
      this._showToast(e?.message || String(e), true);
      return false;
    }
  }

  _showToast(msg, err = false) {
    this._toast = { msg, err };
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(
      () => {
        this._toast = null;
        this._render();
      },
      err ? 5000 : 2500,
    );
    this._render();
  }

  _debounce(key, ms, fn) {
    clearTimeout(this._timers.get(key));
    this._timers.set(
      key,
      setTimeout(() => {
        this._timers.delete(key);
        fn();
      }, ms),
    );
  }

  _onClick(e) {
    const el = e.target.closest?.("[data-action]");
    if (!el || el.tagName === "INPUT" || el.tagName === "SELECT") return;
    const d = el.dataset;
    const id = d.id;
    const st = id && this._hass.states[id];
    const cur = this._cur;
    const item = d.i != null ? this._items[Number(d.i)] : null;
    switch (d.action) {
      case "noop":
        break;
      case "tab":
        this._tab = d.tab;
        this._picker = false;
        this._detail = [];
        this._render();
        break;
      case "picker":
        this._picker = !this._picker;
        this._render();
        break;
      case "select":
        this._picker = false;
        this._select(id);
        break;
      case "playpause":
        if (!st) break;
        if (st.state === "playing") this._call(supports(st, F.PAUSE) ? "media_pause" : "media_stop", { entity_id: id });
        else this._call("media_play", { entity_id: id });
        break;
      case "prev":
        this._call("media_previous_track", { entity_id: id });
        break;
      case "next":
        this._call("media_next_track", { entity_id: id });
        break;
      case "shuffle":
        this._call("shuffle_set", { entity_id: id, shuffle: !st?.attributes?.shuffle });
        break;
      case "repeat": {
        const order = ["off", "all", "one"];
        const next = order[(order.indexOf(st?.attributes?.repeat || "off") + 1) % order.length];
        this._call("repeat_set", { entity_id: id, repeat: next });
        break;
      }
      case "power":
        this._call(st?.state === "off" ? "turn_on" : "turn_off", { entity_id: id });
        break;
      case "mute":
        this._call("volume_mute", { entity_id: id, is_volume_muted: !st?.attributes?.is_volume_muted });
        break;
      case "gmute": {
        const ids = cur.group.members.filter((m) => supports(this._hass.states[m], F.VOLUME_MUTE));
        const allMuted = ids.every((m) => this._hass.states[m]?.attributes?.is_volume_muted);
        if (ids.length) this._call("volume_mute", { entity_id: ids, is_volume_muted: !allMuted });
        break;
      }
      case "members":
        this._showMembers = !this._showMembers;
        this._render();
        break;
      case "seek": {
        const dur = Number(st?.attributes?.media_duration);
        if (!(dur > 0)) break;
        const rect = el.getBoundingClientRect();
        const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
        this._call("media_seek", { entity_id: id, seek_position: Math.round(ratio * dur) });
        break;
      }
      case "pauseall": {
        const ids = this._groups.map((g) => g.leader).filter((l) => this._hass.states[l]?.state === "playing");
        if (ids.length) this._call("media_pause", { entity_id: ids });
        break;
      }
      case "transfer":
        this._transfer(cur.id, id);
        break;
      case "groupedit":
        this._groupEdit = this._groupEdit === id ? null : id;
        this._render();
        break;
      case "member": {
        const g = this._groups.find((x) => x.leader === d.leader);
        if (!g) break;
        if (g.members.includes(id)) this._call("unjoin", { entity_id: id });
        else this._call("join", { entity_id: d.leader, group_members: [id] });
        break;
      }
      case "joinall": {
        const ids = this._candidates(d.leader).map((p) => p.id);
        if (ids.length) this._call("join", { entity_id: d.leader, group_members: ids });
        break;
      }
      case "ungroup": {
        const g = this._groups.find((x) => x.leader === d.leader);
        const ids = g ? g.members.filter((m) => m !== d.leader) : [];
        if (ids.length) this._call("unjoin", { entity_id: ids });
        break;
      }
      case "fav":
        if (item) this._playItem(item);
        break;
      case "favrefresh":
        this._fav.delete(id);
        this._render();
        break;
      case "item":
        if (!item) break;
        if (item.canExpand) {
          if (item.viaBrowse && !(item.payload?.kind === "ma" && MA_EXPANDABLE.has(item.payload.media_type))) this._browseTo(cur.id, item.browse);
          else this._openDetail(item, cur);
        } else if (item.canPlay) this._playItem(item);
        break;
      case "play":
        e.stopPropagation();
        if (item) this._playItem(item);
        break;
      case "shuffleplay":
        if (item) this._playItem(item, { shuffle: true });
        break;
      case "more":
        e.stopPropagation();
        if (item) {
          this._menu = { item };
          this._render();
        }
        break;
      case "menuclose":
        this._menu = null;
        this._render();
        break;
      case "m-play":
      case "m-playnext":
      case "m-enqueue":
      case "m-replace":
      case "m-radio":
      case "m-open": {
        const it = this._menu?.item || item;
        this._menu = null;
        this._render();
        if (!it) break;
        const opt = {
          "m-play": { enqueue: "play" },
          "m-playnext": { enqueue: "next" },
          "m-enqueue": { enqueue: "add" },
          "m-replace": { enqueue: "replace" },
          "m-radio": { radio: true },
        }[d.action];
        if (d.action === "m-open") this._openDetail(it, cur);
        else this._playItem(it, opt);
        break;
      }
      case "dback":
        this._detail.pop();
        this._render();
        break;
      case "dclose":
        this._detail = [];
        this._render();
        break;
      case "libtype":
        this._lib.type = d.type;
        this._render();
        break;
      case "libfav":
        this._lib.favorite = !this._lib.favorite;
        this._render();
        break;
      case "libmore":
        this._loadLibrary();
        break;
      case "searchtype":
        this._search.type = d.type;
        this._render();
        break;
      case "searchclear":
        e.preventDefault();
        Object.assign(this._search, { q: "", res: null, error: null, loading: false });
        this._search.seq++;
        this._render();
        break;
      case "bback": {
        const path = this._br?.path || [];
        const parent = path[path.length - 2];
        if (path.length <= 2) this._browseTo(cur.id, null);
        else this._browseTo(cur.id, parent, { back: true });
        break;
      }
      case "bhome":
        this._browseTo(cur.id, null);
        break;
      default:
        break;
    }
  }

  async _transfer(from, to) {
    try {
      await this._hass.callService(MA, "transfer_queue", { source_player: from, auto_play: true }, { entity_id: to });
      this._select(to);
      this._showToast(`Moved to ${this._name(to)}`);
    } catch (e) {
      this._showToast(e?.message || String(e), true);
    }
  }

  async _playItem(item, opts = {}) {
    const cur = this._cur;
    const p = item?.payload;
    if (!p || !cur) return;
    try {
      if (p.kind === "ma") {
        if (!this._isMa(cur.id)) {
          this._showToast(`${this._name(cur.id)} isn't a Music Assistant speaker. Choose another one.`, true);
          return;
        }
        if (opts.shuffle && supports(cur.st, F.SHUFFLE_SET) && !cur.st.attributes.shuffle) {
          await this._hass.callService("media_player", "shuffle_set", { entity_id: cur.id, shuffle: true });
        }
        const data = { media_id: p.media_id };
        if (p.media_type) data.media_type = p.media_type;
        const enqueue = opts.enqueue || p.enqueue;
        if (enqueue) data.enqueue = enqueue;
        if (opts.radio || p.radio_mode) data.radio_mode = true;
        await this._hass.callService(MA, "play_media", data, { entity_id: cur.id });
      } else {
        const data = { entity_id: cur.id, media_content_id: p.media_content_id, media_content_type: p.media_content_type };
        if (opts.enqueue || p.enqueue) data.enqueue = opts.enqueue || p.enqueue;
        await this._hass.callService("media_player", "play_media", data);
      }
      const verb = { next: "Playing next", add: "Added to the queue" }[opts.enqueue] || (opts.radio ? "Radio from" : "Playing");
      this._showToast(`${verb}: ${item.name} · ${this._name(cur.id)}`);
    } catch (e) {
      this._showToast(e?.message || String(e), true);
    }
  }

  _onInput(e) {
    const el = e.target;
    if (el.type === "range") {
      el.style.setProperty("--p", `${el.value}%`);
      const pct = el.nextElementSibling;
      if (pct?.classList.contains("pct")) pct.textContent = el.value;
      const key = el.dataset.hold;
      if (this._timers.has(key)) return;
      this._timers.set(
        key,
        setTimeout(() => {
          this._timers.delete(key);
          this._sendVolume(el);
        }, 250),
      );
      return;
    }
    if (el.dataset.action === "search") {
      this._search.q = el.value;
      if (el.value.trim().length < 2) {
        this._search.res = null;
        this._search.seq++;
        this._render();
      }
      this._debounce("search", 400, () => this._runSearch());
    } else if (el.dataset.action === "libq") {
      this._debounce("libq", 400, () => {
        this._lib.q = el.value.trim();
        this._render();
      });
    }
  }

  _onChange(e) {
    const el = e.target;
    if (el.type === "range") {
      clearTimeout(this._timers.get(el.dataset.hold));
      this._timers.delete(el.dataset.hold);
      this._hold = { key: el.dataset.hold, until: performance.now() + 2500 };
      this._sendVolume(el);
    } else if (el.dataset.action === "source" && el.value) {
      this._call("select_source", { entity_id: el.dataset.id, source: el.value });
    } else if (el.dataset.action === "liborder") {
      this._lib.order = el.value;
      this._render();
    }
  }

  _sendVolume(el) {
    const v = Number(el.value) / 100;
    const id = el.dataset.id;
    if (el.dataset.action === "vol") {
      this._call("volume_set", { entity_id: id, volume_level: v });
    } else if (el.dataset.action === "gvol") {
      const g = this._groups.find((x) => x.leader === id);
      if (!g) return;
      const plan = groupVolumePlan(this._groupLevels({ group: g }), v);
      for (const [m, level] of Object.entries(plan)) this._call("volume_set", { entity_id: m, volume_level: level });
    }
  }
}

/* ------------------------------------------------------------------ */
/* Editor                                                             */
/* ------------------------------------------------------------------ */

const LABELS = {
  title: "Title",
  sections: "Sections in this order (empty = automatic)",
  layout: "Layout",
  player_style: "Player style",
  entities: "Speakers (empty = find them automatically)",
  music_assistant_only: "Music Assistant speakers only",
  show_source: "Source picker in the player",
  platforms: "Integrations to find speakers from",
  exclude: "Leave out",
  sync_group: "Sync group (cards with the same name share the selected speaker)",
  background: "Background",
  accent: "Accent colour",
  favorites_source: "Read favorites from (empty = Music Assistant / the selected speaker)",
  favorites_style: "Favorites style",
  favorites_columns: "Favorites columns (0 = automatic)",
  library_types: "Library tabs",
  volumes_scope: "Volumes section shows",
  max_height: "Max height of lists in px (0 = none)",
};

const opt = (pairs) => pairs.map(([value, label]) => ({ value, label }));

const SCHEMA = [
  { name: "title", selector: { text: {} } },
  { name: "sections", selector: { select: { multiple: true, reorder: true, options: opt(SECTIONS.map((s) => [s, SECTION_LABEL[s]])) } } },
  {
    type: "grid",
    name: "",
    schema: [
      { name: "layout", selector: { select: { mode: "dropdown", options: opt([["tabs", "Tabs"], ["stack", "All sections stacked"]]) } } },
      { name: "player_style", selector: { select: { mode: "dropdown", options: opt([["large", "Large"], ["compact", "Compact"]]) } } },
      { name: "background", selector: { select: { mode: "dropdown", options: opt([["artwork", "Blurred artwork"], ["none", "Plain"]]) } } },
      { name: "accent", selector: { select: { mode: "dropdown", options: opt([["artwork", "From artwork"], ["theme", "Theme colour"]]) } } },
    ],
  },
  {
    type: "grid",
    name: "",
    schema: [
      { name: "music_assistant_only", selector: { boolean: {} } },
      { name: "show_source", selector: { boolean: {} } },
    ],
  },
  { name: "entities", selector: { entity: { multiple: true, filter: { domain: "media_player" } } } },
  {
    name: "platforms",
    selector: {
      select: {
        multiple: true,
        custom_value: true,
        options: opt([
          [MA, "Music Assistant"],
          ["sonos", "Sonos"],
          ["alexa_media", "Alexa Media Player"],
          ["alexa_devices", "Alexa Devices (official)"],
          ["cast", "Google Cast"],
        ]),
      },
    },
  },
  { name: "exclude", selector: { entity: { multiple: true, filter: { domain: "media_player" } } } },
  { name: "sync_group", selector: { text: {} } },
  { name: "favorites_source", selector: { entity: { filter: { domain: "media_player" } } } },
  { name: "library_types", selector: { select: { multiple: true, reorder: true, options: opt(Object.entries(MA_TYPES)) } } },
  {
    type: "grid",
    name: "",
    schema: [
      { name: "favorites_style", selector: { select: { mode: "dropdown", options: opt([["grid", "Grid"], ["row", "Scrolling rows"]]) } } },
      { name: "favorites_columns", selector: { number: { min: 0, max: 10, mode: "box" } } },
      { name: "volumes_scope", selector: { select: { mode: "dropdown", options: opt([["group", "Selected group"], ["all", "All speakers"]]) } } },
      { name: "max_height", selector: { number: { min: 0, max: 2000, step: 10, mode: "box", unit_of_measurement: "px" } } },
    ],
  },
];

class SpeakerControlCardEditor extends Base {
  setConfig(config) {
    this._config = { ...config };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  _render() {
    if (!this._hass || !this._config) return;
    if (!this._form) {
      this._form = document.createElement("ha-form");
      this._form.computeLabel = (s) => LABELS[s.name] || s.name;
      this._form.addEventListener("value-changed", (e) => {
        const config = { ...e.detail.value };
        for (const k of Object.keys(config)) {
          const v = config[k];
          if (v === "" || v == null || (Array.isArray(v) && !v.length && k !== "favorites")) delete config[k];
        }
        this._config = config;
        this.dispatchEvent(new CustomEvent("config-changed", { detail: { config }, bubbles: true, composed: true }));
      });
      const note = document.createElement("p");
      note.style.cssText = "color:var(--secondary-text-color);font-size:.85rem;margin:12px 0 0";
      note.textContent = "Custom favorites (e.g. for Echo devices) are set in YAML under 'favorites:'. See the README.";
      this.append(this._form, note);
    }
    this._form.hass = this._hass;
    this._form.schema = SCHEMA;
    this._form.data = { layout: "tabs", player_style: "large", background: "artwork", accent: "artwork", sync_group: "default", ...this._config };
  }
}

if (globalThis.customElements && !customElements.get(CARD)) {
  customElements.define(CARD, SpeakerControlCard);
  customElements.define(`${CARD}-editor`, SpeakerControlCardEditor);
  window.customCards = window.customCards || [];
  window.customCards.push({
    type: CARD,
    name: "Speaker Control Card",
    description: "Music Assistant, Sonos, Echo and other speakers in one card: player, favorites, library, search, grouping and volumes. Split it across cards that share the selected speaker.",
    preview: true,
  });
  console.info(`%c SPEAKER-CONTROL-CARD %c ${VERSION} `, "background:#7c4dff;color:#fff", "background:#ddd;color:#000");
}

export { SpeakerControlCard };
