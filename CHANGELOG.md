# Changelog

## 0.12.0 — 2026-12-25

- Speakers that don't respond are no longer listed; they come back by themselves. `show_unavailable: true` shows them.

## 0.11.1 — 2026-12-19

- The card settings pick the Favorites sections with numbered dropdowns (1st … 5th) instead of a drag list.
- With two sections chosen the tab and heading are named after both (e.g. "Spotify & Radio"), with three or more "Music". "Favorites" (and the star) stays only when no sections are chosen or a favorites section is among them.

## 0.11.0 — 2026-12-19

- The Edit button in Favorites (0.10.0) is gone again, and so is `favorites_hide_sections`. Instead, the card settings have **Favorites: sections to show, in this order** (`favorites_sections`): pick Spotify playlists, Sonos playlists, Radio stations, Sonos favorites or My favorites and drag them into order. Empty = all, as the speaker lists them.
- The Favorites tab and heading take the name of the one section shown (e.g. "Spotify playlists", with the Spotify icon), or `favorites_title` (now also in the editor).

## 0.10.0 — 2026-12-19

- **Edit** in the Favorites section: switch whole sections on or off (e.g. Sonos Playlists, Radio, Spotify playlists). Done saves the choice into the dashboard (`favorites_hide_sections`), so every screen shows the same; it can also be set in the card editor.
- Sonos favorites outside a folder now show under "Sonos favorites", and `favorites:` from YAML under "My favorites" (unless `favorites_custom_title` is set), so every section has a name.

## 0.9.0 — 2026-12-19

- New `favorites_spotify: true` (also a switch in the editor): the Favorites section adds your Spotify playlists, read through the Sonos speaker (needs the Spotify integration in Home Assistant and Spotify linked in the Sonos app). They play on the selected Sonos speaker; `favorites_hide` works for them too.

## 0.8.2 — 2026-12-19

- New `favorites_hide`: names of favorites to leave out (also in the editor), e.g. an empty Sonos playlist that sits in the Sonos favorites and can't play.
- When a favorite can't play, the message now names the favorite and the speaker.

## 0.8.1 — 2026-12-19

- "Play in more rooms" no longer covers the player with a plain grey page: the artwork stays visible behind it, blurred and darkened.

## 0.8.0 — 2026-12-19

- New link button in the player's button row (after repeat; lit while other rooms are joined): it opens "Play in more rooms" with the same room buttons as in Speakers (add or remove rooms, All, Ungroup). Turn it off with `link_button: false` (also a switch in the editor).

## 0.7.2 — 2026-12-19

- The version label in the card's bottom corner is gone (the version still shows in the browser console).

## 0.7.1 — 2026-12-19

- While the `default_artwork` picture stands in (the speaker has no artwork and is neither playing nor paused), the player hides its controls, progress and volume and shows just the picture, speaker and name.

## 0.7.0 — 2026-12-19

- New player style **Artwork fills the card** (`player_style: full`): the artwork covers the whole card and the title, progress, controls and volume sit on top of it, with a shade so they stay readable.
- New `default_artwork` (image URL): shown as the artwork, and used for the blurred background, when the selected speaker has no picture (nothing playing, TV, line-in).
- New `tabs_background: transparent`: the tab bar (Player, Favorites, Speakers, Volumes) no longer paints the card colour, so a transparent card (card-mod) stays transparent at the bottom too. Card-mod can also set `--speaker-card-tabs-background` on `ha-card` for any colour.

## 0.6.0 — 2026-12-04

- The Library (music sources: Spotify, Radio, Sonos, My media) and its queue menu are removed again, together with the `sources` option. Favorites come from your Sonos speakers as before.
- Default tabs: Player, Favorites, Speakers, Volumes. `library`, `browse` or `search` in `sections` are ignored.

## 0.5.1 — 2026-12-04

- New `speaker_picker` option (also a switch in the editor): `false` hides the speaker button in the player. Choose the speaker on another card instead.
- Fix: the compact player's cover was stretched since 0.4.1.

## 0.5.0 — 2026-12-04

- Music Assistant support is removed. The `music_assistant_only`, `show_up_next`, `library_types`, `favorites_types`, `search_limit` and `music_assistant_entry` options are gone, and so are the Search section and queue transfer.
- New **Library** with music sources that don't depend on the speaker: **Spotify** (Spotify integration), **Radio** (Radio Browser), **Sonos** (favorites, playlists, music library) and optionally **My media** or any browsable media player (`sources:`).
- Spotify items play directly on Sonos; on Echo devices (Alexa Media Player) Alexa searches Spotify for the name, and radio stations go through TuneIn. When a speaker can't play something, the card says so.
- Albums and playlists open with Play, Shuffle and (on speakers with a queue) Play next, Add to queue and Replace queue. Long lists get a filter box.
- Favorites no longer depend on the selected speaker: Sonos favorites come from your first Sonos speaker, and your own favorites always show.
- The old `browse` section is now the library; default tabs are Player, Favorites, Library, Speakers, Volumes.

## 0.4.2 — 2026-12-04

- When an Echo shows up from both Alexa Media Player and the official Alexa Devices integration, the card keeps only the Alexa Media Player one (`dedupe: false` to keep both).

## 0.4.1 — 2026-12-04

- Fix for cards with a fixed height (sections dashboard with set rows): the player no longer runs under the tab bar. The artwork shrinks to fit, and anything that still does not fit scrolls above the tabs.
- The version label no longer overlaps the last tab.

## 0.4.0 — 2026-12-04

- Also finds Echo speakers from the official **Alexa Devices** integration (`alexa_devices`), once that integration provides media players. Own favorites can carry an `alexa_devices:` payload.
- Without Music Assistant the card works as in 0.1 (Player, Speakers, Favorites, Browse, Volumes); nothing to change in the config.

## 0.3.0 — 2026-12-03

- New `music_assistant_only` option (also a switch in the editor): the card only shows Music Assistant speakers.
- The source picker in the player is now off by default (`show_source: true` brings it back).
- The "No speakers found" message says what to check when Music Assistant only is on.

## 0.2.0 — 2026-12-03

- Built around Music Assistant:
  - **Library** section: playlists, albums, artists, tracks and radio, with a filter, a favorites-only toggle, sorting and paging.
  - **Search** section: all your music services at once.
  - Album, playlist and artist pages with Play / Shuffle and the track list.
  - Queue menu (⋮): Play now, Play next, Add to queue, Replace queue, Start radio.
  - Favorites show everything marked ♥ in Music Assistant, grouped by type.
  - "Up next" under the title in the player.
  - ⇄ in Speakers moves the music to another speaker (queue transfer).
- Music Assistant is found automatically and becomes the default integration. A Sonos/Echo entity is hidden when Music Assistant has a speaker with the same name (`dedupe: false` to keep both).
- Default tabs with Music Assistant: Player, Favorites, Library, Search, Speakers, Volumes.
- Own favorites can carry a `music_assistant:` payload with a `uri`.
- Fix: text colour now comes from the theme inside the card; lists no longer squash their headers when `max_height` is set.

## 0.1.0 — 2026-12-03

- First version: player (large and compact), speakers with grouping, favorites (Sonos + your own per-integration favorites), media browser, volumes.
- Use one card with tabs, or split it into several cards that share the selected speaker (`sync_group`).
- Finds Sonos and Alexa Media speakers automatically; `platforms` / `entities` / `exclude` to change that.
- Blurred-artwork background and an accent colour taken from the cover.
