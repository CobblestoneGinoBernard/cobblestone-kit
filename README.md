# cobblestone-kit

The code behind the Minecraft videos of the YouTube channel [Cobblestone](https://www.youtube.com/@CobblestoneOfficial). It draws Minecraft scenes in a browser with three.js and turns them into finished videos with sound: normal, Shorts and 360.

**Minecraft's textures, models, sounds and music are not included.** You need your own copy of the game to use this.

## What you need
- Node.js, Python 3 with numpy, ffmpeg and Google Chrome
- Minecraft: Java Edition (made with version 26.3)

## Minecraft files
Take these from your own copy of the game. They are for your own use: don't share them. `.gitignore` keeps them out of this repository.

| Put it here | What it is |
| --- | --- |
| `cobblestone-kit/x/assets/minecraft/` | The folder `assets/minecraft` from inside the game's `.jar` file (a jar opens like a zip) |
| `cobblestone-kit/snd/` | The game's sounds as `.ogg`, in one folder, with `_` instead of `/` in the name: `dig/wood1.ogg` becomes `dig_wood1.ogg`. The game keeps them in `assets/objects` under coded names; `assets/indexes` lists the real ones |
| `cobblestone-kit/skin.png` | The player's skin, 64 x 64 |
| `music/` | Only for scenes with music: `.mp3` files with the names that the scene uses |

Then run this. It must end with `ALL GOOD`:

```bash
bash cobblestone-kit/setup.sh
```

## Make a video
Run these from `cobblestone-kit/`.

```bash
node engine/make.mjs scene-formats 360 ../videos/test.mp4
```

Use `short` (1080 x 1920), `wide` (1920 x 1080) or `360` (5760 x 2880, with the label YouTube needs). Put `PREVIEW=1` in front for a quick, small version.

To look at single pictures, written to `work/f0.jpg` and on:

```bash
FORMAT=360 node engine/render.mjs scene-formats stills 0,1.5,3
```

To check that movement is smooth and the crosshair is in the right place:

```bash
FORMAT=360 node engine/check.mjs scene-formats
```

## Scenes
| File in `engine/` | What it is |
| --- | --- |
| `scene-formats.js` | Five seconds that work in every format. Start new scenes from this one |
| `scene-approved.js` | Running, fighting, building and mining (Short only) |
| `scene-world.js` | Mobs, night, caves, water, lava and captions (Short only) |
| `scene-old-dog.js` | A whole 360 story, with music |

## The engine
| File in `engine/` | What it does |
| --- | --- |
| `mc.js` | Blocks, items, the player and the game's physics |
| `land.js` | Light, day and night, caves, water and lava |
| `mobs.js`, `life.js` | Mobs, and how they and the player move |
| `village.js`, `places.js` | Ready-made places |
| `captions.js`, `chat.js` | Text in the game's font |
| `format.js` | The three video formats |
| `render.mjs`, `mix.py`, `make.mjs` | Pictures, sound and the finished file |
| `pc.mjs` | Finds Chrome, ffmpeg and Python. Set `CHROME`, `FFMPEG_DIR` or `PYTHON` if it can't |

`thumbnails/` makes thumbnails: `node thumbnails/make.mjs old-dog`.

## Made by others
- `tools/spatialmedia` is Google's Spatial Media Metadata Injector (Apache License 2.0, see its `LICENSE`).
- The fonts League Spartan and Barlow Condensed use the SIL Open Font License (see `thumbnails/fonts/`).

Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.
