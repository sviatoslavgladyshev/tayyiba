// The game's content. Every Arabic string comes from words.json / grammar.json (by id);
// pending (unapproved) sentences are never used.
import { word, words, choiceItems, tileItems, sentence, collection, type Word } from '../content';
import { ar, en } from '../ui/ar';
import { quiz, shuffle, type Question } from './quiz';

const h = (tag: string, cls = '', text = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const numeral = (n: number) => String.fromCharCode(0x0660 + n);

const foods = collection.filter((w) => w.category === 'food');

// ── ٢ Match the dish: English → choose the Arabic word ──
const R1 = ['food-hummus', 'food-fish', 'food-coffee', 'food-salad', 'food-sweets'];
export const round1 = quiz({
  id: 'round1', label: 'Match the dish', glyph: numeral(2), hint: 'Which word is it?',
  questions: () => R1.map((id, n): Question => {
    const w = word(id);
    const others = shuffle(foods.filter((f) => f.id !== id), 11 + n).slice(0, 2);
    const opts = shuffle([w, ...others], 3 + n * 5);
    return {
      kind: 'choice',
      prompt: () => [en(w.english.replace(/^the /, ''), 'p', 'q__en')],
      options: opts.map((o) => ({ node: () => ar(o.arabic, 'span', 'opt__ar'), correct: o.id === id })),
    };
  }),
});

// ── ٣ Describe it: choose the right form, then build a sentence ──
const R2_CHOICE = ['r2-aunt', 'r2-uncle', 'r2-homework', 'r2-coffee-def'];
const R2_TILES = 't-cousin';
export const round2 = quiz({
  id: 'round2', label: 'Describe it', glyph: numeral(3), hint: 'Fill the gap · build the sentence',
  questions: () => {
    const qs: Question[] = R2_CHOICE.map((id) => choiceItems.find((c) => c.id === id)).filter((c) => !!c).map((c) => ({
      kind: 'choice',
      prompt: () => [ar(c.prompt, 'p', 'q__ar'), en(c.english, 'p', 'q__gloss')],
      options: c.options.map((op) => ({ node: () => ar(op, 'span', 'opt__ar'), correct: op === c.answer })),
    }));
    const t = tileItems.find((x) => x.id === R2_TILES && x.status === 'exact');
    if (t) {
      const s = sentence(t.sentence);
      qs.push({
        kind: 'tiles',
        prompt: () => [en(s.english, 'p', 'q__en')],
        tiles: t.tiles.map((tile) => () => ar(tile, 'span', 'tile__ar')),
      });
    }
    return qs;
  },
});

// ── ٤ Speed majlis: true or false, 8 seconds each ──
const R3: [string, boolean, string?][] = [
  ['food-meat', true],
  ['food-chicken', false, 'food-fish'],
  ['adj-excellent', true],
  ['food-vegetables', false, 'food-fruit'],
  ['place-restaurant', true],
  ['adj-small-f', false, 'adj-big-f'],
];
export const round3 = quiz({
  id: 'round3', label: 'Speed majlis', glyph: numeral(4), hint: 'True or false?', seconds: 8,
  questions: () => R3.map(([id, truth, lie]): Question => {
    const w = word(id);
    const gloss = (truth ? w : word(lie!)).english;
    return {
      kind: 'choice',
      prompt: () => [ar(w.arabic, 'p', 'q__ar q__ar--big'), en(`= ${gloss}`, 'p', 'q__en')],
      options: [
        { node: () => h('span', 'opt__tf', 'True'), correct: truth },
        { node: () => h('span', 'opt__tf', 'False'), correct: !truth },
      ],
      after: truth ? undefined : () => [en(`${w.english}`, 'p', 'q__gloss')],
    };
  }),
});

/** For the new-words slide: the food words of the game, with their gender/number. */
export const vocab: Word[] = collection;
export { words };
