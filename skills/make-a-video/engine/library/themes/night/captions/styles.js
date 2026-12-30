// night: a few words at a time; the words still to come are quieter. Engine: /library/_shared/captions.js
import {esc, eachWord} from '/library/_shared/captions.js';
export const styles = [{id: 'night', name: 'night', font: 'Archivo', group: {maxWords: 9, maxChars: 44, pause: .5},
  css: `.cap-night{bottom:31.5%;font:750 6.3cqw/1.16 Archivo;letter-spacing:-.01em;color:#fff;text-wrap:balance}`,
  render: (p, t) => eachWord(p, t, (w, i, on, said) => `<span class="w"${said ? '' : ' style="color:#8c90a0"'}>${esc(w.text)}</span>`)}];
