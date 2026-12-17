import type { Box, Mark, Point } from "./cv.ts";

// Relative geometry only. Unit = 1/100 of the span between outer gates.
// The order here is our traversal order, never a predicted hit sequence.
export const patterns = {
  A: [
    [0, 6],
    [43, 0],
    [20, 19],
    [90, 2],
    [63, 15],
    [47, 31],
    [100, 19],
    [73, 37],
    [99, 37],
    [47, 44],
  ],
  B: [
    [0, 0],
    [23, 2],
    [37, 9],
    [60, 2],
    [97, 0],
    [53, 18],
    [87, 16],
    [27, 32],
    [67, 27],
    [100, 36],
  ],
};
export type Pattern = keyof typeof patterns;
// Practice references agreed upon in guides. Disputed A slots have no numeric hint.
export const ticks: Record<Pattern, (string | null)[]> = {
  A: ["3-1", "4-2", "4-2.5", "4-3.5", "5-2", null, null, "6-1", "6-1", "6-3"],
  B: [
    "2-3",
    "4-1",
    "4-3",
    "4-3",
    "4-3.5",
    "5-2",
    "5-2",
    "5-3.5",
    "5-3.5",
    "6-1",
  ],
};
export type Layout = { pattern: Pattern; origin: Point; unit: number };
export function positions({ pattern, origin, unit }: Layout) {
  return patterns[pattern].map(([x, y]) => ({
    x: origin.x + x * unit,
    y: origin.y + y * unit,
  }));
}
export function identify(layout: Layout, marks: Point[]) {
  const ids = new Set<number>();
  const slots = positions(layout);
  for (const p of marks) {
    const i = slots.findIndex(
      (s) => Math.hypot(p.x - s.x, p.y - s.y) < layout.unit * 4.4,
    );
    if (i >= 0) ids.add(i);
  }
  return [...ids].sort((a, b) => a - b);
}
// Match pairs separated in X. Neither window origin nor a fixed UI scale is required.
export function fit(marks: Mark[]): Layout | undefined {
  if (marks.length < 5) return;
  const sorted = [...marks].sort((a, b) => a.x - b.x);
  const results = (["A", "B"] as const)
    .map((pattern) => {
      const points = patterns[pattern];
      let best = 0,
        error = Infinity,
        layout: Layout | undefined;
      for (const p of sorted)
        for (const q of sorted) {
          if (q.x - p.x < 12) continue;
          for (const [x, y] of points)
            for (const [u, v] of points) {
              if (u - x < 25) continue;
              const unit = (q.x - p.x) / (u - x);
              if (
                Math.abs((q.y - p.y) / unit - (v - y)) > 5 ||
                unit < 0.3 ||
                unit > p.size * 1.2
              )
                continue;
              const test = {
                pattern,
                unit,
                origin: { x: p.x - x * unit, y: p.y - y * unit },
              };
              const ids = identify(test, marks);
              if (ids.length < best) continue;
              const slots = positions(test);
              const residual = ids.reduce(
                (total, i) =>
                  total +
                  Math.min(
                    ...marks.map(
                      (m) =>
                        Math.hypot(m.x - slots[i].x, m.y - slots[i].y) / unit,
                    ),
                  ),
                0,
              );
              if (ids.length > best || residual < error) {
                best = ids.length;
                error = residual;
                layout = test;
              }
            }
        }
      return { best, error, layout };
    })
    .sort((a, b) => b.best - a.best);
  const [first, second] = results;
  if (
    first.best >= Math.max(5, marks.length - 1) &&
    first.best > second.best &&
    first.error / first.best < 2.4
  )
    return first.layout;
}

type Lock = { layout: Layout; roi: Box; w: number; h: number };
export type Reading = {
  pattern?: Pattern;
  ids: number[];
  held?: boolean;
  lost?: boolean;
  unassigned?: Mark[];
};
export class Tracker {
  lock?: Lock;
  last?: Reading;
  pending = "";
  frames = 0;
  clear() {
    this.lock = undefined;
    this.last = undefined;
    this.pending = "";
    this.frames = 0;
  }
  // Keep the original crop when only a few gates are left. Reacquire after resizing.
  crop(w: number, h: number) {
    if (this.lock && (this.lock.w !== w || this.lock.h !== h)) {
      const { layout, roi, w: oldW, h: oldH } = this.lock;
      const sx = w / oldW,
        sy = h / oldH;
      this.clear();
      if (Math.abs(sx / sy - 1) < 0.015) {
        this.lock = {
          layout: {
            pattern: layout.pattern,
            unit: layout.unit * sx,
            origin: { x: layout.origin.x * sx, y: layout.origin.y * sy },
          },
          w,
          h,
          roi: {
            x: Math.floor(roi.x * sx),
            y: Math.floor(roi.y * sy),
            w: Math.floor(roi.w * sx),
            h: Math.floor(roi.h * sy),
          },
        };
      }
    }
    return this.lock?.roi;
  }
  read(
    marks: Mark[],
    roi: Box | undefined,
    w: number,
    h: number,
    live: boolean,
    anchored?: Layout,
    showUnknown = false,
  ): Reading {
    this.crop(w, h);
    let layout = this.lock?.layout;
    if (
      !layout ||
      identify(layout, marks).length < Math.max(1, marks.length - 1)
    ) {
      const found = anchored ?? fit(marks);
      if (found && roi) {
        layout = found;
        this.lock = { layout, roi, w, h };
      } else if (!layout && marks.length >= 5 && !showUnknown) {
        this.clear();
        return { ids: [], lost: true };
      }
    }
    if (!layout) {
      if (!showUnknown || !marks.length) {
        this.clear();
        return { ids: [] };
      }
      const key = "?" + marks.length;
      if (this.pending !== key) {
        this.pending = key;
        this.frames = 0;
      }
      if (live && ++this.frames < 3)
        return { ...(this.last ?? { ids: [] }), held: true };
      return (this.last = { ids: [], unassigned: marks });
    }
    const ids = identify(layout, marks);
    if (!live) return { pattern: layout.pattern, ids };
    const key = layout.pattern + ids.join(",");
    if (this.pending !== key) {
      this.pending = key;
      this.frames = 0;
    }
    this.frames++;
    if (this.frames < 3)
      return this.last ? { ...this.last, held: true } : { ids: [], held: true };
    if (!ids.length) {
      // An empty view may be a hidden minimap. Never report a clear automatically.
      if (this.frames >= 8) this.clear();
      return { ids: [], lost: true };
    }
    this.last = { pattern: layout.pattern, ids };
    return this.last;
  }
}

// Search only local neighborhoods and accept a crop after the same layout
// checks as the normal detector. Keep using the established slots near the end.
export function smallLayout(marks: Mark[], w: number, h: number, lock?: Lock) {
  if (lock && lock.layout.unit < 1.4) {
    const hits = marks.filter((m) => identify(lock.layout, [m]).length);
    if (hits.length) return { roi: lock.roi, targets: hits };
  }
  if (marks.length < 5) return;
  for (const p of marks) {
    const group = marks.filter(
      (m) => m.x >= p.x - 2 && m.x - p.x < 115 && Math.abs(m.y - p.y) < 52,
    );
    if (group.length < 5 || group.length > 11) continue;
    const layout = fit(group);
    if (!layout || layout.unit > 1.4) continue;
    const x = Math.max(0, Math.floor(layout.origin.x - layout.unit * 125)),
      y = Math.max(0, Math.floor(layout.origin.y - layout.unit * 12));
    return {
      roi: {
        x,
        y,
        w: Math.min(w - x, Math.ceil(layout.origin.x + layout.unit * 115 - x)),
        h: Math.min(h - y, Math.ceil(layout.unit * 82)),
      },
      targets: group.filter((m) => identify(layout, [m]).length),
    };
  }
}
