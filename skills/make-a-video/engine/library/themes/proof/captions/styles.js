// proof: a few words at a time; the words still to come are quieter. Engine: /library/_shared/captions.js
import {esc, eachWord} from '/library/_shared/captions.js';
export const styles = [{id: 'proof', name: 'proof', font: 'TikTok Sans', group: {maxWords: 4, maxChars: 22, pause: .5},
  css: `.cap-proof{bottom:24.37%;font:500 4.815cqw/1.15 "TikTok Sans";color:#fff;text-shadow:0 0 .3cqw rgba(0,0,0,.9),0 .2cqw .7cqw rgba(0,0,0,.75),0 .3cqw 2cqw rgba(0,0,0,.55);text-wrap:balance}`,
  render: (p, t) => eachWord(p, t, (w, i, on, said) => `<span class="w"${said ? '' : ' style="color:#fff"'}>${esc(i === p.words.length - 1 ? w.text.replace(/[.,]$/, '') : w.text)}</span>`)}];
