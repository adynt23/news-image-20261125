import * as fs from "node:fs";
import * as path from "node:path";
import * as zlib from "node:zlib";

// Deterministic poster generator for Wednesday 25 November 2026.
// Pure Node standard library. No network, no clock, no randomness.
// Writes a 1024x1024 RGB PNG named entry.png.

const W = 1024;
const H = 1024;

type RGB = [number, number, number];

const BG: RGB = [11, 21, 38];
const PANEL: RGB = [22, 38, 63];
const PANEL_EDGE: RGB = [52, 78, 116];
const WHITE: RGB = [255, 255, 255];
const SUB: RGB = [216, 226, 240];
const GOLD: RGB = [255, 200, 87];

const pixels = new Uint8Array(W * H * 3);

function setPx(x: number, y: number, c: RGB): void {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  pixels[i] = c[0];
  pixels[i + 1] = c[1];
  pixels[i + 2] = c[2];
}

function fillRect(x: number, y: number, w: number, h: number, c: RGB): void {
  for (let yy = y; yy < y + h; yy++) {
    for (let xx = x; xx < x + w; xx++) setPx(xx, yy, c);
  }
}

function strokeRect(x: number, y: number, w: number, h: number, t: number, c: RGB): void {
  fillRect(x, y, w, t, c);
  fillRect(x, y + h - t, w, t, c);
  fillRect(x, y, t, h, c);
  fillRect(x + w - t, y, t, h, c);
}

function fillCircle(cx: number, cy: number, r: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy <= r * r) setPx(x, y, c);
    }
  }
}

function ring(cx: number, cy: number, r: number, t: number, c: RGB): void {
  for (let y = cy - r; y <= cy + r; y++) {
    for (let x = cx - r; x <= cx + r; x++) {
      const d = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (d <= r && d >= r - t) setPx(x, y, c);
    }
  }
}

function thickLine(x0: number, y0: number, x1: number, y1: number, t: number, c: RGB): void {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + ((x1 - x0) * s) / steps);
    const y = Math.round(y0 + ((y1 - y0) * s) / steps);
    fillRect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
  }
}

function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB): void {
  const minX = Math.min(x0, x1, x2);
  const maxX = Math.max(x0, x1, x2);
  const minY = Math.min(y0, y1, y2);
  const maxY = Math.max(y0, y1, y2);
  const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
  if (area === 0) return;
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const w0 = (x1 - x) * (y2 - y) - (y1 - y) * (x2 - x);
      const w1 = (x2 - x) * (y0 - y) - (y2 - y) * (x0 - x);
      const w2 = (x0 - x) * (y1 - y) - (y0 - y) * (x1 - x);
      const inside = area > 0 ? w0 >= 0 && w1 >= 0 && w2 >= 0 : w0 <= 0 && w1 <= 0 && w2 <= 0;
      if (inside) setPx(x, y, c);
    }
  }
}

// 5x7 bitmap font. Each glyph: 7 rows, 5 bits per row (MSB = left).
const FONT: Record<string, number[]> = {
  "A": [14, 17, 17, 31, 17, 17, 17],
  "B": [30, 17, 17, 30, 17, 17, 30],
  "C": [14, 17, 16, 16, 16, 17, 14],
  "D": [28, 18, 17, 17, 17, 18, 28],
  "E": [31, 16, 16, 30, 16, 16, 31],
  "F": [31, 16, 16, 30, 16, 16, 16],
  "G": [14, 17, 16, 23, 17, 17, 15],
  "H": [17, 17, 17, 31, 17, 17, 17],
  "I": [14, 4, 4, 4, 4, 4, 14],
  "J": [7, 2, 2, 2, 2, 18, 12],
  "K": [17, 18, 20, 24, 20, 18, 17],
  "L": [16, 16, 16, 16, 16, 16, 31],
  "M": [17, 27, 21, 21, 17, 17, 17],
  "N": [17, 25, 21, 19, 17, 17, 17],
  "O": [14, 17, 17, 17, 17, 17, 14],
  "P": [30, 17, 17, 30, 16, 16, 16],
  "Q": [14, 17, 17, 17, 21, 18, 13],
  "R": [30, 17, 17, 30, 20, 18, 17],
  "S": [15, 16, 16, 14, 1, 1, 30],
  "T": [31, 4, 4, 4, 4, 4, 4],
  "U": [17, 17, 17, 17, 17, 17, 14],
  "V": [17, 17, 17, 17, 17, 10, 4],
  "W": [17, 17, 17, 21, 21, 21, 10],
  "X": [17, 10, 4, 4, 4, 10, 17],
  "Y": [17, 10, 4, 4, 4, 4, 4],
  "Z": [31, 1, 2, 4, 8, 16, 31],
  "0": [14, 17, 19, 21, 25, 17, 14],
  "1": [4, 12, 4, 4, 4, 4, 14],
  "2": [14, 17, 1, 6, 8, 16, 31],
  "3": [31, 2, 4, 2, 1, 17, 14],
  "4": [2, 6, 10, 18, 31, 2, 2],
  "5": [31, 16, 30, 1, 1, 17, 14],
  "6": [6, 8, 16, 30, 17, 17, 14],
  "7": [31, 1, 2, 4, 8, 8, 8],
  "8": [14, 17, 17, 14, 17, 17, 14],
  "9": [14, 17, 17, 15, 1, 2, 12],
  " ": [0, 0, 0, 0, 0, 0, 0],
  "-": [0, 0, 0, 14, 0, 0, 0],
  ":": [0, 4, 4, 0, 4, 4, 0],
  ".": [0, 0, 0, 0, 0, 6, 6],
  ",": [0, 0, 0, 0, 6, 4, 8],
  "'": [4, 4, 8, 0, 0, 0, 0],
  "%": [25, 26, 2, 4, 8, 11, 19],
  "/": [1, 2, 2, 4, 8, 8, 16],
  "+": [0, 4, 4, 14, 4, 4, 0],
  "(": [2, 4, 8, 8, 8, 4, 2],
  ")": [8, 4, 2, 2, 2, 4, 8],
  "!": [4, 4, 4, 4, 4, 0, 4],
  "?": [14, 17, 1, 6, 4, 0, 4],
};

function glyph(ch: string): number[] {
  const g = FONT[ch];
  if (g) return g;
  return FONT["?"];
}

function textWidth(s: string, scale: number): number {
  if (s.length === 0) return 0;
  return s.length * 6 * scale - scale;
}

function drawText(s: string, x: number, y: number, scale: number, c: RGB): void {
  let cx = x;
  for (const ch of s) {
    const g = glyph(ch);
    for (let row = 0; row < 7; row++) {
      const bits = g[row];
      for (let col = 0; col < 5; col++) {
        if ((bits >> (4 - col)) & 1) {
          fillRect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}

function drawCentered(s: string, cx: number, y: number, scale: number, c: RGB): void {
  drawText(s, Math.round(cx - textWidth(s, scale) / 2), y, scale, c);
}

function wrap(s: string, scale: number, maxW: number): string[] {
  const words = s.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur === "" ? w : cur + " " + w;
    if (textWidth(next, scale) <= maxW || cur === "") cur = next;
    else {
      lines.push(cur);
      cur = w;
    }
  }
  if (cur !== "") lines.push(cur);
  return lines;
}

function icon(kind: string, cx: number, cy: number, c: RGB): void {
  if (kind === "ship") {
    fillRect(cx - 22, cy + 2, 44, 8, c);
    tri(cx - 22, cy + 2, cx - 14, cy + 14, cx + 22, cy + 14, c);
    fillRect(cx - 4, cy - 14, 8, 16, c);
    thickLine(cx - 26, cy + 20, cx - 10, cy + 16, 3, c);
    thickLine(cx - 10, cy + 16, cx + 6, cy + 20, 3, c);
    thickLine(cx + 6, cy + 20, cx + 26, cy + 16, 3, c);
  } else if (kind === "flame") {
    fillRect(cx - 18, cy - 2, 10, 22, c);
    fillRect(cx + 2, cy - 10, 10, 30, c);
    tri(cx + 7, cy - 26, cx + 1, cy - 10, cx + 13, cy - 10, [255, 140, 60]);
    fillCircle(cx + 7, cy - 16, 4, [255, 210, 90]);
  } else if (kind === "target") {
    ring(cx, cy, 20, 4, c);
    ring(cx, cy, 11, 4, c);
    fillCircle(cx, cy, 4, c);
  } else if (kind === "jet") {
    // top-view fighter: nose, fuselage, swept wings, tail fins
    tri(cx - 4, cy - 6, cx, cy - 22, cx + 4, cy - 6, c);
    fillRect(cx - 4, cy - 6, 8, 24, c);
    tri(cx - 4, cy + 2, cx - 20, cy + 14, cx - 4, cy + 14, c);
    tri(cx + 4, cy + 2, cx + 20, cy + 14, cx + 4, cy + 14, c);
    tri(cx - 4, cy + 14, cx - 10, cy + 20, cx - 4, cy + 20, c);
    tri(cx + 4, cy + 14, cx + 10, cy + 20, cx + 4, cy + 20, c);
    fillCircle(cx, cy - 8, 2, BG);
  } else if (kind === "drone") {
    fillRect(cx - 6, cy - 5, 12, 10, c);
    thickLine(cx - 6, cy - 5, cx - 20, cy - 16, 3, c);
    thickLine(cx + 6, cy - 5, cx + 20, cy - 16, 3, c);
    thickLine(cx - 6, cy + 5, cx - 20, cy + 16, 3, c);
    thickLine(cx + 6, cy + 5, cx + 20, cy + 16, 3, c);
    fillCircle(cx - 21, cy - 17, 5, c);
    fillCircle(cx + 21, cy - 17, 5, c);
    fillCircle(cx - 21, cy + 17, 5, c);
    fillCircle(cx + 21, cy + 17, 5, c);
  } else if (kind === "house") {
    tri(cx - 22, cy - 2, cx, cy - 20, cx + 22, cy - 2, c);
    fillRect(cx - 15, cy - 2, 30, 20, c);
    fillRect(cx - 4, cy + 6, 8, 12, BG);
  } else if (kind === "globe") {
    ring(cx, cy, 20, 3, c);
    thickLine(cx - 20, cy, cx + 20, cy, 3, c);
    thickLine(cx - 14, cy - 12, cx + 14, cy - 12, 3, c);
    thickLine(cx - 14, cy + 12, cx + 14, cy + 12, 3, c);
    thickLine(cx, cy - 20, cx, cy + 20, 3, c);
  } else if (kind === "treaty") {
    ring(cx - 10, cy, 14, 4, c);
    ring(cx + 10, cy, 14, 4, WHITE);
  } else if (kind === "rocket") {
    fillRect(cx - 7, cy - 10, 14, 26, c);
    tri(cx - 7, cy - 10, cx, cy - 24, cx + 7, cy - 10, c);
    tri(cx - 7, cy + 8, cx - 16, cy + 20, cx - 7, cy + 16, c);
    tri(cx + 7, cy + 8, cx + 16, cy + 20, cx + 7, cy + 16, c);
    fillCircle(cx, cy - 2, 4, BG);
    tri(cx - 4, cy + 16, cx, cy + 26, cx + 4, cy + 16, [255, 140, 60]);
  } else if (kind === "chart") {
    thickLine(cx - 20, cy - 12, cx - 6, cy - 2, 4, c);
    thickLine(cx - 6, cy - 2, cx + 6, cy + 6, 4, c);
    thickLine(cx + 6, cy + 6, cx + 18, cy + 16, 4, c);
    tri(cx + 18, cy + 16, cx + 8, cy + 16, cx + 18, cy + 6, c);
    fillRect(cx - 22, cy + 20, 44, 3, c);
  } else if (kind === "health") {
    ring(cx, cy, 20, 4, c);
    fillRect(cx - 3, cy - 11, 6, 22, c);
    fillRect(cx - 11, cy - 3, 22, 6, c);
  } else {
    ring(cx, cy, 18, 4, c);
    fillCircle(cx, cy, 5, c);
  }
}

interface Story {
  head: string;
  sub: string;
  accent: RGB;
  kind: string;
}

const STORIES: Story[] = [
  { head: "HORMUZ MINES", sub: "IRAN: 2 TANKERS HIT, ON FIRE", accent: [64, 196, 255], kind: "ship" },
  { head: "RAS TANURA", sub: "HOUTHIS CLAIM REFINERY HIT", accent: [255, 140, 60], kind: "flame" },
  { head: "GAZA STRIKE", sub: "HAMAS SECURITY CHIEF KILLED", accent: [255, 99, 99], kind: "target" },
  { head: "SAVASLEYKA HIT", sub: "5 JETS DAMAGED IN RUSSIA", accent: [167, 139, 250], kind: "jet" },
  { head: "112 DRONES", sub: "RUSSIA KILLS 7 IN 6 REGIONS", accent: [96, 165, 250], kind: "drone" },
  { head: "SUDAN DRONES", sub: "19 CIVILIANS KILLED", accent: [251, 191, 36], kind: "house" },
  { head: "COP31 NO DEAL", sub: "POPE WARNS ON CLIMATE", accent: [74, 222, 128], kind: "globe" },
  { head: "PACIFIC TREATY", sub: "NO FOREIGN BASE DEAL", accent: [45, 212, 191], kind: "treaty" },
  { head: "SHENZHOU-24", sub: "PAKISTAN'S FIRST ASTRONAUT", accent: [244, 114, 182], kind: "rocket" },
  { head: "NVIDIA -3.9%", sub: "HOT INFLATION, AI SLIDE", accent: [163, 230, 53], kind: "chart" },
  { head: "WHO: NEW DRUG", sub: "ORAL GONORRHOEA TREATMENT", accent: [125, 211, 252], kind: "health" },
  { head: "11 STORIES", sub: "7 REGIONS, 1 DAY", accent: [255, 200, 87], kind: "globe" },
];

function drawPoster(): void {
  fillRect(0, 0, W, H, BG);
  // Header
  fillRect(0, 0, W, 178, [16, 30, 52]);
  fillRect(0, 178, W, 5, GOLD);
  drawCentered("WEDNESDAY", W / 2, 18, 4, GOLD);
  drawCentered("25 NOVEMBER 2026", W / 2, 54, 7, WHITE);
  drawCentered("THE WORLD IN ONE DAY", W / 2, 122, 3, SUB);
  // Grid
  const margin = 24;
  const gap = 16;
  const cols = 3;
  const rows = 4;
  const gridTop = 196;
  const gridBottom = 950;
  const panelW = Math.floor((W - margin * 2 - gap * (cols - 1)) / cols);
  const panelH = Math.floor((gridBottom - gridTop - gap * (rows - 1)) / rows);
  for (let i = 0; i < STORIES.length; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = margin + col * (panelW + gap);
    const y = gridTop + row * (panelH + gap);
    const st = STORIES[i];
    fillRect(x, y, panelW, panelH, PANEL);
    strokeRect(x, y, panelW, panelH, 2, PANEL_EDGE);
    fillRect(x, y, panelW, 9, st.accent);
    const cx = x + Math.floor(panelW / 2);
    icon(st.kind, cx, y + 42, st.accent);
    drawCentered(st.head, cx, y + 74, 3, WHITE);
    const lines = wrap(st.sub, 2, panelW - 28);
    let ly = y + 104;
    for (const line of lines.slice(0, 3)) {
      drawCentered(line, cx, ly, 2, SUB);
      ly += 20;
    }
  }
  // Footer
  drawCentered("ALL EVENTS REPORTED 25 NOV 2026", W / 2, 972, 3, GOLD);
}

// --- PNG encoding (hand-written, deterministic) ---

const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  const crcInput = new Uint8Array(4 + data.length);
  crcInput.set(out.subarray(4, 8), 0);
  crcInput.set(data, 4);
  dv.setUint32(8 + data.length, crc32(crcInput));
  return out;
}

function encodePNG(): Uint8Array {
  const raw = new Uint8Array(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0;
    raw.set(pixels.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W);
  dv.setUint32(4, H);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const sig = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const parts = [sig, chunk("IHDR", ihdr), chunk("IDAT", new Uint8Array(idat)), chunk("IEND", new Uint8Array(0))];
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

drawPoster();
const png = encodePNG();
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "entry.png"), png);
console.log("wrote entry.png " + png.length + " bytes 1024x1024");
