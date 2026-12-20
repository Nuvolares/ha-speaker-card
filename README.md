# Speaker Control Card

One Lovelace card for every speaker in Home Assistant: Sonos, Echo devices (via [Alexa Media Player](https://github.com/alandtse/alexa_media_player)), Google Cast and any other `media_player`.

Your favorites come from your Sonos system (everything you saved as a favorite in the Sonos app, including Spotify playlists, albums and radio stations). Tap one and it plays on the selected speaker.

Use it as one card with tabs, or split it into several cards: a big player, a favorites strip, the speakers. The cards stay in step: pick a speaker on one and every card with the same `sync_group` switches to it.

## Features

- **Player.**
  - Large artwork over a blurred copy of the cover, with an accent colour taken from the artwork.
  - Title, artist and album, a progress bar you can tap to seek, and shuffle / previous / play / next / repeat.
  - Volume with mute. For a group, one slider moves the whole group and keeps the balance between speakers; the tune button opens a slider per speaker.
  - There's also a `compact` style. The artwork shrinks when the card has a fixed height.
- **Favorites.** Your Sonos favorites (including Spotify, Apple Music or TuneIn items you saved in the Sonos app), plus your own favorites in YAML, for example for Echo devices. They don't change with the selected speaker.
- **Speakers.**
  - Every speaker or group, with what's playing and an equaliser while it plays.
  - 🔗 opens grouping: tap speakers to join or leave, or use All / Ungroup.
  - "Pause all".
- **Volumes.** Sliders for the selected group, or for all speakers.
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

With no options, the card finds your Sonos and Alexa speakers. The tabs are Player, Favorites, Speakers and Volumes.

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

# Speakers + volumes, stacked
type: custom:speaker-control-card
sections: [speakers, volumes]
layout: stack
```

All of them share the selected speaker because they're in the same (default) `sync_group`. If you want, say, a second independent set for upstairs, give those cards `sync_group: upstairs`.

### Options

| Option | Default | |
|---|---|---|
| `sections` | `[player, favorites, speakers, volumes]` | Which sections to show, in this order. |
| `layout` | `tabs` | `tabs`: one section at a time with a tab bar. `stack`: all sections below each other. |
| `player_style` | `large` | `large`, `full` (artwork fills the whole card, controls on top) or `compact`. |
| `link_button` | `true` | Link button in the player that opens "Play in more rooms". |
| `favorites_spotify` | `false` | Add your Spotify playlists (read through the Sonos speaker) to Favorites. |
| `favorites_sections` | — | Favorites sections to show, in this order: `Spotify playlists`, `Playlists` (Sonos), `Radio`, `Sonos favorites`, `My favorites`. Empty = all. |
| `favorites_title` | automatic | Name of the Favorites tab and heading; automatic = the one section shown, else "Favorites". |
| `favorites_hide` | — | List of favorite names to leave out. |
| `default_artwork` | — | Image URL shown as the artwork when the selected speaker has no picture. |
| `entities` | — | List of speakers (`media_player.x` or `{entity, name}`). When empty, speakers are found from `platforms`. |
| `platforms` | `[sonos, alexa_media, alexa_devices]` | Integrations to find speakers from. |
| `dedupe` | `true` | Hide an Alexa Devices Echo when Alexa Media Player has the same one. |
| `exclude` | — | Speakers to leave out. |
| `sync_group` | `default` | Cards with the same value share the selected speaker. The choice is also remembered in the browser. |
| `background` | `artwork` | `artwork` (blurred cover behind the player) or `none`. |
| `tabs_background` | `solid` | `transparent` lets a transparent card stay transparent under the tab bar. card-mod: `--speaker-card-tabs-background` on `ha-card`. |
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
- **Favorites.** They are read with `media_player/browse_media` from the "Favorites" folder of your first Sonos speaker (or `favorites_source`), one level of folders deep. Tapping one sends `media_player.play_media` to the selected speaker. Sonos favorites only play on Sonos speakers; for Echo devices, add your own favorites with an `alexa_media:` payload.
- **Grouping.** Grouping uses `media_player.join` / `unjoin`, offered only between speakers of the same integration.
- **Shared speaker.** Cards share the selected speaker through a browser event and `localStorage`.

## Development

No build step: `speaker-control-card.js` is the card. `npm test` (Node 20+) runs a syntax check and the unit tests in `tests/`.
