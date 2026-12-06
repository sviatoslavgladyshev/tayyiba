// The ONLY place Arabic enters the app: words.json and grammar.json.
// Never type Arabic in code — look it up here by id.
import wordsFile from './words.json';
import grammarFile from './grammar.json';

export interface Word {
  id: string;
  arabic: string;
  english: string;
  transliteration: string | null;
  category: string;
  gender: 'm' | 'f' | null;
  number: 'sg' | 'pl' | null;
  pair: string | null;
  plural: string | null;
  inGame: boolean;
  image: string | null;
  audio: string;
  note?: string;
}

export interface Sentence { id: string; arabic: string; english: string; kind: string }

export interface ChoiceItem {
  id: string; prompt: string; options: string[]; answer: string;
  english: string; grammar: string; status: 'exact' | 'approved' | 'pending'; note?: string;
}

export interface TileItem { id: string; sentence: string; tiles: string[]; status: string }

export const words = wordsFile.words as unknown as Word[];
const byId = new Map(words.map((w) => [w.id, w]));

export function word(id: string): Word {
  const w = byId.get(id);
  if (!w) throw new Error(`Unknown word id "${id}" — add it to src/content/words.json`);
  return w;
}

export const sentences = grammarFile.sentences as Sentence[];
export function sentence(id: string): Sentence {
  const s = sentences.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown sentence id "${id}"`);
  return s;
}

export const grammarPoints = grammarFile.grammar;

/** Round items the game may use: exact copies from the sheets, or ones you approved. */
export const choiceItems = (grammarFile.rounds.round2_choice as ChoiceItem[]).filter((i) => i.status !== 'pending');
export const tileItems = grammarFile.rounds.round2_tiles as TileItem[];

export const introSentence = sentence(grammarFile.introLine);

export const collection = words.filter((w) => w.inGame && w.category === 'food' || w.id === 'place-restaurant');

/** Remove harakat (for the H toggle). Removing marks never creates new spellings. */
export const stripHarakat = (s: string) => s.replace(/[ً-ْٰ]/g, '');
