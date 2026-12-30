// proof: a few words at a time; the words still to come are quieter. Engine: /library/_shared/captions.js
import {esc, eachWord} from '/library/_shared/captions.js';
export const styles = [{id: 'proof', name: 'proof', font: 'Archivo', group: {maxWords: 4, maxChars: 22, pause: .5},
  css: `.cap-proof{bottom:23%;font:800 6.4cqw/1.12 Archivo;letter-spacing:-.01em;color:#fff;-webkit-text-stroke:.95cqw #0b0b0c;paint-order:stroke fill;text-wrap:balance}`,
  render: (p, t) => eachWord(p, t, (w, i, on, said) => `<span class="w"${said ? '' : ' style="color:#fff"'}>${esc(w.text)}</span>`)}];
