// Where a quoted passage sits in a captured source (npm run clip): the words of a screenshot, each with its box in
// picture pixels, and a quote, give one box per line of text the quote runs over. Pure, so the capture tool (Node) and the
// source-clip piece (the browser) find the same boxes.

const norm = s => String(s ?? '').toLowerCase().normalize('NFKD').replace(/[‘’“”'"`]/g, '').replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * @param words [{text, x, y, width, height}] in reading order (the sidecar's `words`)
 * @param quote the passage, as written on the page (case, quotes and punctuation are ignored)
 * @returns [{x, y, width, height}] one box per line, or [] when the passage is not on the page
 */
export function quoteMarks(words, quote) {
  const want = String(quote ?? '').split(/\s+/).map(norm).filter(Boolean), have = (words ?? []).map(w => norm(w.text));
  if (!want.length) return [];
  let start = -1;
  for (let i = 0; i + want.length <= have.length && start < 0; i++) {
    let k = 0, j = i;
    while (k < want.length && j < have.length) { if (!have[j]) { j++; continue; } if (have[j] !== want[k]) break; k++; j++; }      // words of punctuation only are skipped
    if (k === want.length) start = i;
  }
  if (start < 0) return [];
  const lines = []; let k = 0;
  for (let j = start; k < want.length && j < words.length; j++) {
    if (!have[j]) continue; k++;
    const w = words[j], last = lines.at(-1);
    if (last && Math.abs((w.y + w.height / 2) - (last.y + last.height / 2)) < Math.max(w.height, last.height) * .6) {      // same line of text
      const x0 = Math.min(last.x, w.x), y0 = Math.min(last.y, w.y), x1 = Math.max(last.x + last.width, w.x + w.width), y1 = Math.max(last.y + last.height, w.y + w.height);
      Object.assign(last, {x: x0, y: y0, width: x1 - x0, height: y1 - y0});
    } else lines.push({x: w.x, y: w.y, width: w.width, height: w.height});
  }
  return lines.map(l => ({x: Math.round(l.x), y: Math.round(l.y), width: Math.round(l.width), height: Math.round(l.height)}));
}
