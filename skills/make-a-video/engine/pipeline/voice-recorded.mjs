// The user's own recording as the narration of a shot video ("voice": {"provider": "recorded"}), run by pipeline/voice.mjs:
//   node pipeline/voice.mjs <project> --from <recording> [--shot a,b] [--accept a,b] [--list]
// 1. Transcribes the recording locally (pipeline/transcribe.py) and puts its words on the sound.
// 2. Finds each line of the narration in it, as it is said ("$2,000" is "two thousand dollars"; "Cloud" for "Claude"
//    still counts). A line said more than once uses its LAST full take.
// 3. Hears a line it cannot find again on its own. Still not found, it is reported with the nearest thing heard,
//    never guessed: the user records it again, the script changes, or --accept takes it as heard.
// 4. Makes the voice track: the recording with only discarded takes, ums and long pauses taken out, levelled like a
//    talking video's voice (pipeline/level.py). Shots are places on the track; captions keep the script's spelling.
// Writes into projects/<project>/voice/:
//   voice.wav    the track
//   voice.json   each shot's place on the track, its words, and the stretches of the recording it is made of
//   src/         every recording as given (48 kHz mono), with its transcript and its levelled sound
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {basename, extname, join, relative, resolve, sep} from 'node:path';
import {root, readStoryboard} from './check.mjs';
import {levelVoice, measureLoudness, transcribe, transcriptMatchesLanguage} from './cut.mjs';
import {houseLufs, settings} from './settings.mjs';
import {languageOf} from './timeline.js';

// ---------------------------------------------------------------- words as they are said
const ONES = 'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const TENS = '- - twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const ORDINALS = {one: 'first', two: 'second', three: 'third', five: 'fifth', eight: 'eighth', nine: 'ninth', twelve: 'twelfth'};
const nth = word => ORDINALS[word] ?? (word.endsWith('y') ? word.slice(0, -1) + 'ieth' : word + 'th');
function number(n) {
  if (n < 20) return [ONES[n]];
  if (n < 100) return [TENS[Math.floor(n / 10)], ...(n % 10 ? [ONES[n % 10]] : [])];
  if (n < 1000) return [ONES[Math.floor(n / 100)], 'hundred', ...(n % 100 ? number(n % 100) : [])];
  const [size, name] = [[1e9, 'billion'], [1e6, 'million'], [1e3, 'thousand']].find(([size]) => n >= size);
  return [...number(Math.floor(n / size)), name, ...(n % size ? number(n % size) : [])];
}
/** A written word as the words it is said with, lower case, letters only: "$2,000" → two thousand dollars,
 * "ChatGPT," → chatgpt, "24/7" → twenty four seven, "3rd" → third. Punctuation alone is no word at all. */
export function said(token) {
  const text = token.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/['’‘]/g, '').replace(/(\d),(?=\d{3})/g, '$1'), out = [];
  for (const [part, digits, decimals, ordinal] of text.matchAll(/(\d+)(?:\.(\d+))?((?:st|nd|rd|th)(?!\p{L}))?|\p{L}+|[%&]/gu)) {
    if (!digits) { out.push({'%': 'percent', '&': 'and'}[part] ?? part); continue; }
    const words = digits.length > 12 ? [...digits].map(d => ONES[d]) : number(Number(digits));
    if (ordinal) words.push(nth(words.pop()));
    out.push(...words, ...(decimals ? ['point', ...[...decimals].map(d => ONES[d])] : []));
  }
  const money = /[$£€]/.exec(text);
  if (money && out.length) out.push({$: 'dollars', '£': 'pounds', '€': 'euros'}[money[0]]);
  return out;
}
// A number is never "nearly" another number, and words that sound the same are the same word to a recogniser.
const NUMBERS = new Set([...ONES, ...TENS.slice(2), 'hundred', 'thousand', 'million', 'billion'].flatMap(word => [word, nth(word)]));
const SOUNDS_LIKE = new Map(['to too two', 'for four', 'one won', 'eight ate', 'there their', 'your youre', 'here hear'].flatMap(set => set.split(' ').map(word => [word, set])));
/** How alike two words are, 0 to 1. The same word, or one that sounds the same ("two" / "to"), is 1; a plural .9; a
 * likely mishearing 1 minus the share of letters that differ (one letter in four or five, two in a longer word,
 * three from nine up: "Cloud" for "Claude"). Else 0: short words, numbers and negations must be the word itself. */
function alikeness() {
  const seen = new Map();
  return (a, b) => {
    if (a === b || (SOUNDS_LIKE.has(a) && SOUNDS_LIKE.get(a) === SOUNDS_LIKE.get(b))) return 1;
    const key = a + ' ' + b; let r = seen.get(key); if (r !== undefined) return r;
    const long = Math.max(a.length, b.length), short = Math.min(a.length, b.length);
    if (NUMBERS.has(a) || NUMBERS.has(b) || a + 'nt' === b || b + 'nt' === a) r = 0;
    else if (short >= 3 && (a + 's' === b || b + 's' === a)) r = .9;
    else {
      let row = Array.from({length: b.length + 1}, (_, i) => i);
      for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        row = next;
      }
      r = row[b.length] <= (long <= 3 ? 0 : long <= 5 ? 1 : long <= 8 ? 2 : 3) ? 1 - row[b.length] / long : 0;
    }
    seen.set(key, r); return r;
  };
}

// ---------------------------------------------------------------- reading a take against the script
// Scores of the line-up: a heard word that is the script's word counts its likeness (0.5 or more: see alikeness);
// a script word that was not said costs MISS, a heard word that is not in the line costs SKIP (so a restart inside
// a line is bridged, but a word is not fetched from far away), a different word in the same place costs SWAP.
const MISS = 1, SKIP = .25, SWAP = .75, SAME = .5, JOINED = .75;
// One script word said as two or three heard words, or the other way round ("contentskills" / "content skills").
const STEPS = {1: [1, 1], 2: [1, 2], 3: [1, 3], 4: [2, 1], 5: [3, 1]};
// Small words a take may get wrong without the line being recorded again: one in five at most, never a negation.
const SMALL = new Set('a an the and or but so of to in on at for that it is are'.split(' '));

/** Every place the line `S` (its words as said) may have been read in the heard words `H`, best first. A place is
 * {a, b: the heard words it spans, score, pairs: [{s: [from, to), h: [from, to), r}], heard: which script words were
 * heard, lead, tail: a different word said just before or after it, in place of a script word}. */
function places(S, H, alike) {
  const m = S.length, n = H.length, W = n + 1, D = new Float32Array((m + 1) * W), M = new Uint8Array((m + 1) * W);
  const run = (list, from, to) => { let s = ''; for (let i = from; i < to; i++) s += list[i]; return s; };
  const length = (list, from, to) => { let s = 0; for (let i = from; i < to; i++) s += list[i].length; return s; };
  const joined = (j, dj, k, dk) => {      // likeness of dj script words run together with dk heard words run together
    const a = length(S, j - dj, j), b = length(H, k - dk, k);
    return Math.abs(a - b) > (1 - JOINED) * Math.max(a, b) ? 0 : alike(run(S, j - dj, j), run(H, k - dk, k));
  };
  for (let j = 1; j <= m; j++) {
    D[j * W] = -j * MISS; M[j * W] = 6;
    for (let k = 1; k <= n; k++) {
      let best = D[(j - 1) * W + k] - MISS, move = 6;                                     // 6: the script word was not said
      const take = (score, as) => { if (score >= best) { best = score; move = as; } };    // later moves win a tie: a match before a skip, so the LAST copy of repeated words is the one matched
      take(D[j * W + k - 1] - SKIP, 7);                                                   // 7: a heard word that is not in the line
      for (const as of [5, 4, 3, 2]) { const [dj, dk] = STEPS[as]; if (j >= dj && k >= dk) { const r = joined(j, dj, k, dk); if (r >= JOINED) take(D[(j - dj) * W + k - dk] + dj * r, as); } }
      const r = alike(S[j - 1], H[k - 1]); take(D[(j - 1) * W + k - 1] + (r >= SAME ? r : -SWAP), 1);
      D[j * W + k] = best; M[j * W + k] = move;
    }
  }
  const trace = end => {
    let pairs = [], j = m, k = end;
    while (j > 0) {
      const as = M[j * W + k];
      if (as === 7) k--; else if (as === 6) j--;
      else { const [dj, dk] = STEPS[as]; pairs.push({s: [j - dj, j], h: [k - dk, k], r: as === 1 ? alike(S[j - 1], H[k - 1]) : joined(j, dj, k, dk)}); j -= dj; k -= dk; }
    }
    pairs.reverse();
    // A different word at either end is not part of the take: it may belong to the line before or after.
    const same = p => p.r >= SAME, first = pairs.findIndex(same), last = pairs.findLastIndex(same);
    if (first < 0) return null;
    const lead = pairs.slice(0, first), tail = pairs.slice(last + 1); pairs = pairs.slice(first, last + 1);
    const heard = new Uint8Array(m); for (const p of pairs) if (same(p)) for (let x = p.s[0]; x < p.s[1]; x++) heard[x] = 1;
    return {a: pairs[0].h[0], b: pairs.at(-1).h[1], score: D[m * W + end], pairs, heard, lead, tail};
  };
  const out = [], floor = Math.max(SAME, .2 * m);
  const ends = Array.from({length: n}, (_, i) => i + 1).filter(k => D[m * W + k] >= floor).sort((x, y) => D[m * W + y] - D[m * W + x] || y - x);
  for (const end of ends) {
    if (out.length >= 12) break;
    const place = trace(end);
    if (place && !out.some(o => place.a < o.b && o.a < place.b)) out.push(place);
  }
  return out;
}

/** Line a recording up with the script. `lines`: the narrated shots in order ({id, text}); `heard`: the recording's
 * words ({text, start, end}). `only`: the shot ids the recording is of; `accept`: shot ids to take as heard.
 * Returns {lines, unused: [{from, to, text}]}. A found line has tokens (its heard words, indexes into `heard`), first,
 * last, words (the script's words with times in the recording; null where one was not heard) and notes (a word
 * heard differently, words cut out). A line not found has heardInstead ({text, from, to} or null). */
export function readTake(lines, heard, {only = null, accept = []} = {}) {
  const alike = alikeness(), H = [], owner = [], times = [];      // H: the heard words as said; owner: which heard word each came from; times: when it was said
  heard.forEach((w, i) => { const parts = said(w.text), total = parts.reduce((n, x) => n + x.length, 0); let from = w.start;
    for (const x of parts) { const to = from + (w.end - w.start) * x.length / total; H.push(x); owner.push(i); times.push([from, to]); from = to; } });
  const all = lines.map((line, index) => {
    const written = line.text.trim().split(/\s+/), S = [], of = [];
    written.forEach((w, i) => { for (const x of said(w)) { S.push(x); of.push(i); } });
    return {...line, index, written, S, of, wanted: !only || only.includes(line.id)};
  });
  for (const line of all) {
    line.places = line.wanted && line.S.length ? places(line.S, H, alike).map(p => {
      const missed = [...p.heard].flatMap((h, x) => h ? [] : [x]);
      return {...p, ta: owner[p.a], tb: owner[p.b - 1], missed, full: missed.length <= Math.floor(line.S.length / 5) && missed.every(x => SMALL.has(line.S[x]))};
    }) : [];
  }
  // Words that make a full take of a longer line are not also a take of a shorter one ("it's free" inside "and the
  // best part: it's free").
  const whole = all.map(line => line.places.filter(p => p.full));
  for (const line of all) line.places = line.places.filter(p => !all.some((o, i) => o !== line && o.S.length > line.S.length && whole[i].some(q => q.ta <= p.ta && p.tb <= q.tb)));

  // First the read in the script's order: the most lines in full, and of those the latest takes. It needs no more
  // evidence than the order (and tells apart two shots that say the same words).
  const nodes = all.flatMap(line => line.places.filter(p => p.full).map(place => ({line, place}))).sort((x, y) => x.place.ta - y.place.ta);
  const span = Math.max(1, heard.length);
  for (const node of nodes) {
    node.best = 1000 + node.place.ta / span; node.before = null;
    for (const o of nodes) if (o.line.index < node.line.index && o.place.tb < node.place.ta && o.best + 1000 + node.place.ta / span > node.best) { node.best = o.best + 1000 + node.place.ta / span; node.before = o; }
  }
  const chosen = new Map();
  for (let node = nodes.reduce((top, o) => !top || o.best >= top.best ? o : top, null); node; node = node.before) chosen.set(node.line, node.place);
  const free = (place, line) => ![...chosen].some(([o, p]) => o !== line && place.ta <= p.tb && p.ta <= place.tb);
  // Then the LAST full take of every line, wherever it is: a second read of the script, a line read again at the end.
  // Out of the script's order a take must stand on its own: it starts where the recording, a sentence or another
  // line's take ends (or after a gap) and ends likewise. The same words inside a remark ("should I say follow for
  // more again?") are not a take.
  const stop = w => /[.!?…]["')\]]?$/.test(w.text), starts = new Set(whole.flat().map(p => p.ta)), ends = new Set(whole.flat().map(p => p.tb));
  const alone = p => (p.ta === 0 || stop(heard[p.ta - 1]) || ends.has(p.ta - 1) || heard[p.ta].start - heard[p.ta - 1].end >= .3)
    && (p.tb === heard.length - 1 || stop(heard[p.tb]) || starts.has(p.tb + 1) || heard[p.tb + 1].start - heard[p.tb].end >= .3);
  for (let round = 0, moved = true; moved && round < 4; round++) {
    moved = false;
    for (const line of all) {
      const now = chosen.get(line), later = line.places.filter(p => p.full && p !== now && (!now || p.ta > now.tb) && alone(p) && free(p, line)).sort((x, y) => y.ta - x.ta)[0];
      if (later) { chosen.set(line, later); moved = true; if (!now) line.moved = true; }
    }
  }
  // The nearest thing to a line that was not found: its best place no other line has, with the different words said at
  // its ends (in place of script words) when no other line has those either. This is what --accept takes.
  const nearest = line => {
    const place = line.places.filter(p => free(p, line)).sort((x, y) => y.score - x.score)[0]; if (!place) return null;
    const edge = pairs => pairs.every(p => ![...chosen.values()].some(c => owner[p.h[0]] <= c.tb && c.ta <= owner[p.h[1] - 1]));
    const pairs = [...(edge(place.lead) ? place.lead : []), ...place.pairs, ...(edge(place.tail) ? place.tail : [])];
    return {...place, pairs, a: pairs[0].h[0], b: pairs.at(-1).h[1], ta: owner[pairs[0].h[0]], tb: owner[pairs.at(-1).h[1] - 1]};
  };
  for (const line of all) if (!chosen.has(line) && accept.includes(line.id)) { const place = nearest(line); if (place) { chosen.set(line, place); line.accepted = true; } }

  const text = (from, to) => heard.slice(from, to + 1).map(w => w.text).join(' ');
  const used = new Uint8Array(heard.length);
  const result = all.filter(line => line.wanted).map(line => {
    const place = chosen.get(line), base = {id: line.id, index: line.index, text: line.text.trim()};
    if (!line.S.length) return {...base, found: false, silent: true, heardInstead: null};
    if (!place) { const p = nearest(line); return {...base, found: false, heardInstead: p ? {text: text(p.ta, p.tb), from: heard[p.ta].start, to: heard[p.tb].end} : null}; }
    // times: each pair's stretch of the recording, shared between its script words by their length
    const tokens = new Set(), notes = [], when = line.S.map(() => null);
    for (const p of place.pairs) {
      for (let k = p.h[0]; k < p.h[1]; k++) tokens.add(owner[k]);
      const from = times[p.h[0]][0], to = times[p.h[1] - 1][1], total = line.S.slice(...p.s).reduce((n, x) => n + x.length, 0);
      let t = from; for (let x = p.s[0]; x < p.s[1]; x++) { const next = t + (to - from) * line.S[x].length / total; when[x] = [t, next]; t = next; }
      const script = [...new Set(line.of.slice(...p.s))].map(i => line.written[i]).join(' '), spoken = text(owner[p.h[0]], owner[p.h[1] - 1]);
      if (p.r < 1) notes.push(`heard "${spoken}" for "${script}"`);
    }
    const words = line.written.map((w, i) => { const mine = line.of.flatMap((o, x) => o === i && when[x] ? [when[x]] : []);
      return {text: w, start: mine.length ? mine[0][0] : null, end: mine.length ? mine.at(-1)[1] : null}; });
    const unheard = place.missed.filter(x => !when[x]).map(x => line.written[line.of[x]]);
    if (unheard.length) notes.push(`not heard: ${[...new Set(unheard)].map(w => `"${w}"`).join(', ')}`);
    const list = [...tokens].sort((x, y) => x - y);
    for (let i = list[0]; i <= list.at(-1); i++) used[i] = 1;
    const cut = []; for (let i = list[0]; i <= list.at(-1); i++) if (!tokens.has(i)) { if (cut.length && cut.at(-1)[1] === i - 1) cut.at(-1)[1] = i; else cut.push([i, i]); }
    if (cut.length) notes.push(`cut out: ${cut.map(([x, y]) => `"${text(x, y)}"`).join(', ')}`);
    if (line.moved) notes.push('read out of order');
    const twins = only ? [] : all.filter(o => o !== line && !chosen.has(o) && o.S.join(' ') === line.S.join(' ')).map(o => o.id);
    if (twins.length) notes.push(`${twins.join(', ')} ${twins.length > 1 ? 'say' : 'says'} the same words: name the shot with --shot if this take is not for ${line.id}`);
    if (line.accepted) notes.push(`accepted as heard: "${text(list[0], list.at(-1))}"`);
    return {...base, found: true, tokens: list, first: list[0], last: list.at(-1), words, notes};
  });
  const unused = [];
  for (let i = 0; i < heard.length; i++) if (!used[i]) { if (unused.length && unused.at(-1).last === i - 1) unused.at(-1).last = i; else unused.push({first: i, last: i}); }
  return {lines: result, unused: unused.map(u => ({from: heard[u.first].start, to: heard[u.last].end, text: text(u.first, u.last)}))};
}

// ---------------------------------------------------------------- the sound: where speech starts and stops
// A line's edge comes from the sound where there is a pause (the recogniser's times can be 0.2 s out beside one). Two
// lines read one after the other meet at ONE point: the middle of the pause between them, or with no pause the
// recogniser's word boundary. The track joins them there sample for sample, so that point is never heard.
const HEAD = .1, TAIL = .2;                           // silence kept before and after a line that stands alone (start of the recording, after a discarded take)
const PAUSE_MAX = .45, PAUSE_KEEP = HEAD + TAIL;      // a pause longer than PAUSE_MAX, between or inside lines, is shortened to PAUSE_KEEP
const PAD_IN = .07, PAD_OUT = .1;                     // room left around words either side of a stretch cut out of a line (as pipeline/cut.py)
const FADE = .008, RATE = 48000;
const pcm = (file, rate, filter) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ac', '1', '-ar', String(rate), ...(filter ? ['-af', filter] : []), '-f', 'f32le', '-'], {maxBuffer: 2 ** 31 - 1});
  if (r.status !== 0 || !r.stdout?.length) throw Error(`Could not read the sound of ${file}.\n${String(r.stderr ?? r.error?.message ?? '').slice(-500)}`);
  return new Float32Array(r.stdout.buffer.slice(r.stdout.byteOffset, r.stdout.byteOffset + (r.stdout.length & ~3)));
};
/** Loudness of a recording every 10 ms (dB), and the level under which it is room tone and breaths (as pipeline/cut.py). */
export function soundOf(file) {
  const x = pcm(file, 16000, 'highpass=f=100'), n = Math.floor(x.length / 160), level = new Float32Array(n);
  for (let f = 0; f < n; f++) { let s = 0; for (let i = f * 160, e = i + 160; i < e; i++) s += x[i] * x[i]; level[f] = 20 * Math.log10(Math.sqrt(s / 160) + 1e-7); }
  const sorted = Float32Array.from(level).sort(), floor = sorted[Math.floor(n * .1)] ?? -140, peak = sorted[Math.floor(n * .98)] ?? 0;
  return {level, quiet: Math.max(floor + 8, peak - 24), seconds: n / 100};
}
/** The pause between two heard words that follow each other, [from, to] in seconds: the longest silence between them
 * (0.2 s or more, or a shorter one right at the recogniser's boundary). Run-on speech has none: from = to = that
 * boundary. The sound cannot better it: the quietest moment nearby is as often the "s" that starts the next word. */
function pauseBetween(sound, a, b) {
  const {level, quiet} = sound, frame = t => Math.max(0, Math.min(level.length, Math.round(t * 100)));
  const lo = a.start + Math.min(.12, (a.end - a.start) / 2), hi = Math.max(lo, b.end - Math.min(.12, (b.end - b.start) / 2)), edge = Math.min(hi, Math.max(lo, (a.end + b.start) / 2));
  let best = null, start = -1;
  for (let f = frame(lo), end = frame(hi); f <= end; f++) {
    const silent = f < end && level[f] < quiet;
    if (silent && start < 0) start = f;
    if (!silent && start >= 0) {
      const from = start / 100, to = f / 100, long = to - from; start = -1;
      if ((long >= .2 || (long >= .06 && from <= edge + .1 && to >= edge - .1)) && (!best || long > best[1] - best[0])) best = [from, to];
    }
  }
  return best ?? [edge, edge];
}
/** The recogniser's words, put on the sound. A restart it wrote as ONE word over the pause ("your—the") is split at
 * its dashes, each part on its own stretch of sound, so the false start can be cut away. A word it stretched over
 * the pause beside it (0.15 s or more of silence before or after its sound) is drawn in to the sound. */
export function onTheSound(heard, sound) {
  const loud = f => f < sound.level.length && sound.level[f] >= sound.quiet;
  return heard.flatMap(word => {
    const from = Math.round(word.start * 100), to = Math.round(word.end * 100);
    const parts = word.text.split(/[—–]+|…|\.{3}/).filter(part => /[\p{L}\p{N}]/u.test(part));
    if (parts.length > 1) {
      const stretches = [];      // of sound inside the word, 0.12 s of silence or more apart
      for (let f = from; f < to; f++) if (loud(f)) { if (stretches.length && f - stretches.at(-1)[1] < 12) stretches.at(-1)[1] = f + 1; else stretches.push([f, f + 1]); }
      if (stretches.length === parts.length) return parts.map((text, i) => ({text, start: stretches[i][0] / 100, end: stretches[i][1] / 100}));
    }
    let a = from, b = to; while (a < to && !loud(a)) a++; while (b > a && !loud(b - 1)) b--;
    return a < b && (a - from >= 15 || to - b >= 15) ? [{...word, start: a - from >= 15 ? a / 100 : word.start, end: to - b >= 15 ? b / 100 : word.end}] : [word];
  });
}
/** Where each found line (in the script's order) starts and stops in the recording. Adds to each: pieces ([[from, to]]
 * seconds, less what is cut out of it), duration, timed (its words from its own start), shortened (long pauses cut
 * down), and open: {start, end}, true where that edge is in running speech shared with the neighbouring line. */
export function clipsOf(found, heard, sound) {
  const START = {start: 0, end: 0}, END = {start: sound.seconds, end: sound.seconds}, long = ([from, to]) => to - from > PAUSE_MAX;
  found.forEach((line, i) => {
    const prev = found[i - 1], next = found[i + 1];
    // read straight after the line before it (and that line is the shot before it): they share the pause, and its one cut point
    const follows = prev?.index === line.index - 1 && prev.last + 1 === line.first, followed = next?.index === line.index + 1 && line.last + 1 === next.first;
    const lead = follows ? prev.trail : pauseBetween(sound, heard[line.first - 1] ?? START, heard[line.first]), trail = pauseBetween(sound, heard[line.last], heard[line.last + 1] ?? END);
    // a last syllable trails off below speech level: it is still the word (up to 0.25 s, 8 dB under the quiet line)
    for (let f = Math.round(trail[0] * 100), end = Math.min(f + 25, Math.round(trail[1] * 100) - 5); f < end && sound.level[f] > sound.quiet - 8; f++) trail[0] = (f + 1) / 100;
    const start = follows ? (long(lead) ? lead[1] - HEAD : (lead[0] + lead[1]) / 2) : Math.max(lead[1] - HEAD, lead[0]);
    const end = followed ? (long(trail) ? trail[0] + TAIL : (trail[0] + trail[1]) / 2) : Math.min(trail[0] + TAIL, trail[1]);
    const holes = []; let shortened = follows && long(lead) ? 1 : 0;
    for (let k = 1; k < line.tokens.length; k++) {
      const u = line.tokens[k - 1], v = line.tokens[k];
      if (v === u + 1) {      // a long pause inside the line
        const [from, to] = pauseBetween(sound, heard[u], heard[v]);
        if (to - from > PAUSE_MAX) { holes.push([from + TAIL, to - HEAD]); shortened++; }
      } else {                // words that are not in the script
        const left = pauseBetween(sound, heard[u], heard[u + 1]), right = pauseBetween(sound, heard[v - 1], heard[v]);
        const from = Math.min(left[0] + PAD_OUT, (left[0] + left[1]) / 2), to = Math.max(right[1] - PAD_IN, (right[0] + right[1]) / 2);
        if (to - from >= .03) holes.push([from, to]);
      }
    }
    const pieces = []; let at = start;
    for (const [from, to] of holes) { if (from - at > .01) pieces.push([at, from]); at = Math.max(at, to); }
    if (end - at > .01) pieces.push([at, end]);
    if (!pieces.length) pieces.push([Math.max(0, heard[line.first].start - HEAD), Math.min(sound.seconds, heard[line.last].end + TAIL)]);      // the sound gave no edges: the recogniser's times, with room
    const onClip = t => { let done = 0; for (const [from, to] of pieces) { if (t < from) return done; if (t <= to) return done + t - from; done += to - from; } return done; };
    const duration = pieces.reduce((sum, [from, to]) => sum + to - from, 0);
    // word times: the recogniser's, except that the first word starts and the last word ends with the sound
    const said = line.words.map(w => ({...w})), first = said.find(w => w.start !== null), last = said.findLast(w => w.start !== null);
    if (first && lead[1] < first.end - .04) first.start = Math.max(start, lead[1]);
    if (last && trail[0] > last.start + .04) last.end = Math.min(end, trail[0]);
    const timed = []; let clock = 0;
    said.forEach((w, k) => {
      const after = said.slice(k + 1).find(x => x.start !== null);      // a word that was not heard sits between its neighbours
      const from = w.start === null ? clock : Math.max(clock, onClip(w.start));
      let to = w.start === null ? (after ? Math.max(from, Math.min(from + .12, onClip(after.start))) : from) : Math.max(from, onClip(w.end));
      if (to - from < .02) to = Math.min(duration, from + .02);
      timed.push({text: w.text, start: +from.toFixed(3), end: +Math.max(from, to).toFixed(3)}); clock = to;
    });
    Object.assign(line, {trail, pieces, duration: +duration.toFixed(3), timed, shortened, open: {start: follows && lead[0] === lead[1], end: followed && trail[0] === trail[1]}});
  });
  return found;
}

// ---------------------------------------------------------------- the voice track
/** The sound of a recording as the track is made from it: every phrase levelled, then the whole at the house level (as
 * a talking video's voice). Kept beside the recording (voice/src/<name>.levelled.wav), so that the track can be put
 * together again when another recording replaces a line. Returns its samples. */
function levelled(dir, take, target) {
  const src = join(dir, 'src'), file = join(src, `${take.name}.levelled.wav`), rough = join(src, '.levelled.wav');
  if (!existsSync(file)) {
    levelVoice(join(dir, take.file), join(src, `${take.name}.words.json`), rough, target, src);
    const trim = Math.max(-3, Math.min(3, target - Number(measureLoudness(rough).input_i)));
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', rough, '-ac', '1', '-ar', String(RATE), '-af', `volume=${trim.toFixed(2)}dB,alimiter=limit=${(10 ** (-2.5 / 20)).toFixed(4)}:attack=3:release=60:level=false`, '-c:a', 'pcm_s16le', file], {encoding: 'utf8'});
    rmSync(rough, {force: true});
    if (r.status !== 0) throw Error(`Could not level ${take.file}.\n${(r.stderr || '').slice(-500)}`);
  }
  return pcm(file, RATE);
}
/** The narration as ONE track (voice/voice.wav): every line's stretches of its recording, in the script's order.
 * Stretches that follow each other in a recording are joined sample for sample; any other join gets a short fade
 * either side. Gives each shot its place on the track (start, duration) and keeps `runsOn` only where it still holds. */
function assemble(project, index, lines, target) {
  const dir = voiceDir(project), sounds = new Map(), MS = RATE / 1000, grid = t => Math.round(t * 1000) * MS, parts = [], fade = Math.round(FADE * RATE);
  for (const [id, shot] of Object.entries(index.shots)) if (!shot.pieces) delete index.shots[id];      // a clip from before there was a track
  const on = lines.filter(l => index.shots[l.id]?.text === l.text);
  let at = 0, last = null;
  on.forEach((line, i) => {
    const shot = index.shots[line.id], begin = at; let runsIn = false;
    if (!sounds.has(shot.take)) sounds.set(shot.take, levelled(dir, index.takes.find(t => t.name === shot.take), target));
    const samples = sounds.get(shot.take);
    shot.pieces.forEach(([from, to], n) => {
      const a = Math.min(samples.length, grid(from)), b = Math.min(samples.length, grid(to)); if (b <= a) return;
      const x = samples.slice(a, b), joined = last?.take === shot.take && last.end === a;
      if (!joined) {
        const tail = parts.at(-1); for (let k = 0, n = Math.min(fade, (tail?.length ?? 0) >> 1); k < n; k++) tail[tail.length - 1 - k] *= k / n;
        for (let k = 0, n = Math.min(fade, x.length >> 1); k < n; k++) x[k] *= k / n;
      }
      if (n === 0) runsIn = joined;
      parts.push(x); last = {take: shot.take, end: b}; at += x.length;
    });
    const duration = (at - begin) / RATE;
    Object.assign(shot, {start: begin / RATE, duration, words: shot.words.map(w => ({...w, start: Math.min(w.start, duration), end: Math.min(w.end, duration)}))});
    const before = index.shots[on[i - 1]?.id]; if (before?.runsOn && !runsIn) delete before.runsOn;      // the line it ran on into has been replaced
  });
  if (index.shots[on.at(-1)?.id]?.runsOn) delete index.shots[on.at(-1).id].runsOn;
  const end = parts.at(-1); for (let k = 0, n = Math.min(fade, (end?.length ?? 0) >> 1); k < n; k++) end[end.length - 1 - k] *= k / n;
  const out = Buffer.alloc(44 + at * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + at * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16); out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22);
  out.writeUInt32LE(RATE, 24); out.writeUInt32LE(RATE * 2, 28); out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(at * 2, 40);
  let o = 44; for (const x of parts) for (const v of x) { out.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32768))), o); o += 2; }      // * 32768: the levelled recording's own 16-bit samples, unchanged
  writeFileSync(join(dir, 'voice.wav'), out);
  index.track = {file: 'voice.wav', duration: at / RATE};
}

// ---------------------------------------------------------------- the project's files
const voiceDir = project => join(root, 'projects', project, 'voice');
const readIndex = project => { const file = join(voiceDir(project), 'voice.json'); return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null; };
const narrated = storyboard => (storyboard.shots ?? []).map(s => ({id: s.id, text: (s.narration ?? '').trim()})).filter(l => l.text.split(/\s+/).some(w => said(w).length));      // "…" or an emoji says nothing: no clip
/** The narrated shots whose words are not on the voice track, or are there for other words. */
export function staleShots(project, storyboard = readStoryboard(project), index = readIndex(project)) {
  const dir = voiceDir(project), shots = index?.provider && index.provider !== 'recorded' ? {} : index?.shots ?? {};      // clips of a synthetic voice are not the recording
  const track = index?.track && existsSync(join(dir, index.track.file));
  // current: the line's words have a place on the track (or, in a voice.json made another way, a clip of their own)
  return narrated(storyboard).filter(({id, text}) => { const s = shots[id];
    return !(s?.text === text && Array.isArray(s.words) && typeof s.duration === 'number' && (index.track ? track && typeof s.start === 'number' : typeof s.file === 'string' && existsSync(join(dir, s.file)))); }).map(s => s.id);
}
/** `npm run voice <project>` on a recorded project: nothing is made, it only checks that every line is on the track. */
export function checkRecorded(project) {
  const storyboard = readStoryboard(project), missing = staleShots(project, storyboard), takes = readIndex(project)?.takes ?? [];
  if (missing.length) throw Error(`Recorded narration is missing or out of date for: ${missing.join(', ')} (projects/${project}/voice/voice.json).
The video is made from the user's recording. Ask them to record ${missing.length === 1 ? 'that line' : 'those lines'} (one recording, in the script's order), then:
  npm run voice ${project} -- --from <the recording>${takes.length ? `\nIf only the split into shots or the spelling changed, cut what was recorded again${takes.length > 1 ? ', oldest first' : ''}:${takes.map(t => `\n  npm run voice ${project} -- --from projects/${project}/voice/${t.file}`).join('')}` : ''}`);
  console.log(`Recorded narration covers all ${narrated(storyboard).length} narrated shots (voice/voice.json).`);
}

/** A second hearing: a recogniser drops or mishears words in a long recording that it gets right hearing that stretch
 * alone. A line not found is heard again, twice at most: where it should be (between the lines found around it),
 * then around its nearest take. Found, its words replace the old ones in the transcript. Returns how many it found. */
function hearAgain(reading, heard, seconds, sound, wordsFile, dir, flags, language) {
  const data = JSON.parse(readFileSync(wordsFile, 'utf8')), tried = data.heardAgain ?? [], span = join(dir, '.span.wav'), out = join(dir, '.span.json'), again = new Map();
  let words = data.words, fixed = 0;
  const found = reading.lines.filter(l => l.found);
  const hear = (from, to) => {      // the words of one stretch heard alone, on the recording's clock
    const stretch = `${from.toFixed(1)}-${to.toFixed(1)}`;
    if (!again.has(stretch)) {
      again.set(stretch, null);
      if (spawnSync('ffmpeg', ['-v', 'error', '-y', '-ss', String(from), '-to', String(to), '-i', sound, '-ac', '1', '-ar', '16000', span]).status === 0) try {
        transcribe(span, out, {flags, quiet: true, language});
        again.set(stretch, JSON.parse(readFileSync(out, 'utf8')).words.map(w => ({...w, start: +(w.start + from).toFixed(3), end: +(w.end + from).toFixed(3)})));
      } catch { /* not heard: the line stays not found */ }
    }
    return again.get(stretch);
  };
  for (const line of reading.lines.filter(l => !l.found && !l.silent)) {
    const before = found.findLast(l => l.index < line.index), after = found.find(l => l.index > line.index), near = line.heardInstead;
    const gap = [before ? heard[before.last].end : 0, after ? heard[after.first].start : seconds];
    const stretches = [...(gap[1] - gap[0] >= .3 && gap[1] - gap[0] <= 60 ? [[gap[0] - .5, gap[1] + .5]] : []), ...(near ? [[near.from - 1, near.to + 1]] : [])].map(([from, to]) => [Math.max(0, from), Math.min(seconds, to)]);
    for (const [from, to] of stretches) {
      const key = `${from.toFixed(1)}-${to.toFixed(1)} ${line.text}`;
      if (tried.includes(key)) continue; tried.push(key);
      const fresh = hear(from, to), [hit] = fresh ? readTake([line], fresh).lines : [];
      if (!hit?.found) continue;
      const a = fresh[hit.first].start, b = fresh[hit.last].end, middle = w => (w.start + w.end) / 2;
      words = [...words.filter(w => middle(w) < a || middle(w) > b), ...fresh.slice(hit.first, hit.last + 1)].sort((x, y) => x.start - y.start); fixed++; break;
    }
  }
  for (const f of [span, out]) if (existsSync(f)) rmSync(f);
  if (tried.length > (data.heardAgain ?? []).length) writeFileSync(wordsFile, JSON.stringify({...data, heardAgain: tried, words}, null, 1) + '\n');
  return fixed;
}

/** The script's own names, as a spelling hint for the recogniser: words written with a capital that does not just
 * start a sentence ("Claude Code", "ChatGPT"). Never the whole script: a recogniser given the script hears the script. */
function namesIn(lines) {
  const names = new Set();
  for (const {text} of lines) text.split(/\s+/).forEach((written, i, all) => {
    const word = written.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
    const opens = i === 0 || /[.!?…:]["')\]]?$/.test(all[i - 1]);
    if (word.length > 1 && !/^I(['’]|$)/.test(word) && (/\p{Lu}/u.test(word.slice(1)) || (/^\p{Lu}/u.test(word) && !opens))) names.add(word);
  });
  return [...names].slice(0, 40).join(', ');
}

const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
/** Make the voice track from a recording of the script (any audio or video file). `only`: the shot ids it is a
 * recording of (default: every narrated shot in it); `accept`: shot ids to take as heard; `list`: print the plan,
 * write nothing. Returns {found, lost, missing: narrated shots still not on the track, ok}. */
export function cutTake(project, recording, {only = null, accept = [], list = false} = {}) {
  const storyboard = readStoryboard(project), lines = narrated(storyboard), dir = voiceDir(project), src = join(dir, 'src');
  const language = languageOf(storyboard, settings());
  if (storyboard.footage) throw Error('A talking video brings its own voice: its recording is cut with `npm run cut`, not `npm run voice`.');
  if (storyboard.voice?.provider && storyboard.voice.provider !== 'recorded') throw Error(`This storyboard asks for the "${storyboard.voice.provider}" voice. To narrate it with a recording, set "voice": {"provider": "recorded"} in the storyboard first.`);
  if (!lines.length) throw Error('No shot of this storyboard has narration to line the recording up with.');
  const unknown = [...(only ?? []), ...accept].filter(id => !lines.some(l => l.id === id));
  if (unknown.length) throw Error(`No narrated shot called ${unknown.join(', ')}. The narrated shots are: ${lines.map(l => l.id).join(', ')}.`);
  const source = resolve(recording);
  if (!existsSync(source)) throw Error(`No such recording: ${recording}`);
  mkdirSync(src, {recursive: true});

  // The take, kept in the project as plain sound (voice/src/<name>.wav, 48 kHz mono) with its transcript beside it,
  // so the same take can be cut again when the script's shots change. A recording is known by its size and its first 16 MB.
  const previous = readIndex(project), index = previous?.provider === 'recorded' && previous.track ? previous : {provider: 'recorded', shots: {}, ...(previous?.provider === 'recorded' && previous.takes ? {takes: previous.takes} : {})};
  const takes = index.takes ?? [], inside = source.startsWith(src + sep) && extname(source) === '.wav' ? relative(dir, source).split(sep).join('/') : null;
  const head = Buffer.alloc(Math.min(statSync(source).size, 1 << 24)), fd = openSync(source, 'r'); readSync(fd, head, 0, head.length, 0); closeSync(fd);
  const sha1 = createHash('sha1').update(String(statSync(source).size)).update(head).digest('hex');
  const heardBefore = name => { try { return JSON.parse(readFileSync(join(src, `${name}.words.json`), 'utf8')).sha1 === sha1; } catch { return false; } };
  let take = takes.find(t => inside ? t.file === inside : t.sha1 === sha1);
  if (!take) {
    const slug = (inside ? basename(source, '.wav') : basename(source, extname(source))).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'take';
    let name = slug; for (let n = 2; !inside && !heardBefore(name) && (takes.some(t => t.name === name) || existsSync(join(src, `${name}.wav`))); n++) name = `${slug}-${n}`;
    take = {name, file: `src/${name}.wav`, from: basename(source), sha1};
  }
  const sound = join(dir, take.file), wordsFile = join(src, `${take.name}.words.json`);
  if (!existsSync(sound)) {
    // first_pts=0: a video's sound often starts a little after its picture; pad that so times are the file's times
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', source, '-vn', '-ac', '1', '-ar', String(RATE), '-af', 'aresample=async=1:first_pts=0', '-c:a', 'pcm_s16le', sound], {encoding: 'utf8'});
    if (r.status !== 0) throw Error(`Could not read the sound of ${recording}.\n${(r.stderr || '').slice(-500)}`);
  }
  // --clean: the recogniser's "write down every um" prompt makes it invent words on a recording of a few seconds
  const names = namesIn(lines), flags = ['--clean', ...(names ? ['--names', names] : [])];
  if (!transcriptMatchesLanguage(wordsFile, language)) { transcribe(sound, wordsFile, {flags, language}); writeFileSync(wordsFile, JSON.stringify({...JSON.parse(readFileSync(wordsFile, 'utf8')), sha1}, null, 1) + '\n'); }
  const level = soundOf(sound);
  let transcript = JSON.parse(readFileSync(wordsFile, 'utf8')), heard = onTheSound(transcript.words ?? [], level);
  if (!heard.length) throw Error(`No speech was heard in ${recording}.`);

  let reading = readTake(lines, heard, {only, accept}), again = 0;
  for (let round = 0, fixed; round < 2 && (fixed = hearAgain(reading, heard, level.seconds, sound, wordsFile, src, flags, language)); round++) {
    again += fixed; transcript = JSON.parse(readFileSync(wordsFile, 'utf8')); heard = onTheSound(transcript.words, level); reading = readTake(lines, heard, {only, accept});
  }
  // Cutting an older recording again (after the shots changed, or with --accept) leaves alone the lines a later
  // recording has since replaced, unless --shot names them.
  const age = name => takes.findIndex(t => t.name === name), mine = age(take.name);
  const newer = l => { const now = index.shots[l.id]; return mine >= 0 && !only?.includes(l.id) && now?.text === l.text && now.pieces && age(now.take) > mine; };
  const kept = reading.lines.filter(l => l.found && newer(l)), found = clipsOf(reading.lines.filter(l => l.found && !newer(l)), heard, level);
  const lost = reading.lines.filter(l => !l.found && !l.silent);

  console.log(`${take.from}: ${clock(transcript.duration ?? level.seconds)}, ${heard.length} words heard${again ? ` (${again} line(s) found on a second hearing)` : ''}${only ? ` · read as a recording of ${only.join(', ')}` : ''}\n`);
  // A line that runs long for its words may hold a stumble the recogniser did not write down: worth a listen.
  const pace = l => l.text.replace(/[^\p{L}\p{N}]/gu, '').length / l.duration, usual = found.map(pace).sort((x, y) => x - y)[found.length >> 1];
  for (const l of found) if (found.length >= 4 && pace(l) < .6 * usual) l.notes.push(`slow for its words (${l.duration.toFixed(1)} s): listen for a stumble`);
  const current = l => index.shots[l.id]?.text === l.text;      // the line is already on the track, from an earlier recording
  const wide = Math.max(...reading.lines.map(l => l.id.length)), absent = lost.filter(l => !l.heardInstead && (only || !current(l)));
  for (const l of reading.lines) {
    const hit = found.find(f => f.id === l.id);
    if (hit) console.log(`  ✓ ${l.id.padEnd(wide)}  ${clock(hit.pieces[0][0]).padStart(7)}  ${hit.duration.toFixed(2).padStart(5)}s  ${l.text}${hit.notes.map(n => `\n      ${' '.repeat(wide)}· ${n}`).join('')}`);
    else if (kept.includes(l)) console.log(`  = ${l.id.padEnd(wide)}  kept from the later recording "${index.shots[l.id].take}"   ${l.text}`);
    else if (l.heardInstead) console.log(`  ✗ ${l.id.padEnd(wide)}  not found   ${l.text}\n      ${' '.repeat(wide)}· nearest, at ${clock(l.heardInstead.from)}: "${l.heardInstead.text}"${current(l) ? ' (its earlier take is kept)' : ''}`);
  }
  if (absent.length && !only) console.log(`  – not in this recording: ${absent.map(l => l.id).join(', ')}`);
  const pauses = found.reduce((n, l) => n + l.shortened, 0);
  if (pauses) console.log(`\n${pauses} pause(s) longer than ${PAUSE_MAX} s shortened to ${PAUSE_KEEP.toFixed(1)} s.`);
  if (reading.unused.length) console.log(`${pauses ? '' : '\n'}Not used (${reading.unused.length} stretch${reading.unused.length === 1 ? '' : 'es'}): ${reading.unused.slice(0, 8).map(u => `${clock(u.from)} "${u.text.length > 60 ? u.text.slice(0, 57) + '…' : u.text}"`).join(' · ')}${reading.unused.length > 8 ? ' · …' : ''}`);

  if (!list && found.length) {
    for (const l of found) index.shots[l.id] = {text: l.text, timing: 'aligned', take: take.name, pieces: l.pieces.map(piece => piece.map(t => +t.toFixed(3))), ...(l.open.end ? {runsOn: true} : {}), words: l.timed};
    const entry = {...take, duration: transcript.duration ?? level.seconds, transcriber: transcript.transcriber, cut: new Date().toISOString()};
    index.takes = mine >= 0 ? takes.map(t => t.name === take.name ? entry : t) : [...takes, entry];      // in the order they were first given: a later one wins
    assemble(project, index, lines, storyboard.voiceLufs ?? houseLufs());
    delete index.pauses;
    writeFileSync(join(dir, 'voice.json'), JSON.stringify(index, null, 1) + '\n');
  }
  const missing = list ? [] : staleShots(project, storyboard, index);
  console.log(`\n${list ? `Would take ${found.length} line(s) from this recording; nothing written (--list).` : `Took ${found.length} line(s) from this recording${index.track ? `: projects/${project}/voice/${index.track.file} is ${index.track.duration.toFixed(1)} s of narration` : ''}.`}`);
  const near = lost.filter(l => l.heardInstead), gone = only ? absent : [];
  if (near.length) console.log(`Not found: ${near.map(l => l.id).join(', ')}. Compare each with what was heard. Other words were said: ask the user to record that line again (a recording of just those lines will do; same command), or change the narration to what they said. The words were said and the recogniser misheard them: add  --accept ${near.map(l => l.id).join(',')}`);
  if (gone.length) console.log(`Not in this recording: ${gone.map(l => l.id).join(', ')}.`);
  if (missing.length) console.log(`Still not on the track: ${missing.join(', ')}.`);
  else if (!list) console.log('Every narrated shot has its words on the track.');
  return {found: found.map(l => l.id), lost: lost.map(l => l.id), missing, ok: !missing.length && !(only && lost.length)};
}
