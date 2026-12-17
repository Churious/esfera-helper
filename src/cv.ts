export type Point = { x: number; y: number };
export type Box = Point & { w: number; h: number };
export type Frame = { width: number; height: number; data: Uint8ClampedArray };
export type Mark = Point & { size: number; score: number };
export function pixels(b: Box, w: number, h: number): Box {
  return {
    x: Math.floor(b.x * w),
    y: Math.floor(b.y * h),
    w: Math.max(1, Math.floor(b.w * w)),
    h: Math.max(1, Math.floor(b.h * h)),
  };
}
export function analyze(
  { width: w, height: h, data: d }: Frame,
  manual?: Box,
  threshold = 48,
  refine = true,
): {
  roi?: Box;
  targets: Mark[];
  player?: Mark;
  cannon?: Point;
  mask: Uint8Array;
  red: Mark[];
  candidates: number;
} {
  const mask = new Uint8Array(w * h),
    seen = new Uint8Array(w * h),
    queue = new Int32Array(w * h);
  const groups: Mark[][] = [[], [], []];
  const bounds = manual ?? { x: 0, y: 0, w, h };
  for (let y = bounds.y; y < bounds.y + bounds.h; y++)
    for (let x = bounds.x; x < bounds.x + bounds.w; x++) {
      const i = y * w + x,
        j = i * 4,
        r = d[j],
        g = d[j + 1],
        b = d[j + 2];
      if (d[j + 3] < 100) continue;
      if (
        r >= (refine ? 120 : 90) &&
        r - g >= threshold &&
        r - b >= threshold &&
        g < 140
      )
        mask[i] = 1;
      else if (r > 190 && g > 158 && b < 105 && Math.abs(r - g) < 85)
        mask[i] = 2;
    }
  for (let start = 0; start < mask.length; start++) {
    const kind = mask[start];
    if (!kind || seen[start]) continue;
    let n = 1,
      x = w,
      y = h,
      X = 0,
      Y = 0;
    queue[0] = start;
    seen[start] = 1;
    for (let a = 0; a < n; a++) {
      const p = queue[a],
        u = p % w,
        v = Math.floor(p / w);
      x = Math.min(x, u);
      X = Math.max(X, u);
      y = Math.min(y, v);
      Y = Math.max(Y, v);
      for (let j = Math.max(0, v - 1); j <= Math.min(h - 1, v + 1); j++)
        for (let k = Math.max(0, u - 1); k <= Math.min(w - 1, u + 1); k++) {
          const z = j * w + k;
          if (!seen[z] && mask[z] === kind) {
            queue[n++] = z;
            seen[z] = 1;
          }
        }
    }
    const dx = X - x + 1,
      dy = Y - y + 1,
      size = Math.max(dx, dy),
      ratio = Math.min(dx, dy) / size,
      fill = n / dx / dy;
    if (n < 3 || ratio < 0.54 || size > 40 || fill < 0.38) continue;
    let dark = 0,
      count = 0;
    for (let k = 0; k < 16; k++) {
      const t = (k * Math.PI) / 8,
        u = Math.round((x + X) / 2 + Math.cos(t) * size * 1.25),
        v = Math.round((y + Y) / 2 + Math.sin(t) * size * 1.25);
      if (u < 0 || u >= w || v < 0 || v >= h) continue;
      const j = (u + v * w) * 4;
      count++;
      if (d[j] < 105 && d[j + 1] < 125 && d[j + 2] < 170) dark++;
    }
    if (!count || dark / count < 0.5) continue;
    groups[kind].push({
      x: (x + X + 1) / 2,
      y: (y + Y + 1) / 2,
      size,
      score: Math.round(40 * ratio + (40 * dark) / count + 20 * fill),
    });
  }
  const red = groups[1].sort((a, b) => b.score - a.score).slice(0, 250);
  let roi = manual,
    best = 0,
    minX = 0;
  // Vote for a local group of similarly sized dots. The map can move with the window.
  if (!roi)
    for (const a of red) {
      const cluster = red.filter(
        (b) =>
          Math.abs(a.x - b.x) < a.size * 36 &&
          Math.abs(a.y - b.y) < a.size * 17 &&
          b.size / a.size > 0.54 &&
          b.size / a.size < 1.8,
      );
      if (cluster.length < 3 || cluster.length > 14) continue;
      const xs = cluster.map((p) => p.x),
        ys = cluster.map((p) => p.y);
      const left = Math.min(...xs),
        right = Math.max(...xs),
        top = Math.min(...ys),
        bottom = Math.max(...ys);
      if (right - left < a.size * 5 || bottom - top < a.size * 2) continue;
      // Reject bright panels with red UI glyphs but no dark minimap background.
      let darkSamples = 0;
      for (let u = 0; u < 9; u++)
        for (let v = 0; v < 6; v++) {
          const idx =
            4 *
            (Math.floor(top + ((bottom - top) * v) / 5) * w +
              Math.floor(left + ((right - left) * u) / 8));
          if (d[idx] < 90 && d[idx + 1] < 115 && d[idx + 2] < 145)
            darkSamples++;
        }
      if (darkSamples < 32) continue;
      const score = cluster.reduce((sum, p) => sum + p.score, 0);
      if (score <= best) continue;
      best = score;
      const x = Math.max(
          0,
          Math.floor(right - Math.max(a.size * 56, (right - left) * 2.25)),
        ),
        y = Math.max(0, Math.floor(top - a.size * 3.5));
      minX = left - a.size * 2;
      roi = {
        x,
        y,
        w: Math.min(w - x, Math.ceil(right + a.size * 4 - x)),
        h: Math.min(h - y, Math.ceil(bottom + a.size * 5 - y)),
      };
    }
  const inside = (p: Mark) =>
    roi &&
    p.x >= roi.x &&
    p.y >= roi.y &&
    p.x < roi.x + roi.w &&
    p.y < roi.y + roi.h &&
    p.size <= roi.h * 0.24;
  const targets = red
    .filter((p) => inside(p) && (manual || p.x > minX))
    .slice(0, 10)
    .sort((a, b) => a.x - b.x);
  if (
    refine &&
    roi &&
    targets.length >= 3 &&
    targets.every((t) => t.size <= 4)
  ) {
    const local = analyze(
      { width: w, height: h, data: d },
      roi,
      Math.round(threshold * 0.68),
      false,
    );
    for (const p of local.targets) {
      if (
        targets.length < 10 &&
        p.x > roi.x + roi.w * 0.49 &&
        p.size <= 5 &&
        targets.every((t) => Math.hypot(t.x - p.x, t.y - p.y) > 5)
      ) {
        targets.push({ ...p, score: Math.round(p.score * 0.75) });
      }
    }
    targets.sort((a, b) => a.x - b.x);
    for (let i = 0; i < mask.length; i++)
      if (local.mask[i]) mask[i] = local.mask[i];
  }
  const player = groups[2]
    .filter((p) => inside(p) && p.x < roi!.x + roi!.w * 0.63)
    .sort((a, b) => b.score - a.score)[0];
  // Look for the vertical green lamp beneath the gold roof to the left of the yellow dot.
  let cannon: Point | undefined;
  if (player && roi) {
    const s = player.size;
    for (
      let x = Math.max(0, Math.floor(player.x - 2.3 * s));
      x < player.x - 0.5 * s;
      x++
    ) {
      let green = 0;
      for (
        let y = Math.max(0, Math.floor(player.y - s));
        y < Math.min(h, player.y + s);
        y++
      ) {
        const j = (y * w + x) * 4;
        if (d[j + 1] > 130 && d[j + 1] - d[j] > 60 && d[j + 1] - d[j + 2] > 40)
          green++;
      }
      if (green >= Math.max(2, s * 0.5)) {
        cannon = { x: x + s * 0.8, y: player.y - s };
        break;
      }
    }
  }
  return {
    roi,
    targets,
    player,
    cannon,
    mask,
    red,
    candidates: Math.max(groups[1].length, targets.length),
  };
}
// Select the quarter circle tightly, pivot at bottom left. Estimate a screen direction only.
export function aim(f: Frame, b: Box) {
  let pink = 0,
    gold = 0,
    best = 0,
    direction: number | undefined;
  for (let deg = 0; deg <= 90; deg++) {
    let white = 0;
    for (let r = 18; r <= 98; r++) {
      const t = (deg * Math.PI) / 180,
        x = b.x + Math.round((Math.cos(t) * (b.w - 1) * r) / 100),
        y = b.y + b.h - 1 - Math.round((Math.sin(t) * (b.h - 1) * r) / 100),
        j = (x + y * f.width) * 4;
      const [R, G, B] = [f.data[j], f.data[j + 1], f.data[j + 2]];
      if (R > 200 && G > 220 && B > 215) white++;
      if (R > 190 && G < 175 && B > 170) pink++;
      if (R > 200 && G > 100 && G < 215 && B < 100) gold++;
    }
    if (white > best) {
      best = white;
      direction = deg;
    }
  }
  return {
    mode:
      Math.max(pink, gold) < 150
        ? "미확인"
        : pink > gold
          ? "슈퍼탄 추정"
          : "일반탄 추정",
    direction: best >= 28 ? direction : undefined,
  };
}
export function gauge(f: Frame, b: Box) {
  let filled = 0;
  for (let x = b.x; x < b.x + b.w; x++) {
    let n = 0;
    for (let y = b.y; y < b.y + b.h; y++) {
      const j = (x + y * f.width) * 4;
      if (f.data[j] < 140 && f.data[j + 1] > 155 && f.data[j + 2] > 170) n++;
    }
    if (n > b.h * 0.3) filled++;
  }
  return filled ? Math.round((filled / b.w) * 100) : undefined;
}

// Chroma subsampling on a low-resolution shared tab can reduce a gate to
// a few brown pixels. Require an isolated warm core on a dark background.
export function tinyGates(f: Frame, box: Box) {
  const { width: w, height: h, data: d } = f,
    points: Mark[] = [];
  const warm = (i: number) =>
    d[i] >= 80 &&
    d[i] < 200 &&
    d[i + 1] < 135 &&
    d[i] - d[i + 1] >= 12 &&
    d[i] - d[i + 2] >= 24;
  for (let y = Math.max(4, box.y); y < Math.min(h - 4, box.y + box.h); y++)
    for (let x = Math.max(4, box.x); x < Math.min(w - 4, box.x + box.w); x++) {
      const i = (x + y * w) * 4;
      if (!warm(i) || d[i] < 97) continue;
      let dark = 0;
      for (const delta of [
        -4,
        4,
        -4 * w,
        4 * w,
        3 * w + 3,
        3 * w - 3,
        -3 * w - 3,
        -3 * w + 3,
      ]) {
        const j = i + delta * 4;
        if (d[j] < 64 && d[j + 1] < 74 && d[j + 2] < 95) dark++;
      }
      if (dark < 7) continue;
      let n = 0,
        sx = 0,
        sy = 0;
      for (let a = -2; a <= 2; a++)
        for (let b = -2; b <= 2; b++) {
          if (warm(i + 4 * (a + b * w))) {
            n++;
            sx += a;
            sy += b;
          }
        }
      if (
        n < 3 ||
        n > 17 ||
        points.some((p) => Math.hypot(p.x - x, p.y - y) < 5)
      )
        continue;
      points.push({
        x: x + sx / n + 0.5,
        y: y + sy / n + 0.5,
        size: 3,
        score: 62,
      });
      if (points.length > 96) return [];
    }
  return points;
}
