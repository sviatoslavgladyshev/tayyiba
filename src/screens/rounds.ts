// The game's content. Every Arabic string comes from words.json / grammar.json (by id);
// pending (unapproved) sentences are never used.
import { word, choiceItems, tileItems, sentence, collection } from '../content';
import { foodImage } from '../content/food-images';
import { ar, en } from '../ui/ar';
import { quiz, shuffle, type Question } from './quiz';

const numeral = (n: number) => String.fromCharCode(0x0660 + n);
const foods = collection.filter((w) => w.category === 'food' && foodImage(w.id));
const plain = (s: string) => s.replace(/^the /, '').replace(/ \/.*$/, '');

// ── ٢ Match the dish: a photo → pick the Arabic; then a matching board ──
const R1 = ['food-hummus', 'food-fish', 'food-coffee'];
const R1_PAIRS = ['food-tabbouleh', 'food-soup', 'food-meat', 'food-mango-juice'];
export const round1 = quiz({
  id: 'round1', label: 'Match the dish', glyph: numeral(2), hint: 'Which word is it?',
  about: 'Look at the dish and find its Arabic name. Then match four dishes to their words.',
  questions: () => {
    const qs: Question[] = R1.map((id, n): Question => {
      const w = word(id);
      const others = shuffle(foods.filter((f) => f.id !== id), 11 + n).slice(0, 3);
      const opts = shuffle([w, ...others], 3 + n * 5);
      return {
        kind: 'pick', image: foodImage(id),
        prompt: () => [en(`What is this called?`, 'p', 'pop__prompt-en')],
        options: opts.map((o) => ({ node: () => ar(o.arabic, 'span', 'ans__ar'), correct: o.id === id })),
        after: () => [en(plain(w.english), 'p', 'pop__gloss')],
      };
    });
    qs.push({ kind: 'pairs', items: R1_PAIRS.map((id) => { const w = word(id); return { id, image: foodImage(id)!, arabic: w.arabic, english: w.english }; }) });
    return qs;
  },
});

// ── ٣ Describe it: drag the right form into the gap, then build a sentence ──
const R2_GAPS = ['r2-aunt', 'r2-uncle', 'r2-homework', 'r2-coffee-def'];
const R2_TILES = 't-cousin';
export const round2 = quiz({
  id: 'round2', label: 'Describe it', glyph: numeral(3), hint: 'Fill the gap · build the sentence',
  about: 'Drag the right form into the sentence: he or she, al- or not. Then build a sentence word by word.',
  questions: () => {
    const qs: Question[] = R2_GAPS.map((id) => choiceItems.find((c) => c.id === id)).filter((c) => !!c).map((c) => {
      const [before, after = ''] = c.prompt.split('___');
      return { kind: 'gap', before, after, options: c.options, answer: c.answer, english: c.english };
    });
    const t = tileItems.find((x) => x.id === R2_TILES && x.status === 'exact');
    if (t) qs.push({ kind: 'tiles', english: sentence(t.sentence).english, tiles: t.tiles });
    return qs;
  },
});

// ── ٤ Speed majlis: swipe true / false, 8 seconds each ──
const R3: [string, boolean, string?][] = [
  ['food-meat', true],
  ['food-chicken', false, 'food-fish'],
  ['food-sweets', true],
  ['food-vegetables', false, 'food-fruit'],
  ['food-salad', true],
  ['adj-small-f', false, 'adj-big-f'],
];
export const round3 = quiz({
  id: 'round3', label: 'Speed majlis', glyph: numeral(4), hint: 'True or false?', seconds: 8,
  about: 'Eight seconds a card. Swipe right if it is true, left if it is false.',
  questions: () => R3.map(([id, truth, lie]): Question => {
    const w = word(id);
    return {
      kind: 'swipe', image: foodImage(truth ? id : lie!), arabic: w.arabic, // the photo shows the claim, not the answer
      claim: `means “${plain((truth ? w : word(lie!)).english)}”`, truth,
      after: truth ? undefined : `It means “${plain(w.english)}”.`,
    };
  }),
});
