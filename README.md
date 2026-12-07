# طيبة · Tayyiba

[Play Tayyiba on GitHub Pages](https://sviatoslavgladyshev.github.io/tayyiba/)

Tayyiba is a five-minute classroom game for Elementary Arabic 1. It uses food and Arab
hospitality to review vocabulary and basic grammar. An animated 3D camera carries the class
between six stations in a UAE desert camp at night.

1. **Intro** sets the scene and introduces the game.
2. **The Collection** lets students browse Arabic vocabulary with English glosses.
3. **Match the dish** asks students to pair food photos with their Arabic names.
4. **Describe it** practices grammar through fill-in-the-blank questions and sentence building.
5. **Speed majlis** gives students eight seconds per true-or-false card.
6. **Awards** shows the final scores for Team Gold and Team Pearl.

The presenter leads the game from one screen, awards points, and can toggle English glosses,
Arabic vowel marks, sound, and a low-power mode.

Made by Sviatoslav Gladyshev. © 2026. All rights reserved.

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
