// Caption engine, shared by every theme. A theme's captions/styles.js exports `styles`;
// each style is a pure function of (phrase, time) -> HTML, so it can be
// previewed live, scrubbed, or rendered frame by frame. Sizes use cqw (percent of the
// video width), so the same style works on a small card and on a 1080-wide frame.
// Words are [{text, start, end}] in seconds, e.g. straight from a Whisper transcript.
// A word may also carry `shotEnd` (seconds): phrases then never run across a cut; `breakBefore` (a new
// phrase starts at this word), `solo` (the word is a phrase on its own) and `emph` (an emphasis level a style may draw).

export const esc = s => s.replace(/[&<>"]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;'}[c]));
export const bare = s => s.replace(/[,.…]+$/, '');
export const clamp = x => Math.max(0, Math.min(1, x));
export const back = x => { x = clamp(x); return 1 + 2.70158 * Math.pow(x - 1, 3) + 1.70158 * Math.pow(x - 1, 2); };

/** Group words into short phrases: break on long pauses, sentence ends, or size limits. */
export function phrases(words, {maxWords = 4, maxChars = 20, pause = .3} = {}) {
  const out = [];
  let current = [];
  const flush = () => { if (current.length) { out.push({start: current[0].start, end: current.at(-1).end, words: current}); current = []; } };
  for (const word of words) {
    const prev = current.at(-1), chars = current.reduce((n, w) => n + w.text.length + 1, 0);
    if (prev && (prev.solo || word.solo || word.breakBefore || prev.shotEnd !== word.shotEnd || current.length >= maxWords || chars + word.text.length > maxChars || word.start - prev.end > pause || /[.!?…]$/.test(prev.text))) flush();
    current.push(word);
  }
  flush();
  // No leftovers: when a sentence spills one or two words into the next phrase, share the words out evenly.
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1], b = out[i], z = a.words.at(-1), n = b.words[0];
    if (b.words.length > 2 || a.words.length < b.words.length + 2 || z.solo || n.solo || n.breakBefore || z.shotEnd !== n.shotEnd || n.start - z.end > pause || /[.!?…]$/.test(z.text)) continue;
    const all = [...a.words, ...b.words], cut = Math.ceil(all.length / 2), left = all.slice(0, cut), right = all.slice(cut), size = l => l.reduce((k, w) => k + w.text.length + 1, -1);
    if (size(right) > maxChars) continue;
    out[i - 1] = {start: left[0].start, end: left.at(-1).end, words: left}; out[i] = {start: right[0].start, end: right.at(-1).end, words: right};
  }
  // Hold each phrase until the next one starts (or a short beat after its last word).
  out.forEach((p, i) => { p.end = Math.min(out[i + 1]?.start ?? Infinity, p.end + .6, p.words.at(-1).shotEnd ?? Infinity); });
  return out;
}

/** Index of the word being spoken at t; a word stays active until the next one starts. */
export const activeIndex = (phrase, t) => { let idx = -1; phrase.words.forEach((w, i) => { if (t >= w.start) idx = i; }); return idx; };
export const eachWord = (phrase, t, fn) => { const active = activeIndex(phrase, t); return phrase.words.map((w, i) => fn(w, i, i === active, i <= active)).join(' '); };

const base = `.cap{position:absolute;left:6%;right:6%;text-align:center;pointer-events:none;transform:translateY(50%)}
.cap-host{container-type:inline-size}`;

/** Capitals in Greek drop their accents, and the browser does that for text marked as Greek, with one exception: the
 *  word "ή" (or) keeps its accent. A style that draws each letter in an element of its own makes every ή look like that
 *  word, so ΣΗΜΕΡΑ came out as ΣΉΜΕΡΑ. A lone ή drawn in capitals with other letters right beside it (no space between)
 *  is a letter of a longer word, and is drawn without its accent here. A style may draw a word twice, one copy on
 *  the other; ή beside nothing but ή is still the word.
 *  Only what is drawn changes. The accent stays in the text as a mark of its own that is not drawn (η and U+0301 are
 *  the same letter as ή), because the quality check reads the caption's text and compares it with the words said. */
function greekCapitals(box) {
  // What is written right beside a node on one side, up to the first space: text, and elements that hold one letter.
  const beside = (node, side) => {
    let found = '';
    for (let next = node[side]; next; next = next[side]) {
      if (next.nodeType === 3) {
        const part = (side === 'previousSibling' ? /\S+$/ : /^\S+/).exec(next.data)?.[0] ?? '';
        found += part;
        if (part.length < next.data.length) break;
      } else if ([...next.textContent].length === 1) found += next.textContent;
      else break;
    }
    return found;
  };
  const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT), inWords = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.data !== 'ή' && node.data !== 'Ή') continue;
    const from = node.previousSibling || node.nextSibling || node.parentElement === box ? node : node.parentElement;
    const rest = beside(from, 'previousSibling') + beside(from, 'nextSibling');
    if (/[^ήΉ]/.test(rest) && getComputedStyle(node.parentElement).textTransform === 'uppercase') inWords.push(node);
  }
  for (const node of inWords) {
    const accent = document.createElement('cap-accent');
    accent.textContent = '\u0301'; accent.style.cssText = 'font-size:0;letter-spacing:0;visibility:hidden';
    node.data = node.data === 'Ή' ? 'Η' : 'η'; node.after(accent);
  }
}

/** Mount a caption overlay in `el` (which should cover the video). `style` is one entry of a theme's styles. Returns {seek(t)}. */
export function mountCaptions(el, style, words) {
  if (!style) throw Error('Unknown caption style');
  const ensure = (id, css) => { if (!document.getElementById(id)) { const tag = document.createElement('style'); tag.id = id; tag.textContent = css; document.head.append(tag); } };
  ensure('cap-base', base); ensure('cap-css-' + style.id, style.css);
  el.classList.add('cap-host');
  const box = document.createElement('div'); box.className = `cap cap-${style.id}`; el.append(box);
  // Greek words are marked as Greek, so that capitals drop their accents as Greek is written (ΑΤΟΝΙΑ, not ΑΤΟΝΊΑ).
  if (words?.some(w => /[\u0370-\u03ff\u1f00-\u1fff]/.test(w.text))) box.lang = 'el';
  const list = phrases(words, style.group);
  let shown = null;
  return {
    box,
    /** The phrase on screen at t (or undefined): lets the footage player keep one placement per phrase. */
    phraseAt: t => list.find(p => t >= p.start && t < p.end),
    seek(t) {
      const phrase = list.find(p => t >= p.start && t < p.end);
      const html = phrase ? style.render(phrase, t) : '';
      if (html !== shown) { box.innerHTML = html; shown = html; if (box.lang === 'el') greekCapitals(box); }
      // A word alone never breaks inside itself (a style that draws each letter as its own box lets the browser break
      // between letters): a long one stays on one line, and the player fits it into the app safe zone.
      const wrap = phrase?.words.length === 1 ? 'nowrap' : '';
      if (box.style.whiteSpace !== wrap) box.style.whiteSpace = wrap;
    },
  };
}
