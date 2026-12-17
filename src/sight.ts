import type { Frame, Box } from "./cv.ts";
export type Sight = {
  mode?: "일반 포탄" | "슈퍼 포탄";
  direction?: number;
  quality: number;
  fan?: Box;
  charge?: number;
  bar?: Box;
};
export const unknown = "조준 상태 인식 불가";
export function reference(tick: string) {
  const [section, line] = tick.split("-").map(Number);
  return 90 - (((section - 1) * 4 + line) * 90) / 24;
}
export function compare(
  s: Sight | undefined,
  tick: string | null,
  expectSuper = false,
) {
  if (!s?.mode || s.quality < 0.7 || (!tick && !expectSuper)) return unknown;
  if ((s.mode === "슈퍼 포탄") !== expectSuper) return "발사 모드 불일치";
  if (!tick || s.direction == null || s.quality < 0.78) return unknown;
  const diff = Math.abs(reference(tick) - s.direction);
  // The gap between verdicts deliberately exceeds the matching tolerance.
  if (diff <= 1.05 && s.quality >= 0.84) return "조준 일치";
  return diff >= 2 ? "조준 불일치" : unknown;
}
const rad = Math.PI / 180;
const arc = Array.from({ length: 24 }, (_, i) => [
  Math.cos((i + 0.5) * 3.75 * rad),
  Math.sin((i + 0.5) * 3.75 * rad),
]);
export function detect(f: Frame, region?: Box, manualBar?: Box): Sight {
  const { width: w, height: h, data: d } = f;
  const get = (x: number, y: number) =>
    x < 0 || x >= w || y < 0 || y >= h ? -4 : ((y | 0) * w + (x | 0)) * 4;
  const white = (i: number) => d[i] > 211 && d[i + 1] > 211 && d[i + 2] > 183;
  const warm = (i: number) =>
    d[i] > 166 &&
    d[i + 1] > 125 &&
    d[i + 1] < 240 &&
    d[i + 2] < 146 &&
    d[i] - d[i + 2] > 75;
  const normal = (i: number) =>
    d[i] > 186 && d[i + 1] > 99 && d[i + 1] < 207 && d[i + 2] < 110;
  const superColor = (i: number) =>
    d[i] > 180 && d[i + 1] < 177 && d[i + 2] > 152;
  let best = 0,
    bx = 0,
    by = 0,
    R = 0,
    pink = false,
    coverage = 0;
  const bounds = region ?? { x: 0, y: 0, w, h };
  // A colored pivot bounded by a light ring narrows the search to candidate quarter circles.
  const consider = (x: number, y: number, r: number) => {
    if (x + r > w + 3 || y - r < -3 || r < 50) return;
    let gold = 0,
      rose = 0,
      edge = 0;
    for (const [a, b] of arc) {
      const i = get(x + a * r * 0.958, y - b * r * 0.958);
      if (normal(i)) gold++;
      if (superColor(i)) rose++;
      if (white(get(x + a * r, y - b * r))) edge++;
    }
    const n = Math.max(gold, rose);
    if (n < 15 || edge < 5) return;
    let ring = 0;
    for (let k = 0; k < 16; k++)
      if (
        white(
          get(
            x + r * 0.047 * Math.cos((k * Math.PI) / 8),
            y + r * 0.047 * Math.sin((k * Math.PI) / 8),
          ),
        )
      )
        ring++;
    if (ring < 7 || !warm(get(x, y))) return;
    const score = n + edge * 0.5 + ring * 0.8;
    if (score > best) {
      best = score;
      bx = x;
      by = y;
      R = r;
      pink = rose > gold;
      coverage = n / 24;
    }
  };
  const limit = Math.min(420, h, w);
  for (let y = Math.max(45, bounds.y); y < bounds.y + bounds.h; y++) {
    for (let x = bounds.x + 1; x < bounds.x + bounds.w - 3; x++) {
      const j = get(x, y);
      if (
        !warm(j) ||
        warm(j - 4) ||
        !(white(j - 4) || white(j - 8) || white(j - 12))
      )
        continue;
      let n = 1;
      while (n < 40 && warm(j + 4 * n)) n++;
      if (
        n < 3 ||
        !(
          white(j + n * 4) ||
          white(j + n * 4 + 4) ||
          white(j + n * 4 + 8) ||
          white(j + n * 4 + 12) ||
          white(j + n * 4 - w * 8) ||
          white(j + n * 4 + 4 - w * 8)
        )
      )
        continue;
      const cx = x + n / 2;
      if (
        ![0.62, 0.75, 0.91, 1.12].some(
          (m) => white(get(cx, y - n * m)) || white(get(cx, y + n * m)),
        )
      )
        continue;
      for (
        let r = Math.max(50, n * 10);
        r <= Math.min(limit, n * 23, y + 3, w - cx + 3);
        r += Math.max(1, Math.floor(r / 110))
      ) {
        if (!(
          normal(get(cx + r * 0.68, y - r * 0.68)) ||
          superColor(get(cx + r * 0.68, y - r * 0.68)) ||
          normal(get(cx + r * 0.93, y - r * 0.25)) ||
          superColor(get(cx + r * 0.93, y - r * 0.25))
        ))
          continue;
        consider(cx, y + 0.5, r);
        if (r < 115) {
          consider(cx + 0.5, y + 1.5, r);
          consider(cx + 0.5, y - 0.5, r);
        }
      }
      x += n;
    }
  }
  const result: Sight = { quality: 0 };
  if (best) {
    const x = bx,
      y = by,
      r = R;
    for (let i = -2; i <= 2; i++)
      for (let j = -2; j <= 2; j++)
        for (let k = -3; k <= 3; k++) consider(x + i, y + j, r + k);
    result.fan = { x: bx, y: by - R, w: R, h: R };
    result.mode = pink ? "슈퍼 포탄" : "일반 포탄";
    result.quality = coverage * 0.75 + 0.24;
    // White needle shaft must be continuous, narrow and distinct from radial tick lines.
    const samples: number[] = [];
    for (let z = 0; z <= 360; z++) {
      const a = z * 0.25 * rad,
        cs = Math.cos(a),
        sn = Math.sin(a);
      let n = 0;
      for (let t = 14; t < 54; t++)
        if (white(get(bx + (R * cs * t) / 100, by - (R * sn * t) / 100))) n++;
      samples.push(n);
    }
    const peak = Math.max(...samples),
      index = samples.indexOf(peak);
    const strong = samples
      .map((v, i) => (v >= Math.max(29, peak - 5) ? i : -1))
      .filter((i) => i >= 0);
    if (
      peak >= 33 &&
      strong.length &&
      strong.every((i) => Math.abs(i - index) < 28)
    ) {
      const mid = strong.reduce((s, i) => s + i, 0) / strong.length;
      const angle = mid / 4;
      result.direction = Math.round(angle * 10) / 10;
      result.quality = Math.min(result.quality, peak / 40, R < 75 ? 0.75 : 1);
    }
  }
  // Locate a thin white frame with cyan fill or a neutral interior and a cyan left emblem.
  const cyan = (i: number) => d[i] < 136 && d[i + 1] > 148 && d[i + 2] > 167;
  const gray = (i: number) =>
    d[i] > 42 &&
    d[i] < 161 &&
    Math.abs(d[i] - d[i + 1]) < 23 &&
    Math.abs(d[i] - d[i + 2]) < 25;
  const compressed = R > 0 && R < 100;
  const border = (i: number) =>
    white(i) || (compressed && d[i] > 156 && d[i + 1] > 229 && d[i + 2] > 226);
  let barScore = 0;
  function bar(
    x: number,
    y: number,
    width: number,
    height: number,
    manual = false,
  ) {
    let filled = 0,
      empty = 0,
      errors = 0,
      framed = 0;
    for (let k = 0; k < 60; k++) {
      const u = x + (width * (k + 0.5)) / 60;
      const i = get(u, y + height * 0.58);
      if (cyan(i)) {
        if (empty > 3) errors++;
        filled++;
      } else if (gray(i)) empty++;
      if (
        border(get(u, y + height)) ||
        border(get(u, y + height - 1)) ||
        border(get(u, y + height + 1))
      )
        framed++;
    }
    const score = filled + empty + framed - errors * 3;
    if (
      !manual &&
      (framed < 42 || score <= barScore || filled + empty < 50 || errors > 3)
    )
      return;
    if (filled + empty < 48) return;
    barScore = score;
    result.charge = Math.round((100 * filled) / (filled + empty));
    result.bar = { x, y, w: width, h: height };
  }
  if (manualBar) bar(manualBar.x, manualBar.y, manualBar.w, manualBar.h, true);
  else
    for (let y = 1; y < h - 6; y++)
      for (let x = 2; x < w - 68; x++) {
        const i = get(x, y);
        if (!border(i) || border(i - 4)) continue;
        let n = 1;
        while (x + n < w && border(i + 4 * n)) n++;
        if (n >= 72 && n <= 500) {
          for (let ht = Math.round(n * 0.09); ht <= n * 0.15; ht++) {
            if (y + ht >= h) break;
            let icon = 0;
            for (let a = 0; a < 8; a++)
              if (
                cyan(
                  get(
                    x - n * 0.07 + Math.cos(a * 0.785) * n * 0.05,
                    y + ht * 0.5 + Math.sin(a * 0.785) * n * 0.05,
                  ),
                )
              )
                icon++;
            if (compressed && icon < 2 && n < 128) {
              // Compression can merge the left end of the top border with the emblem.
              let colored = 0;
              for (let k = 1; k <= 10; k++)
                for (const offset of [0.22, 0.78]) {
                  if (cyan(get(x - n * k * 0.01, y + ht * offset))) colored++;
                }
              if (colored >= 5) icon = 2;
            }
            if (icon >= 2) bar(x + 2, y, n - 4, ht);
            // A compressed upper edge can be fragmented. Check the intact lower edge too.
            if (compressed && n < 128 && y >= ht) {
              let top = 0,
                emblem = 0;
              for (let k = 1; k < 20; k++)
                if (border(get(x + (n * k) / 20, y - ht))) top++;
              for (let k = 1; k <= 10; k++)
                for (const offset of [0.22, 0.78]) {
                  if (cyan(get(x - n * k * 0.01, y - ht * offset))) emblem++;
                }
              if (top >= 14 && emblem >= 5) bar(x + 2, y - ht, n - 4, ht);
            }
          }
        }
        x += n - 1;
      }
  return result;
}
// Never carry a positive verdict across missing evidence or a moving pointer.
export class Stabilizer {
  history: Sight[] = [];
  read(next: Sight): Sight {
    this.history.push(next);
    if (this.history.length > 3) this.history.shift();
    const recent = this.history;
    const stable =
      recent.length === 3 &&
      recent.every(
        (r) =>
          r.mode === next.mode &&
          r.quality >= 0.78 &&
          r.direction != null &&
          next.direction != null &&
          Math.abs(r.direction - next.direction) < 1.25,
      );
    const values = recent
      .flatMap((r) => (r.charge == null ? [] : [r.charge]))
      .sort((a, b) => a - b);
    return {
      ...next,
      mode: next.mode ?? [...recent].reverse().find((r) => r.mode)?.mode,
      charge: values[Math.floor(values.length / 2)],
      quality: stable
        ? Math.min(...recent.map((r) => r.quality))
        : next.mode
          ? Math.min(0.74, next.quality)
          : 0,
    };
  }
}
