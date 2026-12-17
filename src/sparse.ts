import { tinyGates, type Frame, type Box, type Mark } from "./cv.ts";
import { positions, type Layout, identify } from "./guide.ts";

// The minimap rim remains stationary even when the surviving gates are
// clustered. Match three sides so a missing left edge is tolerable.
function* rims({ width: w, height: h, data: d }: Frame) {
  function gray(i: number) {
    const j = i * 4,
      r = d[j],
      g = d[j + 1],
      b = d[j + 2];
    return (
      r >= 95 &&
      g >= 95 &&
      b >= 95 &&
      Math.max(r, g, b) - Math.min(r, g, b) < 40
    );
  }
  const lines: { x: number; y: number; end: number }[] = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w;) {
      if (!gray(y * w + x)) {
        x++;
        continue;
      }
      const start = x;
      while (x < w && gray(y * w + x)) x++;
      if (
        x - start < 62 ||
        (gray((y - 4) * w + Math.floor((x + start) / 2)) &&
          gray((y + 4) * w + Math.floor((x + start) / 2)))
      )
        continue;
      for (let i = lines.length - 1; i >= 0; i--) {
        const top = lines[i],
          height = y - top.y;
        if (height > 260) break;
        if (height < 32 || Math.abs(x - top.end) > 7) continue;
        const ratio = (top.end - top.x) / height;
        if (ratio > 4.15 || (top.x > 1 && ratio < 3.65)) continue;
        for (
          let right = Math.min(w - 1, top.end + 6);
          right >= top.end - 2;
          right--
        ) {
          let solid = 0;
          for (let row = top.y + 4; row < y - 3; row++)
            if (gray(row * w + right)) solid++;
          if (solid < 0.78 * (height - 7)) continue;
          const left = Math.max(0, Math.round(right - height * 3.93));
          yield { x: left, y: top.y, w: right - left + 1, h: height + 1 };
          break;
        }
      }
      lines.push({ x: start, end: x, y });
    }
  }
}

export function anchored(roi: Box, red: Mark[]) {
  const unit = roi.h / 62;
  const layouts: Layout[] = (["A", "B"] as const).map((pattern) => ({
    pattern,
    unit,
    origin: {
      x: roi.x + roi.w - 1 - 113 * unit,
      y: roi.y + (pattern === "B" ? 7.8 : 5.5) * unit,
    },
  }));
  const slots = layouts.map(positions);
  const targets = red.filter(
    (m) =>
      m.size >= unit * 1.5 &&
      m.size <= unit * 6 &&
      slots.some((group) =>
        group.some((p) => Math.hypot(p.x - m.x, p.y - m.y) < 4.4 * unit),
      ),
  );
  if (!targets.length) return;
  const matches = layouts.filter(
    (l) => identify(l, targets).length === targets.length,
  );
  // Don't infer a guide tick from ambiguous or conflicting slot assignments.
  const layout = matches.length === 1 ? matches[0] : undefined;
  if (!matches.length) return;
  return { roi, targets, layout };
}

export function sparseMap(f: Frame, red: Mark[]) {
  for (const roi of rims(f)) {
    const marks = red.filter(
      (m) =>
        m.x >= roi.x &&
        m.x < roi.x + roi.w &&
        m.y >= roi.y &&
        m.y < roi.y + roi.h,
    );
    if (roi.h < 78) {
      for (const m of tinyGates(f, roi))
        if (marks.every((p) => Math.hypot(m.x - p.x, m.y - p.y) > 4))
          marks.push(m);
    }
    const result = anchored(roi, marks);
    if (result) return result;
  }
}
