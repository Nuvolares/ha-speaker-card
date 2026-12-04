# Speaker Control Card

One Lovelace card for every speaker in Home Assistant: Sonos, Echo devices (via [Alexa Media Player](https://github.com/alandtse/alexa_media_player)), Google Cast and any other `media_player`.

Your music comes from **sources** that don't depend on the speaker: Spotify, internet radio, your Sonos favorites and library, your own media. Pick something, and it plays on the selected speaker. The speaker is just the output.

Use it as one card with tabs, or split it into several cards: a big player, a favorites strip, a library, the speakers. The cards stay in step: pick a speaker on one and every card with the same `sync_group` switches to it.

## Features

- **Player.**
  - Large artwork over a blurred copy of the cover, with an accent colour taken from the artwork.
  - Title, artist and album, a progress bar you can tap to seek, and shuffle / previous / play / next / repeat.
  - Volume with mute. For a group, one slider moves the whole group and keeps the balance between speakers; the tune button opens a slider per speaker.
  - There's also a `compact` style. The artwork shrinks when the card has a fixed height.
- **Favorites.** Your Sonos favorites (including Spotify, Apple Music or TuneIn items you saved in the Sonos app), plus your own favorites in YAML, for example for Echo devices. They don't change with the selected speaker.
- **Library.** One chip per music source:
  - **Spotify**: playlists, albums, artists, saved tracks and so on (needs Home Assistant's Spotify integration).
  - **Radio**: thousands of internet stations by country, language or popularity (needs the Radio Browser integration).
  - **Sonos**: Sonos favorites, Sonos playlists and the music library.
  - **My media**: Home Assistant's own media folder (add it with `sources`).
  - Open an album or playlist to see its tracks, with **Play**, **Shuffle** and, on Sonos, **More**: Play now, Play next, Add to queue, Replace queue.
  - A filter box appears for long lists.
- **Speakers.**
  - Every speaker or group, with what's playing and an equaliser while it plays.
  - 🔗 opens grouping: tap speakers to join or leave, or use All / Ungroup.
  - "Pause all".
- **Volumes.** Sliders for the selected group, or for all speakers.
- **Speaker bar.** Cards without a player show a slim bar on top with the selected speaker and a play/pause button. Tap it to switch speaker.
- Follows your HA theme (light/dark), with the card version shown in the corner.

### What plays where

| Source | Sonos | Echo (Alexa Media Player) | Cast and others |
|---|---|---|---|
| Spotify | ✓ directly | ✓ Alexa searches Spotify for the name | – |
| Radio | ✓ | ✓ Alexa searches TuneIn for the station | ✓ |
| Sonos favorites / library | ✓ | – | – |
| My media | ✓ | – | ✓ |

When the selected speaker can't play something, the card says so instead of failing silently. For Echo devices, Spotify must be linked in the Alexa app.

## Install

### HACS (custom repository)

1. HACS → ⋮ → **Custom repositories** → add this repo's URL, type **Dashboard**.
2. Install **Speaker Control Card** and reload the browser.

While the repo is private, HACS needs a GitHub token with access to it. Otherwise use the manual install.

### Manual

1. Copy `speaker-control-card.js` to `/config/www/`.
2. Settings → Dashboards → ⋮ → **Resources** → add `/local/speaker-control-card.js` as a **JavaScript module**.
3. Reload the browser.

### Music sources

- **Spotify**: Settings → Devices & services → Add integration → **Spotify**. It needs a Spotify Premium account.
- **Radio**: Settings → Devices & services → Add integration → **Radio Browser**. There's nothing to configure.

The card finds both by itself.

## Configuration

With no options, the card finds your Sonos and Alexa speakers and your music sources. The tabs are Player, Favorites, Library, Speakers and Volumes.

```yaml
type: custom:speaker-control-card
```

### Split across a dashboard

```yaml
# Big player
type: custom:speaker-control-card
sections: [player]

# Favorites, one swipeable row (shows the speaker bar on top)
type: custom:speaker-control-card
sections: [favorites]
favorites_style: row

# Library with Spotify and radio only
type: custom:speaker-control-card
sections: [library]
sources: [spotify, radio]

# Speakers + volumes, stacked
type: custom:speaker-control-card
sections: [speakers, volumes]
layout: stack
```

All of them share the selected speaker because they're in the same (default) `sync_group`. If you want, say, a second independent set for upstairs, give those cards `sync_group: upstairs`.

### Options

| Option | Default | |
|---|---|---|
| `sections` | `[player, favorites, library, speakers, volumes]` | Which sections to show, in this order. |
| `layout` | `tabs` | `tabs`: one section at a time with a tab bar. `stack`: all sections below each other. |
| `player_style` | `large` | `large` or `compact`. |
| `entities` | — | List of speakers (`media_player.x` or `{entity, name}`). When empty, speakers are found from `platforms`. |
| `platforms` | `[sonos, alexa_media, alexa_devices]` | Integrations to find speakers from. |
| `dedupe` | `true` | Hide an Alexa Devices Echo when Alexa Media Player has the same one. |
| `exclude` | — | Speakers to leave out. |
| `sync_group` | `default` | Cards with the same value share the selected speaker. The choice is also remembered in the browser. |
| `sources` | `[spotify, radio, sonos]` (those found) | Music sources in the library, see below. |
| `background` | `artwork` | `artwork` (blurred cover behind the player) or `none`. |
| `accent` | `artwork` | `artwork` (colour from the cover) or `theme` (your theme's primary colour). |
| `show_header` | auto | Speaker bar above the sections; on by default when the card has no player. |
| `speaker_picker` | `true` | Speaker button in the player. `false` hides it; choose the speaker on another card of the same `sync_group`. |
| `show_source` | `false` | Speaker input picker (line-in, TV, ...) in the player. |
| `favorites` | — | Your own favorites, see below. |
| `favorites_source` | first Sonos speaker | Speaker to read Sonos favorites from. |
| `favorites_browse` | `true` | `false` = only show your own favorites. |
| `favorites_style` | `grid` | `grid` or `row` (one horizontal, swipeable row). |
| `favorites_columns` | auto | Fixed number of grid columns. |
| `favorites_title` | `Favorites` | Heading text, or `false` to hide it. |
| `tile_subtitles` | `true` | Subtitle line under tiles. |
| `volumes_scope` | `group` | `group` (the selected group) or `all`. |
| `max_height` | — | Max height in px for the sections; they scroll beyond it. |
| `compact_volume` | `true` | Volume slider in the compact player. |
| `title` | — | Card title. |

Tile size and artwork size can be themed with `--sc-tile` (default 96px) and `--sc-art` (default 300px), e.g. via card-mod.

### Music sources

`sources` lists the chips in the library, in order:

```yaml
sources:
  - spotify        # Home Assistant's Spotify integration
  - radio          # Radio Browser
  - sonos          # Sonos favorites, playlists and music library
  - media          # Home Assistant's media folder ("My media")
  - name: Plex     # any media player you can browse in Home Assistant
    icon: mdi:plex
    entity: media_player.plex_living_room
  - name: Jazz radio   # a folder from Home Assistant's media sources
    icon: mdi:saxophone
    media_source: media-source://radio_browser/...
```

Items from another media player's library only play on speakers of that same integration.

### Your own favorites

Each favorite can carry one payload per integration. A favorite shows for every speaker. If the selected speaker has no payload it can play, tapping the favorite tells you so.

```yaml
favorites:
  - name: Morning Jazz
    image: /local/covers/jazz.jpg              # optional
    sonos:
      media_content_id: "https://open.spotify.com/playlist/37i9dQZF1DXbITWG1ZJKYt"
      media_content_type: playlist
    alexa_media:
      media_content_id: "morning jazz playlist"
      media_content_type: AMAZON_MUSIC
  - name: Radio Paradise
    icon: mdi:radio
    any:                                        # every speaker
      media_content_id: "https://stream.radioparadise.com/aac-320"
      media_content_type: music
```

- `id` / `type` work as short names for `media_content_id` / `media_content_type`.
- Alexa Media types include `AMAZON_MUSIC`, `SPOTIFY`, `TUNEIN`, `APPLE_MUSIC`, `routine`, `sequence` and `custom`.

## How it works

- **Speakers.** They are found in the entity registry by integration. Groups come from each speaker's `group_members`, and controls go to the group leader.
- **Library.** Spotify and Sonos are browsed with `media_player/browse_media` on the Spotify or Sonos entity. Radio and My media use `media_source/browse_media`. Playing an item is a `media_player.play_media` on the selected speaker, with `enqueue` for the queue menu.
- **Spotify on Echo devices.** These get `media_content_type: SPOTIFY` with the item's name, so Alexa searches Spotify for it. Radio stations on Echo devices go the same way through TuneIn.
- **Grouping.** Grouping uses `media_player.join` / `unjoin`, offered only between speakers of the same integration.
- **Shared speaker.** Cards share the selected speaker through a browser event and `localStorage`.

## Development

No build step: `speaker-control-card.js` is the card. `npm test` (Node 20+) runs a syntax check and the unit tests in `tests/`.
