# Speaker Control Card

One Lovelace card for every speaker in Home Assistant, built around [Music Assistant](https://music-assistant.io/). It also works with Sonos, Echo devices (via [Alexa Media Player](https://github.com/alandtse/alexa_media_player)), Google Cast and any other `media_player`.

Your whole music library lives on your dashboard: favorites, playlists, albums, artists, radio, search across all your music services, queue options and moving music between rooms. You don't need to open Music Assistant's own interface for any of it.

Use it as one card with tabs, or split it into several cards: a big player, a favorites strip, a library, a search card. The cards stay in step: pick a speaker on one and every card with the same `sync_group` switches to it.

## Features

- **Player.**
  - Large artwork over a blurred copy of the cover, with an accent colour taken from the artwork.
  - Title, artist and album, plus **Up next** from the Music Assistant queue.
  - A progress bar you can tap to seek, and shuffle / previous / play / next / repeat.
  - Volume with mute, and the speaker's sources.
  - For a group, one slider moves the whole group and keeps the balance between speakers; the tune button opens a slider per speaker.
  - There's also a `compact` style.
- **Favorites.** Everything you've marked ♥ in Music Assistant: playlists, albums, radio, tracks, artists, podcasts. You can add your own favorites in YAML, also for speakers outside Music Assistant (Echo, Sonos favorites).
- **Library** (Music Assistant).
  - Playlists, albums, artists, tracks and radio, with a filter, a favorites-only toggle, sorting (A–Z, recently added, recently played, most played) and "Show more".
  - Tap an album, playlist or artist to open it: **Play**, **Shuffle**, **More**, and the track list.
  - ⋮ on any item: Play now, Play next, Add to queue, Replace queue, Start radio.
- **Search** (Music Assistant). Search all your music services at once, with filter chips for tracks, artists, albums, playlists and radio.
- **Speakers.**
  - Every speaker or group, with what's playing and an equaliser while it plays.
  - ⇄ moves the music from the selected speaker to another one; it uses Music Assistant's queue transfer, and the music keeps playing.
  - 🔗 opens grouping: tap speakers to join or leave, or use All / Ungroup.
  - "Pause all".
- **Volumes.** Sliders for the selected group, or for all speakers.
- **Browse.** The speaker's own media browser, for non-Music Assistant setups.
- **Speaker bar.** Cards without a player show a slim bar on top with the selected speaker and a play/pause button. Tap it to switch speaker.
- Follows your HA theme (light/dark), with the card version shown in the corner.

## Install

### HACS (custom repository)

1. HACS → ⋮ → **Custom repositories** → add this repo's URL, type **Dashboard**.
2. Install **Speaker Control Card** and reload the browser.

While the repo is private, HACS needs a GitHub token with access to it. Otherwise use the manual install.

### Manual

1. Copy `speaker-control-card.js` to `/config/www/`.
2. Settings → Dashboards → ⋮ → **Resources** → add `/local/speaker-control-card.js` as a **JavaScript module**.
3. Reload the browser.

## Configuration

With no options, the card finds your Music Assistant, Sonos and Alexa Media speakers. When Music Assistant also manages a Sonos or Echo, only the Music Assistant one is shown. With Music Assistant present, the tabs are Player, Favorites, Library, Search, Speakers and Volumes.

```yaml
type: custom:speaker-control-card
```

### Split across a dashboard

```yaml
# Big player
type: custom:speaker-control-card
sections: [player]

# Favorites, one swipeable row per type (shows the speaker bar on top)
type: custom:speaker-control-card
sections: [favorites]
favorites_style: row

# Library and search in one card with tabs
type: custom:speaker-control-card
sections: [library, search]
max_height: 600

# Speakers + volumes, stacked
type: custom:speaker-control-card
sections: [speakers, volumes]
layout: stack
```

All of them share the selected speaker because they're in the same (default) `sync_group`. If you want, say, a second independent set for upstairs, give those cards `sync_group: upstairs`.

### Options

| Option | Default | |
|---|---|---|
| `sections` | automatic | Any of `player`, `favorites`, `library`, `search`, `speakers`, `volumes`, `browse`, in the order to show them. |
| `layout` | `tabs` | `tabs`: one section at a time with a tab bar. `stack`: all sections below each other. |
| `player_style` | `large` | `large` or `compact`. |
| `entities` | — | List of speakers (`media_player.x` or `{entity, name}`). When empty, speakers are found from `platforms`. |
| `music_assistant_only` | `false` | Only show Music Assistant speakers; Sonos/Echo/... entities are left out. Also a switch in the card editor. |
| `platforms` | `[music_assistant, sonos, alexa_media, alexa_devices]` | Integrations to find speakers from. Use `[music_assistant]` to show only Music Assistant speakers. |
| `dedupe` | `true` | Hide a Sonos/Echo/... speaker when Music Assistant has one with the same name, and an Alexa Devices Echo when Alexa Media Player has the same one. |
| `exclude` | — | Speakers to leave out. |
| `sync_group` | `default` | Cards with the same value share the selected speaker. The choice is also remembered in the browser. |
| `background` | `artwork` | `artwork` (blurred cover behind the player) or `none`. |
| `accent` | `artwork` | `artwork` (colour from the cover) or `theme` (your theme's primary colour). |
| `show_header` | auto | Speaker bar above the sections; on by default when the card has no player. |
| `show_up_next` | `true` | "Up next" line under the title (Music Assistant speakers). |
| `favorites` | — | Your own favorites, see below. |
| `favorites_types` | all | Music Assistant favorites to show, e.g. `[playlist, radio]`. |
| `favorites_source` | automatic | Speaker to read browse favorites from (non-Music Assistant). |
| `favorites_browse` | `true` | `false` = only show your own favorites. |
| `favorites_style` | `grid` | `grid` or `row` (one horizontal, swipeable row per type). |
| `favorites_columns` | auto | Fixed number of grid columns. |
| `favorites_title` | `Favorites` | Heading text, or `false` to hide it. |
| `library_types` | `[playlist, album, artist, track, radio]` | Library tabs; `podcast` and `audiobook` are also available. |
| `search_limit` | `20` | Results per type in search. |
| `tile_subtitles` | `true` | Artist/owner line under tiles. |
| `volumes_scope` | `group` | `group` (the selected group) or `all`. |
| `max_height` | — | Max height in px for the sections; they scroll beyond it. |
| `show_source` | `false` | Source picker (line-in, TV, ...) in the player. |
| `compact_volume` | `true` | Volume slider in the compact player. |
| `music_assistant_entry` | automatic | Music Assistant config entry id. Only needed if the card can't find it (see below). |
| `title` | — | Card title. |

Tile size and artwork size can be themed with `--sc-tile` (default 96px) and `--sc-art` (default 300px), e.g. via card-mod.

### Your own favorites

You can pin things that aren't Music Assistant favorites, or add favorites for speakers Music Assistant doesn't manage. Each favorite can carry one payload per integration. A tile only shows when the selected speaker has a payload it can play.

```yaml
favorites:
  - name: Morning Jazz
    image: /local/covers/jazz.jpg              # optional
    music_assistant:
      uri: spotify://playlist/37i9dQZF1DXbITWG1ZJKYt
      # media_type: playlist  enqueue: replace  radio_mode: true   (all optional)
    alexa_media:                                # Echo devices outside Music Assistant
      media_content_id: "morning jazz playlist"
      media_content_type: AMAZON_MUSIC
  - name: Radio Paradise
    icon: mdi:radio
    any:                                        # every speaker
      media_content_id: "https://stream.radioparadise.com/aac-320"
      media_content_type: music
```

- Music Assistant URIs: open an item in Music Assistant and copy its URI, or use any provider URI like `spotify://...`, `library://album/12` or a stream URL.
- `id` / `type` work as short names for `media_content_id` / `media_content_type`.
- Alexa Media types include `AMAZON_MUSIC`, `SPOTIFY`, `TUNEIN`, `APPLE_MUSIC`, `routine`, `sequence` and `custom`.

## How it works

- **Speakers.** They are found in the entity registry by integration. Groups come from each speaker's `group_members`, and controls go to the group leader.
- **Library, search and favorites.** These use Music Assistant's Home Assistant actions: `music_assistant.get_library`, `music_assistant.search`, `music_assistant.get_queue` and `music_assistant.play_media` (with `enqueue` and `radio_mode`). Album, playlist and artist pages use `media_player/browse_media` on a Music Assistant speaker.
- **Finding Music Assistant.** The library and search actions need Music Assistant's config entry id, which the card looks up for you. If that fails, for example for a non-admin user, the card shows a message. Then copy the id from Settings → Devices & services → Music Assistant (the long id in the URL) into `music_assistant_entry`.
- **Moving music.** ⇄ uses `music_assistant.transfer_queue`.
- **Grouping.** Grouping uses `media_player.join` / `unjoin`, offered only between speakers of the same integration.
- **Artwork.** Artwork comes straight from Music Assistant's image proxy. If you open Home Assistant over HTTPS but Music Assistant only serves HTTP, the browser may block those images.
- **Shared speaker.** Cards share the selected speaker through a browser event and `localStorage`.

## Development

No build step: `speaker-control-card.js` is the card. `npm test` (Node 20+) runs a syntax check and the unit tests in `tests/`.
