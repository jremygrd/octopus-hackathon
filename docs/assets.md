# Assets register

Every non-code asset (art, audio, fonts, maps) must be listed with its source and license.
Only own, AI-generated (check the tool's terms), or properly licensed assets are allowed.
Never commit assets ripped from Age of Empires or any other commercial game.

| Asset / folder | Owner | Source | License | Notes |
| --- | --- | --- | --- | --- |
| _example: `assets/tiles/grass.png`_ | @handle | self-made | own | |
| Barlow and Barlow Condensed | Barlow Project Authors | @fontsource/barlow and @fontsource/barlow-condensed | SIL OFL 1.1 | Latin subsets |
| Models, terrain, effects and sound | Surge team | Procedural Three.js and Web Audio in client/src | own | Generated at runtime |
| `trailer/SURGE.mp4`, `SURGE-sans-narration.mp4` and `SURGE-ouverture.mp4` | Surge team | Original Three.js renders, script by Léandre Jouanneau, Barlow Condensed | Team production with the sources below | Standalone opening and full cuts with and without narration |
| Earth texture in the trailers | NASA Earth Observatory | [Black Marble 2016](https://science.nasa.gov/earth/earth-observatory/earth-at-night/maps/) | [NASA media guidelines](https://www.nasa.gov/nasa-brand-center/images-and-media/) | Night lights |
| Music in the trailers | Project contributor | Supplied excerpts of “Neon Runaway (0.71x)” and “Lighter in My Hand” | Contributor-supplied for SURGE, no separate music license provided | Confirm rights before reuse outside the project |
| French voice-over | Surge team | Local synthesis with [Piper Tom medium](https://huggingface.co/rhasspy/piper-voices/blob/main/fr/fr_FR/tom/medium/MODEL_CARD) | Generated narration, model card lists AGPLv3 for the dataset | Only in the narrated cut |
| `client/src/audio/lobby-pull-the-plug.m4a` | Project contributor | Supplied track “Pull the Plug”, re-encoded to AAC 128 kb/s | To confirm: no license provided yet | Lobby music (Strategy and Power Rush), 2 min 47 |
| `media/neon-runaway.m4a` | Project contributor | Supplied “Neon Runaway (0.71x)”, converted to stereo MP3 at 160 kb/s | No separate license supplied | Power Rush gameplay in Survival and Siege |

## Japanese stream clip

| Asset | Source | License and use |
| --- | --- | --- |
| `trailer/SURGE-live-JP.mp4` | Surge team, Power Rush solo practice at `18848b4` with scripted controls and five bots | Original gameplay, overlay, chat and synthesized effects. The broadcaster and audience are fictional. |
| Facecam | Original adult character generated with OpenAI ImageGen and animated with [LivePortrait](https://huggingface.co/warmshao/FasterLivePortrait) | Generated portrait, MIT animation tools. No real person or external character reference. |
| Japanese commentary | Original dialogue synthesized locally with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), voice `jf_alpha` | Apache-2.0 model. Only the rendered audio is included. |
| Background music | Excerpt from the contributor-supplied “Pull the Plug” | Supplied for SURGE. No separate license provided. Confirm rights before external reuse. |
| Overlay type | Hiragino Sans and Arial from macOS | System fonts rendered into the video. No font files distributed. |
