// paper: a few words at a time; the words still to come are quieter. Engine: /library/_shared/captions.js
import {esc, eachWord} from '/library/_shared/captions.js';
export const styles = [{id: 'paper', name: 'paper', font: 'Gochi Hand', group: {maxWords: 9, maxChars: 44, pause: .5},
  css: `.cap-paper{bottom:31.5%;font:400 7.4cqw/1.12 "Gochi Hand";color:#1c1b1a;text-wrap:balance}`,
  render: (p, t) => eachWord(p, t, (w, i, on, said) => `<span class="w"${said ? '' : ' style="color:#8b8a86"'}>${esc(w.text)}</span>`)}];
