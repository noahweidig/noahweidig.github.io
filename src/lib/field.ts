/* Build-time still of the homepage attractor field, used as a CSS mask. */
type Vec = [number, number, number];

export function fieldSvg(w = 1200, h = 520): string {
  const unit = (v: Vec) => v.map((n) => n / Math.hypot(...v)) as Vec;
  const cross = (a: Vec, b: Vec): Vec => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
  const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const eye: Vec = [-1.6, 1.45, -2.6];
  const fw = unit([1.75, -1.55, 3.45]);
  const rt = unit(cross(fw, [0, 1, 0]));
  const up = cross(rt, fw);
  const f = w * 0.62;
  const project = (p: Vec) => {
    const d = p.map((n, i) => n - eye[i]!) as Vec;
    const z = dot(d, fw);
    if (z < 0.25) return null;
    return `${(w / 2 + (dot(d, rt) / z) * f).toFixed(1)} ${(h / 2 - (dot(d, up) / z) * f).toFixed(1)}`;
  };
  const path = (points: (string | null)[], opacity: number) => {
    let d = '';
    let pen = false;
    for (const p of points) {
      if (p) d += (pen ? 'L' : 'M') + p;
      pen = !!p;
    }
    return `<path d="${d}" stroke-opacity="${opacity.toFixed(2)}"/>`;
  };

  let seed = 5;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const step = ([x, y, z]: Vec): Vec => {
    const t = 0.0125;
    return [
      x + t * ((z - 0.2) * x - 3.5 * y),
      y + t * (3.5 * x + (z - 0.2) * y),
      z + t * (0.7 + 0.95 * z - z ** 3 / 3 - (x * x + y * y) * (1 + 0.0625 * z) + 0.1 * z * x ** 3),
    ];
  };
  const lines = 60;
  let out = '';
  for (let i = 0; i < lines; i++) {
    let p: Vec = [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5];
    for (let n = 0; n < (i / lines) * 3000; n++) p = step(p);
    const points: (string | null)[] = [];
    for (let n = 0; n < 240; n++) {
      p = step(p);
      if (n % 2 === 0) points.push(project(p));
    }
    const a = 0.35 + rnd() * 0.65;
    out += path(points.slice(0, 61), a * 0.4) + path(points.slice(60), a);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" fill="none" stroke="black" stroke-width="1.3">${out}</svg>`;
}
