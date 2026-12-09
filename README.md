# سفرة · Sufra

[Play Sufra on GitHub Pages](https://sviatoslavgladyshev.github.io/tayyiba/)

Sufra (سفرة, the spread of food a host lays out for guests) is a five-minute classroom game for Elementary Arabic 1. It uses food and Arab
hospitality to review vocabulary and basic grammar. An animated 3D camera carries the class
between six stations in a UAE desert camp at night.

1. **أهلاً وسهلاً (Welcome)**: the host welcomes you to the fire.
2. **كُلوا، كُلوا! (Eat, eat!)**: inside the house, the dishes on the table, one by one, and the coffee.
3. **ماذا تأكل؟ (What do you eat?)**: the dishes again; find each one's Arabic name.
4. **من أين؟ (Where is it from?)**: countries and their food, and the endings لبناني / لبنانية.
5. **في بيتي (In my home)**: hospitality: what a host says, what a guest answers, the customs of coffee.
6. **العالم العربي (Welcome to the Arab world)**: fireworks over the desert, and a goodbye.

There is no score: it is made for anyone to discover the food and the hospitality of the
Arab world at their own pace. English glosses, Arabic vowel marks, sound and a low-power
mode can be toggled.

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
| H E M F L | Harakat, English, sound, fullscreen, low power (no 3D) |
| ? | Help panel |

## Arabic accuracy

All Arabic comes only from `src/content/words.json` and `src/content/grammar.json` (copied from the class
review sheets), or from rows in `NEW_WORDS.md` marked `approved`. `npm run check-arabic` (part of the
build) fails on any other Arabic. Round-2 items marked `pending` are never shown.

## Credits

3D models and textures are by their authors (CC BY / CC0); see [CREDITS.md](CREDITS.md).
