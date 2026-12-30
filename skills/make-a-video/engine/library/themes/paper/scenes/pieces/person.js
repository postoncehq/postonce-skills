import {page, person, pictures, thing, write, times, list, stroke, box, group, span, wrap, NOTE} from '../../kit.js';
// The character reacts: "pose" is one pose or a list, "at" when each starts. "holds" is what they made or have; "says" goes in a bubble.
export const meta = {duration: 4};
export const defaults = {pose: 'stand', dur: 3};
export async function mount(el, p) {
  p = {...defaults, ...p}; const sizes = await pictures(p.holds?.img), {g, color, alive} = page(el, p), poses = list(p.pose), at = [0, ...times(p.at, poses.length - 1, p.dur, .5)];
  const has = p.holds != null, me = person(g, has ? 350 : 540, 900, p.says ? 1.45 : 1.75, color), it = has ? thing(g, 760, 720, 300, p.holds, sizes, {c: color}) : null;
  let b = null, bt = 0;
  if (p.says) { b = group(g, 560, 360); bt = list(p.saysAt)[0] ?? .1; const n = write(b, 0, 0, p.says, {size: 92, room: 760, lines: 2}), two = wrap(p.says, 760, 92, '"Gochi Hand"', 400, 2).length > 1, hh = two ? 250 : 170; n.remove(); stroke(b, box(-430, -hh / 2, 860, hh, 40) + ` M-120 ${hh / 2} L-150 ${hh / 2 + 80} L-50 ${hh / 2}`, {fill: '#fff'}).draw(1); b.append(n); }
  return {seek(t) { alive(t); me.go(t, poses.map((x, i) => [at[i], x]), p.prop); it?.show(t, list(p.holdsAt)[0] ?? -1, Math.sin(t * 2) * 2); b?.show(t, bt); }};
}
