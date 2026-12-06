#!/usr/bin/env node
// Fails if any Arabic word in the game's code or build is not one of:
//   - a word/phrase in src/content/words.json
//   - a sentence or example in src/content/grammar.json
//   - an APPROVED row in NEW_WORDS.md
// Also rejects look-alike Persian letters and presentation-form characters.
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const NFC = (s) => s.normalize('NFC');

// Arabic letters + harakat. Punctuation (، ؛ ؟) and Arabic-Indic digits are separators.
const TOKEN = /[ء-غف-يً-ْٰٱ]+/g;
const FORBIDDEN = /[یھکـﭐ-﷿ﹰ-﻿]/;

const allowed = new Set();
const addText = (s) => { for (const t of NFC(s).match(TOKEN) ?? []) allowed.add(t); };

const problems = [];

// ---- approved sources ----
const words = JSON.parse(readFileSync(join(root, 'src/content/words.json'), 'utf8'));
for (const w of words.words) {
  if (FORBIDDEN.test(w.arabic)) problems.push(`words.json ${w.id}: non-standard character in "${w.arabic}"`);
  if (w.arabic !== NFC(w.arabic)) problems.push(`words.json ${w.id}: not NFC-normalized`);
  addText(w.arabic);
  addText(w.source.context); // copied from the sheets too
}
const grammar = JSON.parse(readFileSync(join(root, 'src/content/grammar.json'), 'utf8'));
for (const s of grammar.sentences) addText(s.arabic);
for (const g of grammar.grammar) for (const e of g.examples) addText(e.arabic);
// Round items are built from the words above; pending ones are checked token by token too.

const md = readFileSync(join(root, 'NEW_WORDS.md'), 'utf8');
let approvedCount = 0;
for (const line of md.split('\n')) {
  const cells = line.split('|').map((c) => c.trim());
  if (cells.length >= 6 && cells[4].toLowerCase() === 'approved') { addText(cells[1]); approvedCount++; }
}

// ---- files to scan ----
const SCAN_EXT = new Set(['.ts', '.js', '.mjs', '.html', '.css', '.json']);
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (SCAN_EXT.has(extname(name))) files.push(p);
  }
};
walk(join(root, 'src'));
files.push(join(root, 'index.html'));
if (existsSync(join(root, 'dist'))) walk(join(root, 'dist'));

// Minifiers may write Arabic as \uXXXX escapes: decode those before scanning.
const unescape = (s) => s.replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)));

let scanned = 0;
for (const f of files) {
  if (!existsSync(f)) continue;
  const rel = relative(root, f);
  const isContent = rel === 'src/content/words.json' || rel === 'src/content/grammar.json';
  const lines = unescape(readFileSync(f, 'utf8')).split('\n');
  lines.forEach((line, i) => {
    if (FORBIDDEN.test(line)) problems.push(`${rel}:${i + 1}: non-standard Arabic character`);
    if (isContent) return; // the sources themselves were checked above
    for (const t of NFC(line).match(TOKEN) ?? []) {
      if (!/[\u0621-\u064A]/.test(t)) continue; // harakat-only (e.g. the regex that strips harakat)
      scanned++;
      if (!allowed.has(t)) problems.push(`${rel}:${i + 1}: "${t}" is not in words.json, grammar.json or approved NEW_WORDS.md`);
    }
  });
}

// Round templates in grammar.json: every token must be a known word
for (const it of grammar.rounds.round2_choice) {
  for (const s of [it.prompt, ...it.options]) for (const t of NFC(s).match(TOKEN) ?? []) {
    if (!allowed.has(t)) problems.push(`grammar.json round item ${it.id}: "${t}" unknown`);
  }
}

const uniq = [...new Set(problems)];
if (uniq.length) {
  console.error(`✗ check-arabic: ${uniq.length} problem(s)\n` + uniq.map((p) => '  ' + p).join('\n'));
  process.exit(1);
}
console.log(`✓ check-arabic: ${allowed.size} approved tokens (${approvedCount} approved from NEW_WORDS.md), ` +
  `${scanned} Arabic tokens scanned in ${files.length} files — all OK`);
