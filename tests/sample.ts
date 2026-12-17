import { positions, type Pattern } from "../src/guide";
export const example = (pattern: Pattern) => ({
  pattern,
  origin: { x: 397, y: 83 },
  unit: 5.35,
});
// Original synthetic test scene. All positions here are fixture data.
export function sample(pattern: Pattern = "A", removed: number[] = []) {
  const el = document.createElement("canvas");
  el.width = 1000;
  el.height = 480;
  const c = el.getContext("2d")!;
  let seed = 31;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  function poly(color: string, ...p: number[]) {
    c.fillStyle = color;
    c.beginPath();
    for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
    c.closePath();
    c.fill();
  }
  function glow(x: number, y: number, r: number, color: string) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(1, "transparent");
    c.fillStyle = g;
    c.fillRect(x - r, y - r, r * 2, r * 2);
  }
  function dot(x: number, y: number, r: number, color: string) {
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, r, 0, 7);
    c.fill();
  }
  const sky = c.createLinearGradient(0, 0, 0, 480);
  ["#080e24", "#162148", "#34477c", "#288baf"].forEach((v, i) =>
    sky.addColorStop(i / 3, v),
  );
  c.fillStyle = sky;
  c.fillRect(0, 0, 1000, 480);
  for (let i = 0; i < 180; i++) {
    const x = rand() * 1000;
    glow(
      x,
      360 - x * 0.24 + rand() * 150 - 65,
      rand() * 140 + 15,
      i % 2 ? "#735cec25" : "#3f95ef20",
    );
  }
  for (let i = 0; i < 1500; i++) {
    const x = rand() * 1000,
      y = rand() * 420,
      s = rand() * 1.9;
    c.fillStyle = "rgba(188,229,255," + rand() * 0.72 + ")";
    c.fillRect(x, y, s, s);
    if (i % 58 === 0) {
      glow(x, y, 14, "#75dfff99");
      poly(
        "#d1faff",
        x - 4,
        y,
        x - 1,
        y - 1,
        x,
        y - 6,
        x + 1,
        y - 1,
        x + 4,
        y,
        x + 1,
        y + 1,
        x,
        y + 6,
        x - 1,
        y + 1,
      );
    }
  }
  glow(219, 133, 145, "#62bcfd66");
  c.save();
  c.beginPath();
  c.arc(219, 133, 67, 0, 7);
  c.clip();
  const moon = c.createLinearGradient(168, 70, 251, 185);
  moon.addColorStop(0, "#acf7ff");
  moon.addColorStop(0.34, "#5999e1");
  moon.addColorStop(1, "#222956");
  c.fillStyle = moon;
  c.fillRect(150, 65, 140, 140);
  for (let i = 0; i < 120; i++) {
    const x = rand() * 160 + 140,
      y = rand() * 145 + 63;
    poly("#9ee5ff0e", x, y, x + 80, y - 26, x + 95, y - 22, x, y + rand() * 9);
  }
  c.restore();
  c.strokeStyle = "#a4dfff88";
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(219, 133, 112, 14, -0.36, -0.4, 3.6);
  c.stroke();
  for (let layer = 0; layer < 3; layer++) {
    const color = ["#243864", "#182953", "#0d1836"][layer];
    for (let x = -30; x < 1050; x += 14) {
      const y = 365 + layer * 46 + Math.sin(x / 74 + layer) * 30 - rand() * 60;
      poly(
        color,
        x - 58,
        480,
        x,
        y + 30,
        x + 16,
        y,
        x + 25,
        y + 45,
        x + 77,
        480,
      );
      poly(
        ["#425894", "#294076", "#172957"][layer],
        x,
        y + 30,
        x + 16,
        y,
        x - 8,
        y + 100,
        x - 42,
        480,
      );
    }
  }
  function island(x: number, y: number, w: number) {
    c.save();
    c.translate(x, y);
    c.scale(w, w);
    poly(
      "#091126",
      -135,
      0,
      135,
      0,
      93,
      32,
      84,
      64,
      58,
      54,
      8,
      135,
      -11,
      96,
      -40,
      108,
      -61,
      62,
      -100,
      51,
    );
    for (let i = -120; i < 122; i += 12) {
      const height = (140 - Math.abs(i)) * (0.28 + rand() * 0.65);
      poly(
        i % 24 ? "#22376a" : "#13234c",
        i,
        0,
        i + 19,
        1,
        i + 7,
        height * 0.74,
        i - 5,
        height,
      );
      poly("#0c1836", i + 4, 9, i + 17, 1, i + 8, height);
    }
    for (let i = -134; i < 132; i += 4) {
      const dy = Math.round(rand() * 5);
      c.fillStyle = "#4375a6";
      c.fillRect(i, dy, 6, rand() * 11 + 4);
      c.fillStyle = "#63d6ec";
      c.fillRect(i, dy, 5, 3);
      if (rand() < 0.18) {
        c.fillStyle = "#3b9aca";
        c.fillRect(i, dy + 4, 2, rand() * 32);
      }
    }
    for (let i = 0; i < 11; i++) {
      const u = rand() * 236 - 118,
        s = rand() * 27 + 5;
      poly(
        "#3379b2",
        u - 6,
        0,
        u - 5,
        -s * 0.6,
        u + 3,
        -s,
        u + 7,
        -s * 0.4,
        u + 4,
        0,
      );
      poly("#82e2fb", u - 6, 0, u - 5, -s * 0.6, u + 3, -s, u - 2, -s * 0.45);
    }
    c.restore();
  }
  island(-8, 260, 0.62);
  island(96, 308, 0.41);
  island(243, 370, 1.08);
  island(525, 449, 0.55);
  island(932, 424, 0.9);
  // Stylized brass turret
  c.save();
  c.translate(253, 339);
  glow(0, 0, 70, "#6cf4ff75");
  poly("#10192c", -39, 32, -26, 8, -22, -13, 18, -13, 41, 32);
  for (let i = 0; i < 3; i++) {
    c.fillStyle = ["#ae7133", "#ffe49c", "#604333"][i];
    c.fillRect(-38, i * 4 + 21, 76, 4);
  }
  c.rotate(-0.49);
  c.fillStyle = "#f3ae4b";
  c.fillRect(0, -12, 58, 24);
  c.fillStyle = "#fff2b3";
  c.fillRect(0, -10, 58, 4);
  c.fillStyle = "#83623e";
  c.fillRect(0, 5, 58, 6);
  c.fillStyle = "#eeb552";
  c.fillRect(50, -16, 11, 32);
  dot(0, 0, 23, "#92603b");
  dot(0, 0, 20, "#ffe8a8");
  dot(0, 0, 15, "#182846");
  dot(0, 0, 8, "#ffdc34");
  c.restore();
  for (const [i, { x, y }] of positions(example(pattern)).entries()) {
    if (removed.includes(i)) continue;
    glow(x, y, 31, "#ff3d68aa");
    dot(x, y, 11, "#321536");
    dot(x, y, 8, "#ff4562");
    dot(x - 2, y - 2, 3, "#ff9293");
  }
  return el;
}
