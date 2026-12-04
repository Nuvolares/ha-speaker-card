# Changelog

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
