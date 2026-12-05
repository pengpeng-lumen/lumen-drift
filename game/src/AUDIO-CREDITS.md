# Lumen Drift — audio credits

All music in this game is by **Kevin MacLeod**, released under the
**Creative Commons Attribution 4.0 International (CC-BY 4.0)** license
(https://creativecommons.org/licenses/by/4.0/), which permits redistribution
in a game with attribution. Files were downloaded from the official
incompetech.com royalty-free library and trimmed/re-encoded locally with
ffmpeg (96 kbps mono) to keep the game small; no other changes were made.

| File | Track | Author | License | Source | Use in game |
|---|---|---|---|---|---|
| `audio/title.mp3` | "Frozen Star" | Kevin MacLeod (incompetech.com) | CC-BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Frozen%20Star.mp3 — trimmed to the first 75 s | Title screen loop |
| `audio/flight.mp3` | "Space 1990" | Kevin MacLeod (incompetech.com) | CC-BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Space%201990.mp3 — trimmed to the first 90 s | Flight / exploration loop |
| `audio/combat.mp3` | "Space Fighter Loop" | Kevin MacLeod (incompetech.com) | CC-BY 4.0 | https://incompetech.com/music/royalty-free/mp3-royaltyfree/Space%20Fighter%20Loop.mp3 — full 1:41 loop | Card combat / encounter loop |

Attribution (also in the README): *Music: "Frozen Star", "Space 1990" and
"Space Fighter Loop" by Kevin MacLeod (incompetech.com), licensed under
Creative Commons Attribution 4.0.*

## Sound effects

All sound effects (thrust, scan, pickup, card play, card draft, win, lose,
click, alarm, hit) are **synthesised at runtime with the WebAudio API**
in `audio.js` — no sound-effect files are bundled, and no audio is fetched
from the network at runtime. The game plays fully offline.
