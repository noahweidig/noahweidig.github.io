type Vec = [number, number, number];
const THEMES = {
  dark: {
    rgb: '13,13,13',
    mesh: 'rgba(140,170,210,0.11)',
    colors: ['#1e68cc', '#4aa3ff', '#2dd4bf', '#8b7cf6', '#1e68cc', '#86b8f3'],
    blend: 'lighter' as GlobalCompositeOperation,
    glow: 0.14,
  },
  light: {
    rgb: '255,255,255',
    mesh: 'rgba(40,70,120,0.11)',
    colors: ['#1e68cc', '#3b8ae0', '#0f766e', '#6d4fd6', '#1e68cc', '#5b9bd8'],
    blend: 'source-over' as GlobalCompositeOperation,
    glow: 0.1,
  },
};

/** Animated Aizawa attractor inside a wireframe sphere, behind the homepage hero. */
function field(cv: HTMLCanvasElement) {
  const root = document.documentElement;
  const g = cv.getContext('2d')!,
    still = matchMedia('(prefers-reduced-motion: reduce)');
  const N = cv.clientWidth < 700 ? 90 : 160,
    LEN = 260,
    DT = 0.0125,
    A = 0.95,
    B = 0.2,
    C = 0.7,
    D = 3.5,
    E = 0.25 / 4,
    F = 0.1;
  let W = 0,
    H = 0,
    raf = 0,
    seen = true,
    last = 0,
    time = 0,
    seed = 5;
  let T = THEMES.dark;
  const theme = () => {
    T = root.dataset.theme === 'light' ? THEMES.light : THEMES.dark;
  };
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const lines = Array.from({ length: N }, (_, i) => ({
    p: new Float32Array(LEN * 3),
    v: 0.85 + rnd() * 0.3,
    c: i % 6,
    a: 0.3 + rnd() * 0.5,
    q: [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5] as Vec,
  }));
  type Line = (typeof lines)[number];
  const step = (l: Line) => {
    const [x, y, z] = l.q,
      h = DT * l.v;
    l.q = [
      x + h * ((z - B) * x - D * y),
      y + h * (D * x + (z - B) * y),
      z + h * (C + A * z - (z * z * z) / 3 - (x * x + y * y) * (1 + E * z) + F * z * x * x * x),
    ];
    if (!(Math.hypot(...l.q) < 4.5)) l.q = [0.1, 0, 0];
  };
  const push = (l: Line) => {
    step(l);
    l.p.copyWithin(3, 0, (LEN - 1) * 3);
    l.p.set(l.q, 0);
  };
  lines.forEach((l, i) => {
    for (let n = 0; n < (i / N) * 3000; n++) step(l);
    for (let n = 0; n < LEN; n++) push(l);
  });

  // icosphere wireframe
  const t = (1 + Math.sqrt(5)) / 2,
    unit = (v: number[]) => v.map((n) => n / Math.hypot(...v)) as Vec;
  const V = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map(unit);
  let faces = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  const mid = new Map<string, number>();
  const half = (a: number, b: number) => {
    const k = a < b ? `${a},${b}` : `${b},${a}`;
    if (!mid.has(k)) mid.set(k, V.push(unit(V[a].map((n, i) => n + V[b][i]))) - 1);
    return mid.get(k)!;
  };
  for (let s = 0; s < 3; s++)
    faces = faces.flatMap(([a, b, c]) => {
      const x = half(a, b),
        y = half(b, c),
        z = half(c, a);
      return [
        [a, x, z],
        [b, y, x],
        [c, z, y],
        [x, y, z],
      ];
    });
  const edges = [
    ...new Set(
      faces.flatMap(([a, b, c]) =>
        [
          [a, b],
          [b, c],
          [c, a],
        ].map((e) => e.sort((m, n) => m! - n!).join()),
      ),
    ),
  ].map((e) => e.split(',').map(Number) as [number, number]);
  const ball = V.map((v) => v.map((n) => n * 6) as Vec);

  // camera flight: [position, target]
  const shots: [Vec, Vec][] = [
    [
      [-1.6, 1.45, -2.6],
      [0.15, -0.1, 0.85],
    ],
    [
      [0.3, 1.9, -1.3],
      [0, 0, -0.4],
    ],
    [
      [1.9, 1.2, -2.4],
      [0.1, 0.1, 0.6],
    ],
    [
      [0.2, 2.4, 0.3],
      [0, 0, 0],
    ],
    [
      [1.2, -0.6, 2.4],
      [0.1, 0, 0.45],
    ],
    [
      [-1.5, 0.1, -1.5],
      [0, 0, 0],
    ],
  ];
  let eye: Vec,
    rt: Vec,
    up: Vec,
    fw: Vec,
    f = 0;
  const sub = (a: Vec, b: Vec) => a.map((n, i) => n - b[i]!) as Vec,
    cross = (a: Vec, b: Vec): Vec => [
      a[1] * b[2] - a[2] * b[1],
      a[2] * b[0] - a[0] * b[2],
      a[0] * b[1] - a[1] * b[0],
    ];
  const aim = () => {
    const s = time / 24,
      i = Math.floor(s) % shots.length,
      a = shots[i]!,
      b = shots[(i + 1) % shots.length]!;
    const k = s % 1,
      e = k * k * k * (k * (k * 6 - 15) + 10),
      mix = (j: 0 | 1) => a[j].map((n, q) => n + (b[j][q]! - n) * e) as Vec;
    eye = mix(0);
    eye[0] += Math.sin(time * 0.11) * 0.25;
    fw = unit(sub(mix(1), eye));
    rt = unit(cross(fw, [0, 1, 0]));
    up = cross(rt, fw);
    f = Math.max(W, H) * 0.62;
  };
  const cam = (x: number, y: number, z: number): Vec => {
    const a = x - eye[0],
      b = y - eye[1],
      c = z - eye[2];
    return [
      a * rt[0] + b * rt[1] + c * rt[2],
      a * up[0] + b * up[1] + c * up[2],
      a * fw[0] + b * fw[1] + c * fw[2],
    ];
  };
  const to = (p: Vec): [number, number] => [W / 2 + (p[0] / p[2]) * f, H / 2 - (p[1] / p[2]) * f];

  function draw() {
    aim();
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = `rgb(${T.rgb})`;
    g.fillRect(0, 0, W, H);
    const P = ball.map((v) => cam(...v));
    g.beginPath();
    for (const [a, b] of edges) {
      const p = P[a]!,
        q = P[b]!;
      if (p[2] > 0.3 && q[2] > 0.3) {
        g.moveTo(...to(p));
        g.lineTo(...to(q));
      }
    }
    g.strokeStyle = T.mesh;
    g.lineWidth = 1;
    g.stroke();
    g.globalCompositeOperation = T.blend;
    for (const l of lines) {
      g.strokeStyle = T.colors[l.c]!;
      for (let part = 0; part < 4; part++) {
        g.beginPath();
        let pen = false;
        for (let i = (part * LEN) / 4; i <= Math.min(LEN - 1, ((part + 1) * LEN) / 4); i++) {
          const c = cam(l.p[i * 3]!, l.p[i * 3 + 1]!, l.p[i * 3 + 2]!);
          if (c[2] < 0.25) {
            pen = false;
            continue;
          }
          if (pen) g.lineTo(...to(c));
          else g.moveTo(...to(c));
          pen = true;
        }
        const a = l.a * (1 - part / 4) ** 1.2;
        if (part < 2) {
          g.globalAlpha = a * T.glow;
          g.lineWidth = 5;
          g.stroke();
        }
        g.globalAlpha = a;
        g.lineWidth = 1.1;
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    g.globalCompositeOperation = 'source-over';
    const r = g.createRadialGradient(W / 2, H * 0.42, 0, W / 2, H * 0.42, Math.min(W * 0.55, 480));
    r.addColorStop(0, `rgba(${T.rgb},0.85)`);
    r.addColorStop(0.6, `rgba(${T.rgb},0.6)`);
    r.addColorStop(1, `rgba(${T.rgb},0)`);
    g.fillStyle = r;
    g.fillRect(0, 0, W, H);
  }
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 1.5);
    W = cv.clientWidth;
    H = cv.clientHeight;
    cv.width = W * d;
    cv.height = H * d;
    g.setTransform(d, 0, 0, d, 0, 0);
    draw();
  };
  const loop = (now: number) => {
    raf = 0;
    if (!seen || still.matches || !cv.isConnected) return;
    if (now - last > 32) {
      last = now;
      time += 0.033;
      for (const l of lines) {
        push(l);
        push(l);
      }
      draw();
    }
    raf = requestAnimationFrame(loop);
  };
  const go = () => {
    if (!raf) raf = requestAnimationFrame(loop);
  };
  const ro = new ResizeObserver(size),
    io = new IntersectionObserver(([e]) => {
      seen = !!e?.isIntersecting;
      if (seen) go();
    });
  theme();
  new MutationObserver(() => {
    theme();
    draw();
  }).observe(root, { attributeFilter: ['data-theme'] });
  ro.observe(cv);
  io.observe(cv);
  still.addEventListener('change', go);
  size();
  go();
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-hero-field]');
if (canvas) {
  const start = () => field(canvas);
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 200);
}
