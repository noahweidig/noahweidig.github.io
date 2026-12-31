/**
 * Screenshots every project's live site into the card art the projects grid
 * and the research-areas panel use, so a tool that changes doesn't keep
 * showing the picture it had the day it shipped.
 *
 *   node scripts/generate/project-shots.mjs [slug ...]
 *
 * The URL comes from the entry's own frontmatter — the first `links:` entry
 * that points somewhere http(s) — so adding a project needs no edit here.
 * SKIP lists the few whose page can't be shot unattended; those keep the
 * hand-made image already committed.
 *
 * Every consumer of these files crops 16:10 from the top: ProjectCard and
 * ResearchAreas both render `aspect-16/10 object-cover object-top`, and the
 * `<img>` inside each index.md declares 1600×1000. So one 1600×1000 frame is
 * the whole set of sizes the site needs — the og:image cards are drawn by
 * the sitewide card and never use a screenshot.
 *
 * Each raw shot is then framed (frame()): the screenshot rising from the
 * bottom edge of a two-stop gradient with film grain. The gradient comes from
 * PALETTE in lib/frame.mjs, picked by slug so a project keeps its colour run to run.
 *
 * Written to src/assets/albums/projects/<slug>.webp for Astro <Image>.
 *
 * The same run also refreshes public/media/noahweidigcom.webp, the README's
 * own demo image — a plain 2732×2048 (1366×1024 at deviceScaleFactor 2) shot
 * of the live homepage, so the README doesn't keep showing a stale design.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import sharp from 'sharp';
import { readFrontmatter } from '../lib/frontmatter.mjs';
import { paletteFor } from '../lib/frame.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const projectsDir = path.join(root, 'src/content/projects');
const assetsDir = path.join(root, 'src/assets/albums/projects');
const readmeShotPath = path.join(root, 'public/media/noahweidigcom.webp');
const rawDir = path.join(root, 'scripts/generate/raw-shots');
const README_URL = 'https://noahweidig.com';

// 16:10 at the width the largest `widths` step asks for (1200) plus headroom,
// matching the dimensions every index.md already declares.
const WIDTH = 1600;
const HEIGHT = 1000;
const QUALITY = 88;

// Projects whose linked page can't be screenshotted unattended. Their
// hand-made unframed image lives in raw-shots/<slug>.webp and is framed each run.
const SKIP = {
  roads: 'links to a third-party catalog page, not a site of mine',
  wuirisk: 'Earth Engine app: the viewer signs in and renders far past load',
};

// Seconds to let a page settle after load, per slug. Anything map- or
// chart-heavy paints well after the network goes quiet.
const SETTLE = { default: 3000, maplab: 6000, maps: 6000, wildfire: 6000, quickplot: 5000 };

const GRAIN =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.9' numOctaves='2'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='.18'/%3E%3C/svg%3E";

/** Composites a raw screenshot into the framed card art. */
async function frame(browser, slug, shot, mime = 'image/png') {
  const [light, deep] = paletteFor(slug);
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    await page.setContent(
      `<!doctype html><style>
        html,body{margin:0;width:${WIDTH}px;height:${HEIGHT}px;overflow:hidden}
        body{position:relative;display:flex;align-items:flex-end;justify-content:center;
          background:linear-gradient(180deg,${light},${deep})}
        body::after{content:"";position:absolute;inset:0;background:url("${GRAIN}");
          mix-blend-mode:overlay;pointer-events:none}
        .win{width:84%;max-height:80%;border-radius:20px 20px 0 0;overflow:hidden;
          box-shadow:0 -20px 90px -10px rgba(0,0,0,.4)}
        img{display:block;width:100%}
      </style><div class="win">
      <img src="data:${mime};base64,${shot.toString('base64')}"></div>`,
      { waitUntil: 'load' },
    );
    return await page.screenshot({ type: 'webp', quality: QUALITY, captureBeyondViewport: false });
  } finally {
    await page.close();
  }
}

/** True when a screenshot is one flat color: the page loaded but never drew. */
async function isBlank(shot) {
  const { channels } = await sharp(shot).stats();
  return channels.every((c) => c.stdev < 1);
}

/** First http(s) `href` in the entry's `links` list. */
function shotUrl(raw) {
  const links = readFrontmatter(raw).links ?? [];
  return links.map((l) => l?.href).find((h) => /^https?:\/\//.test(h)) ?? null;
}

async function shoot(browser, slug, url) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    // The committed shots are all dark-theme, and every site of mine follows
    // the visitor's scheme; asking for dark keeps the set consistent.
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: 'dark' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ]);
    await page.goto(url, { waitUntil: 'networkidle2', timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    // Scrollbars and a mid-animation carousel are the two things that make an
    // otherwise identical shot differ run to run.
    await page.addStyleTag({
      content: `::-webkit-scrollbar{display:none!important}
                *,*::before,*::after{animation-play-state:paused!important;transition:none!important}`,
    });
    await new Promise((r) => setTimeout(r, SETTLE[slug] ?? SETTLE.default));

    const raw = await page.screenshot({ type: 'png', captureBeyondViewport: false });
    // Thrown, so the caller warns and the committed image stays.
    if (await isBlank(raw)) throw new Error('the page rendered blank');
    fs.writeFileSync(path.join(assetsDir, `${slug}.webp`), await frame(browser, slug, raw));
  } finally {
    await page.close();
  }
}

/** Shoots the live homepage for the README's demo image, at 2x the site's own 1366-wide desktop breakpoint. */
async function shootReadme(browser) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1366, height: 1024, deviceScaleFactor: 2 });
    await page.emulateMediaFeatures([
      { name: 'prefers-color-scheme', value: 'dark' },
      { name: 'prefers-reduced-motion', value: 'reduce' },
    ]);
    await page.goto(README_URL, { waitUntil: 'networkidle2', timeout: 60_000 });
    await page.evaluate(() => document.fonts.ready);
    await page.addStyleTag({
      content: `::-webkit-scrollbar{display:none!important}
                *,*::before,*::after{animation-play-state:paused!important;transition:none!important}`,
    });
    await new Promise((r) => setTimeout(r, SETTLE.default));

    const buf = await page.screenshot({
      type: 'webp',
      quality: QUALITY,
      captureBeyondViewport: false,
    });
    fs.writeFileSync(readmeShotPath, buf);
    console.log(`✓ readme ← ${README_URL}`);
  } catch (err) {
    console.log(`::warning::readme not refreshed (${README_URL}): ${err.message}`);
  } finally {
    await page.close();
  }
}

async function main() {
  const only = process.argv.slice(2).filter((a) => !a.startsWith('--'));
  const slugs = (only.length ? only : fs.readdirSync(projectsDir).sort()).filter((slug) =>
    fs.existsSync(path.join(projectsDir, slug, 'index.md')),
  );

  fs.mkdirSync(assetsDir, { recursive: true });

  const browser = await puppeteer.launch({
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--hide-scrollbars'],
    ...(process.env.PUPPETEER_EXECUTABLE_PATH
      ? { executablePath: process.env.PUPPETEER_EXECUTABLE_PATH }
      : {}),
  });

  let done = 0;
  const failed = [];
  try {
    for (const slug of slugs) {
      if (SKIP[slug] && !only.includes(slug)) {
        const raw = path.join(rawDir, `${slug}.webp`);
        if (fs.existsSync(raw)) {
          const buf = await frame(browser, slug, fs.readFileSync(raw), 'image/webp');
          fs.writeFileSync(path.join(assetsDir, `${slug}.webp`), buf);
          console.log(`✓ ${slug} framed from raw-shots — ${SKIP[slug]}`);
        } else {
          console.log(`· ${slug} skipped — ${SKIP[slug]}`);
        }
        continue;
      }
      const url = shotUrl(fs.readFileSync(path.join(projectsDir, slug, 'index.md'), 'utf8'));
      if (!url) {
        console.log(`· ${slug} skipped — no http link in frontmatter`);
        continue;
      }
      try {
        await shoot(browser, slug, url);
        done += 1;
        console.log(`✓ ${slug} ← ${url}`);
      } catch (err) {
        failed.push(slug);
        // A single unreachable site shouldn't cost the whole run: its old
        // image is left untouched and the rest still refresh.
        console.log(`::warning::${slug} not refreshed (${url}): ${err.message}`);
      }
    }
    if (only.length === 0 || only.includes('readme')) {
      await shootReadme(browser);
    }
  } finally {
    await browser.close();
  }

  console.log(`${done} refreshed, ${failed.length} failed`);
  // Only a run that got nothing is a real failure — that means the browser or
  // the network, not one site being down.
  if (done === 0 && failed.length > 0) {
    console.error('::error::every project screenshot failed');
    process.exitCode = 1;
  }
}

await main();
