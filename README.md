# Speaker Control Card

One Lovelace card for every speaker in Home Assistant: Sonos, Echo devices (via [Alexa Media Player](https://github.com/alandtse/alexa_media_player)), Music Assistant, Google Cast and any other `media_player`.

You can use it as a single card with tabs. You can also split it into several cards: a big player, a strip of favorites, a speaker list. The cards stay in step: pick a speaker on one card and every card with the same `sync_group` switches to it.

## Features

- **Player.** Large artwork over a blurred copy of the cover, with an accent colour taken from the artwork. It has title/artist, a progress bar you can tap to seek, shuffle / previous / play / next / repeat, volume with mute, and the speaker's sources (e.g. TV, Line-in). For a group, one slider moves the whole group and keeps the balance between speakers; ⚙ opens a slider for each speaker. There's also a `compact` style.
- **Speakers.** Every speaker (or group) with what's playing and an equaliser while it plays. Tap a row to select it. 🔗 opens grouping: tap speakers to join or leave, or use **All** / **Ungroup**. "Pause all" is there when anything plays.
- **Favorites.** Your Sonos favorites (read from the speaker), plus favorites you define yourself for any speaker type, including Echo devices. Shown as a grid or as one scrolling row.
- **Browse.** The speaker's media library (Sonos library, Music Assistant, Cast apps…), with drill-down, back and home.
- **Volumes.** Sliders for the selected group, or for all speakers.
- **Speaker bar.** Cards without a player get a slim bar on top showing the selected speaker, with a play/pause button. Tap it to switch speaker.
- Follows your HA theme (light/dark), with the card version shown in the corner.

## Install

### HACS (custom repository)

1. HACS → ⋮ → **Custom repositories** → add this repo's URL, type **Dashboard**.
2. Install **Speaker Control Card** and reload the browser.

### Manual

1. Copy `speaker-control-card.js` to `/config/www/`.
2. Settings → Dashboards → ⋮ → **Resources** → add `/local/speaker-control-card.js` as a **JavaScript module**.
3. Reload the browser.

## Configuration

With no options, the card finds every Sonos and Alexa Media speaker and shows all sections as tabs:

```yaml
type: custom:speaker-control-card
```

### Split across a dashboard

```yaml
# Big player
type: custom:speaker-control-card
sections: [player]

# Favorites as one scrolling row (shows the speaker bar on top)
type: custom:speaker-control-card
sections: [favorites]
favorites_style: row

# Speakers + volumes, stacked
type: custom:speaker-control-card
sections: [speakers, volumes]
layout: stack
```

All three share the selected speaker because they're in the same (default) `sync_group`. If you want, say, a second independent set for upstairs, give those cards `sync_group: upstairs`.

### Options

| Option | Default | |
|---|---|---|
| `sections` | all | Any of `player`, `speakers`, `favorites`, `browse`, `volumes`, in the order to show them. |
| `layout` | `tabs` | `tabs`: one section at a time with a tab bar. `stack`: all sections below each other. |
| `player_style` | `large` | `large` or `compact`. |
| `entities` | — | List of speakers (`media_player.x` or `{entity, name}`). When empty, speakers are found from `platforms`. |
| `platforms` | `[sonos, alexa_media]` | Integrations to find speakers from, e.g. add `music_assistant` or `cast`. |
| `exclude` | — | Speakers to leave out (e.g. Alexa's "This Device"). |
| `sync_group` | `default` | Cards with the same value share the selected speaker. The choice is also remembered in the browser. |
| `background` | `artwork` | `artwork` (blurred cover behind the player) or `none`. |
| `accent` | `artwork` | `artwork` (colour from the cover) or `theme` (your theme's primary colour). |
| `show_header` | auto | Speaker bar above the sections; on by default when the card has no player. |
| `favorites` | — | Your own favorites, see below. |
| `favorites_source` | selected speaker | Speaker to read Sonos/library favorites from. |
| `favorites_browse` | `true` | `false` = only show your own favorites. |
| `favorites_style` | `grid` | `grid` or `row` (one horizontal, swipeable row). |
| `favorites_columns` | auto | Fixed number of grid columns. |
| `favorites_title` | `Favorites` | Heading text, or `false` to hide it. |
| `volumes_scope` | `group` | `group` (the selected group) or `all`. |
| `max_height` | — | Max height in px for the lists; they scroll beyond it. |
| `show_source` | `true` | Show the source picker in the player. |
| `compact_volume` | `true` | Volume slider in the compact player. |
| `title` | — | Card title. |

Tile size and artwork size can be themed with `--sc-tile` (default 96px) and `--sc-art` (default 300px), e.g. via card-mod.

### Your own favorites (Echo, radio, Spotify…)

Echo devices can't list favorites to Home Assistant, so you define them on the card. Each favorite can carry one payload per integration. A tile only shows when the selected speaker has a payload it can play.

```yaml
favorites:
  - name: Morning Jazz
    image: /local/covers/jazz.jpg          # optional; a /local/ path or any URL
    sonos:                                  # on Sonos speakers
      media_content_id: "FV:2/34"
      media_content_type: favorite_item_id
    alexa_media:                            # on Echo devices
      media_content_id: "morning jazz playlist"
      media_content_type: AMAZON_MUSIC
  - name: Radio Paradise
    icon: mdi:radio
    any:                                    # on every speaker
      media_content_id: "https://stream.radioparadise.com/aac-320"
      media_content_type: music
  - name: Good night
    alexa_media:
      media_content_id: "Good night"        # an Alexa routine
      media_content_type: routine
```

- `id` / `type` work as short names for `media_content_id` / `media_content_type`, and `enqueue: add|next|play|replace` is passed through.
- Alexa Media types include `AMAZON_MUSIC`, `SPOTIFY`, `TUNEIN`, `APPLE_MUSIC`, `routine`, `sequence` and `custom` (a text command, as if spoken). See the Alexa Media Player wiki for the full list.
- To find a Sonos favorite's ID, open the **Browse** tab or Developer tools → Actions → `media_player.browse_media`.

## How it works

- Speakers are found in the entity registry by integration (`platforms`). Groups come from each speaker's `group_members`; the first member is the group leader, and controls go to it.
- Grouping uses `media_player.join` / `unjoin`. It is offered only between speakers of the **same integration** that support grouping (Sonos with Sonos, Music Assistant with Music Assistant). Echo devices can't be grouped from Home Assistant.
- Group volume moves every speaker by the same amount, so their balance stays the same.
- Favorites and Browse use Home Assistant's `media_player/browse_media`. For favorites, the card looks for the "Favorites" folder at the top of the speaker's library and flattens one level of sub-folders (Sonos sorts them into e.g. "Playlists" and "Radio").
- Cards talk to each other through a browser event, and the last selected speaker is kept in `localStorage` per `sync_group`.

## Development

No build step: `speaker-control-card.js` is the card. `npm test` (Node 20+) runs a syntax check and the unit tests in `tests/`.
