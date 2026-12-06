# طيبة · Tayyiba

A 5-minute class game for Elementary Arabic 1: Arab hospitality and food, at night in the UAE desert.
Made by Sviatoslav Gladyshev. © 2026. All rights reserved.

You fly through a desert camp between six stations: Intro, The Collection, Match the dish,
Describe it, Speed majlis and Awards. Each station has its own 3D scene, with a fire, a
Bedouin tent, camels, fennecs and gazelles.

## Run

```bash
npm install
npm run dev        # local development
npm run build      # type-check + single-file build in dist/ + Arabic spelling check
```

`dist/index.html` is one self-contained file: fonts, models and textures are inlined. It works offline;
just open it in Chrome or Safari.

## Play (presenter keys, also in the ? panel)

| Key | Action |
|---|---|
| → ← / scroll | Next / back (also next word / question) |
| 1–4 | Choose an answer |
| Space | Reveal the answer |
| G / P | Point to Team Gold / Team Pearl |
| T H E M F L | Timer, harakat, English, sound, fullscreen, low power (no 3D) |
| ? | Help panel |

## Arabic accuracy

All Arabic comes only from `src/content/words.json` and `src/content/grammar.json` (copied from the class
review sheets), or from rows in `NEW_WORDS.md` marked `approved`. `npm run check-arabic` (part of the
build) fails on any other Arabic. Round-2 items marked `pending` are never shown.

## Credits

3D models and textures are by their authors (CC BY / CC0); see [CREDITS.md](CREDITS.md).
