// The contact sheet of a run of review frames: rows of small pictures, each labelled with its time.
// Every cell is an even number of pixels wide and high. In yuv420p a colour sample covers two rows and two columns, so a
// second row that starts at an odd height (300 wide gave 533) puts its last colour row one past the end of xstack's
// buffer. ffmpeg then writes the sheet and can still die of it ("double free or corruption").

/** The ffmpeg arguments that join `files` (9:16 pictures) into `to`, with one label each. `size`: how tall the labels' letters are. */
export function sheetArgs(files, labels, to, {cols = 6, width = 300, size = 20} = {}) {
  const across = Math.min(files.length, cols), w = 2 * Math.round(width / 2), h = 2 * Math.round(w * 8 / 9);
  const cells = files.map((_, i) => `[${i}:v]scale=${w}:-2,drawtext=text='${labels[i]}':fontsize=${size}:fontcolor=yellow:box=1:boxcolor=black@0.7:x=3:y=3[v${i}]`);
  const layout = files.map((_, i) => `${(i % across) * w}_${Math.floor(i / across) * h}`).join('|');
  const join = files.map((_, i) => `[v${i}]`).join('') + (files.length > 1 ? `xstack=inputs=${files.length}:layout=${layout}:fill=black` : 'null');
  return ['-v', 'error', '-y', ...files.flatMap(file => ['-i', file]), '-filter_complex', [...cells, join].join(';'), '-frames:v', '1', to];
}
