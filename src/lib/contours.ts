/* Build-time topographic contours for the hero: a seeded sum of Gaussian hills,
   traced with marching squares into one path per level. Deterministic. */
export interface Contour {
  d: string;
  index: boolean;
}

export function contours(w = 1200, h = 520, cols = 96, rows = 42, seed = 11): Contour[] {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const hills = Array.from({ length: 14 }, () => ({
    x: rnd(),
    y: rnd(),
    r: 0.08 + rnd() * 0.22,
    h: (rnd() - 0.35) * 1.4,
  }));
  const height = (x: number, y: number) =>
    hills.reduce((t, k) => t + k.h * Math.exp(-((x - k.x) ** 2 + (y - k.y) ** 2) / (k.r * k.r)), 0);

  const f: number[][] = [];
  for (let j = 0; j <= rows; j++) {
    f[j] = [];
    for (let i = 0; i <= cols; i++) f[j][i] = height(i / cols, (j / rows) * 0.45 + 0.05);
  }

  const out: Contour[] = [];
  for (let k = 0; k < 26; k++) {
    const v = -0.6 + k * 0.07;
    let d = '';
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = f[j][i];
        const b = f[j][i + 1];
        const c = f[j + 1][i + 1];
        const e = f[j + 1][i];
        const p: [number, number][] = [];
        const lerp = (x0: number, y0: number, x1: number, y1: number, q0: number, q1: number) => {
          const t = (v - q0) / (q1 - q0);
          p.push([((x0 + (x1 - x0) * t) * w) / cols, ((y0 + (y1 - y0) * t) * h) / rows]);
        };
        if (a > v !== b > v) lerp(i, j, i + 1, j, a, b);
        if (b > v !== c > v) lerp(i + 1, j, i + 1, j + 1, b, c);
        if (e > v !== c > v) lerp(i, j + 1, i + 1, j + 1, e, c);
        if (a > v !== e > v) lerp(i, j, i, j + 1, a, e);
        for (let n = 0; n + 1 < p.length; n += 2) {
          d += `M${p[n][0].toFixed(1)} ${p[n][1].toFixed(1)}L${p[n + 1][0].toFixed(1)} ${p[n + 1][1].toFixed(1)}`;
        }
      }
    }
    if (d) out.push({ d, index: k % 5 === 0 });
  }
  return out;
}
