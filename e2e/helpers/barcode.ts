import fs from "node:fs";

// A fake camera for the ID scanner: a Y4M video (the raw format Chrome's fake capture device reads)
// of a Code 39 barcode, like the one on an HSE student ID. Chrome plays it in a loop as the camera
// with --use-file-for-fake-video-capture.

// Code 39 patterns, 9 elements each (bar, space, bar, ...): n = narrow, w = wide.
const CODE39: Record<string, string> = {
  "0": "nnnwwnwnn",
  "1": "wnnwnnnnw",
  "2": "nnwwnnnnw",
  "3": "wnwwnnnnn",
  "4": "nnnwwnnnw",
  "5": "wnnwwnnnn",
  "6": "nnwwwnnnn",
  "7": "nnnwnnwnw",
  "8": "wnnwnnwnn",
  "9": "nnwwnnwnn",
  "*": "nwnnwnwnn",
};

const WIDTH = 640;
const HEIGHT = 480;
const NARROW = 4;
const WIDE = NARROW * 3;
const BLACK = 16;
const WHITE = 235;

/** One row of pixels (luma) with the barcode for `digits` centered on it. */
function barcodeRow(digits: string): Uint8Array {
  const row = new Uint8Array(WIDTH).fill(WHITE);
  const modules: { black: boolean; width: number }[] = [];
  for (const ch of `*${digits}*`) {
    const pattern = CODE39[ch];
    if (!pattern) throw new Error(`Code 39 here only has digits, not ${ch}`);
    [...pattern].forEach((p, i) => modules.push({ black: i % 2 === 0, width: p === "w" ? WIDE : NARROW }));
    modules.push({ black: false, width: NARROW }); // gap between characters
  }
  const total = modules.reduce((sum, m) => sum + m.width, 0);
  if (total > WIDTH - 40) throw new Error("Barcode too wide for the frame");
  let x = Math.floor((WIDTH - total) / 2);
  for (const m of modules) {
    if (m.black) row.fill(BLACK, x, x + m.width);
    x += m.width;
  }
  return row;
}

/** Writes a short looping Y4M video of a Code 39 barcode for `digits` and returns its path. */
export function writeBarcodeVideo(digits: string, path: string): string {
  const row = barcodeRow(digits);
  const y = new Uint8Array(WIDTH * HEIGHT).fill(WHITE);
  // Bars across the middle half of the frame
  for (let r = HEIGHT / 4; r < (HEIGHT * 3) / 4; r++) y.set(row, r * WIDTH);
  const chroma = new Uint8Array((WIDTH / 2) * (HEIGHT / 2)).fill(128);
  const frame = Buffer.concat([Buffer.from("FRAME\n"), y, chroma, chroma]);
  const header = Buffer.from(`YUV4MPEG2 W${WIDTH} H${HEIGHT} F10:1 Ip A1:1 C420jpeg\n`);
  fs.writeFileSync(path, Buffer.concat([header, ...Array(10).fill(frame)]));
  return path;
}
