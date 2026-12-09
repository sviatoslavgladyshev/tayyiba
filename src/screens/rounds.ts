// The game's tasks, steps ٢ to ٤. Arabic comes from words.json / grammar.json (by id), or from
// the approved rows of NEW_WORDS.md (`npm run check-arabic` checks every word).
//   ٢ ماذا تأكل؟  the dishes of step ١ again: what is each one called?
//   ٣ من أين؟     countries and their food: Lebanese or Lebanese (f.), Emirati, Egyptian…
//   ٤ في بيتي     hospitality: what a host says, what a guest answers, the customs of coffee
import { word, sentence, collection } from '../content';
import { foodImage } from '../content/food-images';
import { ar, en } from '../ui/ar';
import { quiz, shuffle, type Question } from './quiz';

const numeral = (n: number) => String.fromCharCode(0x0660 + n);
const foods = collection.filter((w) => w.category === 'food' && foodImage(w.id));
const plain = (s: string) => s.replace(/^the /, '').replace(/ \/.*$/, '');

/** A prompt in English with Arabic inside it: the parts alternate, English, Arabic, English… */
const mixed = (...parts: string[]) => {
  const p = document.createElement('p');
  p.className = 'pop__prompt-en';
  parts.forEach((t, k) => t && p.append(k % 2 ? ar(t, 'span', 'pop__inline-ar') : document.createTextNode(t)));
  return p;
};
const arOpt = (t: string) => () => ar(t, 'span', 'ans__ar');
const enOpt = (t: string) => () => en(t, 'span', 'ans__en');
/** A choice task: the options are given right answer first, and shuffled. */
const pick = (seed: number, prompt: () => HTMLElement[], right: () => HTMLElement, wrong: (() => HTMLElement)[], image?: string, after?: string): Question => ({
  kind: 'pick', image, prompt,
  options: shuffle([{ node: right, correct: true }, ...wrong.map((node) => ({ node, correct: false }))], seed),
  after: after ? () => [en(after, 'p', 'pop__gloss')] : undefined,
});

// ── ٢ ماذا تأكل؟ What do you eat? The dishes of the table in step ١ ──
const R1 = ['food-hummus', 'food-fish', 'food-coffee', 'food-sweets'];
const R1_PAIRS = ['food-tabbouleh', 'food-soup', 'food-meat', 'food-mango-juice'];
export const round1 = quiz({
  id: 'round1', label: 'ماذا تأكل؟', en: 'What do you eat?', glyph: numeral(2), hint: 'What is it called?',
  about: 'The dishes from the table in step one: look at each one and find its Arabic name. Then match four more.',
  questions: () => {
    const qs: Question[] = R1.map((id, n): Question => {
      const w = word(id);
      const others = shuffle(foods.filter((f) => f.id !== id), 11 + n).slice(0, 3);
      return pick(3 + n * 5, () => [en('What is this called?', 'p', 'pop__prompt-en')], arOpt(w.arabic), others.map((o) => arOpt(o.arabic)), foodImage(id), plain(w.english));
    });
    qs.push({ kind: 'pairs', items: R1_PAIRS.map((id) => { const w = word(id); return { id, image: foodImage(id)!, arabic: w.arabic, english: w.english }; }) });
    return qs;
  },
});

// ── ٣ من أين؟ Where is it from? Countries and their food ──
const nis = (id: string) => word(id).arabic;
export const round2 = quiz({
  id: 'round2', label: 'من أين؟', en: 'Where is it from?', glyph: numeral(3), hint: 'Countries and their food',
  about: 'Tabbouleh from Lebanon, gahwa from the Emirates, koshari from Egypt. Say where each one is from, and mind the ending: لبناني or لبنانية.',
  questions: () => {
    const tab = word('food-tabbouleh').arabic, hum = word('food-hummus').arabic;
    const lebF = nis('nis-lebanese-f'), lebM = nis('nis-lebanese-m');
    const qs: Question[] = [
      // tabbouleh is feminine: لبنانية; hummus is masculine: لبناني
      { kind: 'gap', before: `${tab} `, after: '.', options: [lebM, lebF], answer: lebF, english: 'Tabbouleh is Lebanese.' },
      { kind: 'gap', before: `${hum} `, after: '.', options: [lebF, lebM], answer: lebM, english: 'Hummus is Lebanese.' },
      pick(21, () => [mixed('Gahwa, ', word('food-coffee').arabic, ', is poured for every guest in the Emirates. Which word means “Emirati”?')],
        arOpt(nis('nis-emirati')), [arOpt(lebM), arOpt(nis('nis-egyptian-m')), arOpt(nis('nis-sudanese-m'))], foodImage('food-coffee'),
        'Gahwa with dates is the first welcome in an Emirati home.'),
      pick(22, () => [en('Koshari (rice, lentils and pasta) is the best-loved dish of Egypt. Which word means “Egyptian”?', 'p', 'pop__prompt-en')],
        arOpt(nis('nis-egyptian-m')), [arOpt(nis('nis-syrian')), arOpt(nis('nis-emirati')), arOpt(lebM)]),
      pick(23, () => [en('Kisra, a thin bread, is eaten every day in Sudan. She is from Sudan: she is…', 'p', 'pop__prompt-en')],
        arOpt(nis('nis-sudanese-f')), [arOpt(nis('nis-sudanese-m')), arOpt(nis('nis-egyptian-f')), arOpt(lebF)],
        undefined, 'A woman: سودانية, with tā’ marbūṭa at the end.'),
    ];
    const s = sentence('s-abudhabi');
    qs.push({ kind: 'tiles', english: s.english, tiles: s.arabic.split(' ') });
    return qs;
  },
});

// ── ٤ في بيتي In my home: hospitality ──
export const round3 = quiz({
  id: 'round3', label: 'في بيتي', en: 'In my home', glyph: numeral(4), hint: 'Hospitality',
  about: 'How a host welcomes a guest, and how a guest answers: the words, and the customs of coffee and the meal.',
  questions: () => [
    pick(31, () => [en('A guest arrives at the door. What does the host say first?', 'p', 'pop__prompt-en')],
      arOpt('أهلاً وسهلاً'), [arOpt('مع السلامة'), arOpt('شكراً'), arOpt('كُلوا، كُلوا!')], undefined,
      'Welcome! Literally: you are among family, on easy ground.'),
    pick(32, () => [mixed('The host says ', 'أهلاً وسهلاً', '. What do you answer?')],
      arOpt('شكراً'), [arOpt('مع السلامة'), arOpt('تفضّلوا')], undefined, 'Thank you.'),
    pick(33, () => [mixed('The host opens the door wide: ', 'تفضّلوا', '! What does it mean?')],
      enOpt('Come in, please'), [enOpt('Goodbye'), enOpt('Thank you'), enOpt('Eat!')]),
    { kind: 'swipe', image: foodImage('food-coffee'), arabic: word('food-coffee').arabic, truth: false,
      claim: 'A good host fills the finjan to the top.',
      after: 'Only about a third: a full cup can mean “drink it and go”.' },
    { kind: 'swipe', arabic: 'شكراً', truth: true,
      claim: 'To say “no more coffee, thank you”, you gently shake the empty cup.' },
    pick(34, () => [mixed('At the meal the host keeps saying: ', 'كُلوا، كُلوا!', ' It means…')],
      enOpt('Eat, eat!'), [enOpt('Come in!'), enOpt('Goodbye!'), enOpt('Excellent!')], undefined,
      'The host does not sit back until every guest has eaten.'),
    pick(35, () => [en('The meal is over. What does the guest say to the host?', 'p', 'pop__prompt-en')],
      arOpt('شكراً، سفرة دايمة'), [arOpt('أهلاً وسهلاً'), arOpt('كُلوا، كُلوا!')], undefined,
      'Thank you, may your table always be full.'),
    { kind: 'swipe', arabic: 'مع السلامة', truth: true,
      claim: 'When you leave, you say مع السلامة: go safely, goodbye.' },
  ],
});
