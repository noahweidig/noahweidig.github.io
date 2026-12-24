import type { Message } from './hero-field.worker';

/** Animated Aizawa attractor inside a wireframe sphere, behind the homepage hero. */
function field(cv: HTMLCanvasElement) {
  const root = document.documentElement,
    still = matchMedia('(prefers-reduced-motion: reduce)');
  const worker = new Worker(new URL('./hero-field.worker.ts', import.meta.url), { type: 'module' });
  const send = (m: Message, transfer: Transferable[] = []) => worker.postMessage(m, transfer);
  const palette = () => {
    const css = getComputedStyle(root);
    const token = (name: string) => css.getPropertyValue(name).trim();
    return {
      light: root.dataset.theme === 'light',
      mesh: token('--c-field-mesh'),
      colors: [1, 2, 3, 4, 5, 6].map((n) => token(`--c-field-${n}`)),
    };
  };
  let W = 0,
    H = 0,
    seen = true;
  const run = () => send({ run: seen && !still.matches });
  const size = () => {
    if (W === cv.clientWidth && H === cv.clientHeight) return;
    W = cv.clientWidth;
    H = cv.clientHeight;
    // Caps the buffer at about 3.2 MP (13 MB) on very large screens.
    const d = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3.2e6 / (W * H || 1)));
    send({ size: { W, H, d, vw: innerWidth } });
  };
  // The worker reads the initial width to pick how many lines to trace.
  cv.width = cv.clientWidth;
  const canvas = cv.transferControlToOffscreen();
  send({ canvas, palette: palette() }, [canvas]);
  new MutationObserver(() => send({ palette: palette() })).observe(root, {
    attributeFilter: ['data-theme'],
  });
  new ResizeObserver(size).observe(cv);
  new IntersectionObserver(([e]) => {
    seen = !!e?.isIntersecting;
    run();
  }).observe(cv);
  still.addEventListener('change', run);
  size();
  if (!still.matches) cv.animate({ opacity: [0, 1] }, { duration: 600, easing: 'ease-out' });
  run();
}

const canvas = document.querySelector<HTMLCanvasElement>('[data-hero-field]');
if (canvas && 'transferControlToOffscreen' in canvas) {
  const start = () => field(canvas);
  if ('requestIdleCallback' in window) requestIdleCallback(start, { timeout: 1500 });
  else setTimeout(start, 200);
}
