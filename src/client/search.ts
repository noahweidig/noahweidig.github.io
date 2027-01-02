/* ---------------------------------------------------------------- fuzzy -- */
import { escapeHtml, on } from './dom';
import { iconSvg } from './icon';

/* Pagefind matches whole words, so "wildfre" or "gldilocks" find nothing. The
   title index in /search-index.json is scored character-by-character and fills
   the gap: an exact run of characters is underlined solid, a loose subsequence
   match gets the wavy underline. */
type Doc = {
  t: string;
  u: string;
  s: string;
  d?: string;
  g?: string[];
  /* Lowercased once at load so a keystroke never re-lowercases the index. */
  lt?: string;
  ld?: string;
  lo?: string;
};
type Span = { start: number; end: number; exact: boolean };
type Hit = { doc: Doc; score: number; spans: Span[] };

let fuzzyIndex: Doc[] | null = null;
let indexPromise: Promise<Doc[]> | null = null;

function loadIndex(): Promise<Doc[]> {
  indexPromise ??= (async () => {
    try {
      const res = await fetch('/search-index.json');
      const docs = (await res.json()) as Doc[];
      for (const d of docs) {
        d.lt = d.t.toLowerCase();
        d.ld = (d.d ?? '').toLowerCase();
        d.lo = `${d.s} ${(d.g ?? []).join(' ')}`.toLowerCase();
      }
      fuzzyIndex = docs;
    } catch {
      fuzzyIndex = [];
    }
    return fuzzyIndex;
  })();
  return indexPromise;
}

/** Contiguous run first, scattered subsequence second, nothing third. */
function scoreTerm(
  term: string,
  text: string,
  lower?: string,
): { score: number; spans: Span[] } | null {
  const hay = lower ?? text.toLowerCase();
  const at = hay.indexOf(term);
  if (at >= 0) {
    // A hit on a word boundary is worth more than one buried mid-word.
    const boundary = at === 0 || /[^a-z0-9]/.test(hay[at - 1] ?? ' ');
    return {
      score: 100 + term.length * 6 + (boundary ? 30 : 0) - at * 0.4,
      spans: [{ start: at, end: at + term.length, exact: true }],
    };
  }

  let i = 0;
  let gaps = 0;
  let last = -1;
  const spans: Span[] = [];
  for (let c = 0; c < hay.length && i < term.length; c++) {
    if (hay[c] !== term[i]) continue;
    if (last >= 0) gaps += c - last - 1;
    spans.push({ start: c, end: c + 1, exact: false });
    last = c;
    i++;
  }
  if (i < term.length) return null;
  // A subsequence spread across the whole string is a weak match; one that is
  // nearly contiguous is close to a typo'd exact hit.
  return { score: Math.max(4, 46 - gaps * 1.4 - (spans[0]?.start ?? 0) * 0.3), spans };
}

/* Typing a page's own address ("cv", "about") should find that page first, even
   when its heading says something else ("Hi, I'm Noah."). Above any title score. */
const ADDRESS_SCORE = 200;
/* The menu calls /tags/ "Topics". */
const ADDRESS_ALIAS: Record<string, string> = { topics: 'tags' };

function scoreDoc(query: string, doc: Doc): Hit | null {
  const hit = scoreText(query, doc);
  const address = query.trim().toLowerCase();
  if (pageKey(doc.u) !== `/${ADDRESS_ALIAS[address] ?? address}/`) return hit;
  return { doc, score: (hit?.score ?? 0) + ADDRESS_SCORE, spans: hit?.spans ?? [] };
}

function scoreText(query: string, doc: Doc): Hit | null {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return null;
  let total = 0;
  const spans: Span[] = [];
  for (const term of terms) {
    const inTitle = scoreTerm(term, doc.t, doc.lt);
    const elsewhere =
      scoreTerm(term, doc.d ?? '', doc.ld) ??
      scoreTerm(term, `${doc.s} ${(doc.g ?? []).join(' ')}`, doc.lo);
    if (!inTitle && !elsewhere) return null;
    if (inTitle) {
      total += inTitle.score;
      spans.push(...inTitle.spans);
    } else if (elsewhere) {
      total += elsewhere.score * 0.35;
    }
  }
  return { doc, score: total / terms.length, spans };
}

const fuzzySearch = (query: string, docs: Doc[], limit: number) =>
  docs
    .map((d) => scoreDoc(query, d))
    .filter((h): h is Hit => h !== null && h.score > 12)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

/** Wraps the scored spans; everything else is escaped as-is. */
function markSpans(text: string, spans: Span[]): string {
  if (!spans.length) return escapeHtml(text);
  const merged = [...spans].sort((a, b) => a.start - b.start);
  let out = '';
  let at = 0;
  for (const s of merged) {
    if (s.start < at) continue;
    out += escapeHtml(text.slice(at, s.start));
    out += `<span class="${s.exact ? 'hit-exact' : 'hit-fuzzy'}">${escapeHtml(
      text.slice(s.start, s.end),
    )}</span>`;
    at = s.end;
  }
  return out + escapeHtml(text.slice(at));
}

/** The same marking for a title Pagefind matched, which returns none of its own. */
const markQuery = (text: string, query: string) => {
  const spans: Span[] = [];
  for (const term of query.toLowerCase().split(/\s+/).filter(Boolean)) {
    const hit = scoreTerm(term, text);
    if (hit) spans.push(...hit.spans);
  }
  return markSpans(text, spans);
};

/* --------------------------------------------------------------- search -- */
type PagefindData = { url: string; meta: Record<string, string>; excerpt: string };
type PagefindResult = { id: string; data: () => Promise<PagefindData> };
type FilterCounts = Record<string, Record<string, number>>;
type Pagefind = {
  search: (
    q: string | null,
    opts?: { filters?: Record<string, { any: string[] }> },
  ) => Promise<{ results: PagefindResult[] }>;
  init?: () => Promise<void>;
};

let pagefind: Pagefind | null = null;
let pagefindFailed = false;

async function loadPagefind(): Promise<Pagefind | null> {
  if (pagefind || pagefindFailed) return pagefind;
  try {
    // Indirect so neither TS nor Vite tries to resolve a bundle that only
    // exists after `pagefind --site dist` runs.
    const url = '/pagefind/pagefind.js';
    pagefind = (await import(/* @vite-ignore */ url)) as unknown as Pagefind;
    return pagefind;
  } catch {
    pagefindFailed = true;
    return null;
  }
}

/** One spelling per page, for matching Pagefind URLs to the title index.
    Trailing slashes are trimmed by hand: a `/+$` regex backtracks on a long
    run of them for no gain. */
const pageKey = (href: string) => {
  let end = href.length;
  while (end > 0 && href[end - 1] === '/') end--;
  return `${href.slice(0, end)}/`;
};

/** Section first, then tags: the coarse facet reads better at the top. */
const FILTER_ORDER = ['section', 'tag'];
const FILTER_LABEL: Record<string, string> = { section: 'Section', tag: 'Tags' };
const SECTION_ICON: Record<string, string> = {
  Projects: 'layers',
  Publications: 'book',
  Awards: 'trophy',
  Experience: 'briefcase',
  Education: 'school',
};
const SECTION_TONE: Record<string, string> = {
  Projects: 'var(--c-accent-ink)',
  Publications: 'var(--c-accent-ink)',
  Awards: 'var(--c-accent-ink)',
};

export function initSearch() {
  const dialog = document.getElementById('site-search') as HTMLDialogElement | null;
  if (!dialog) return;
  const input = dialog.querySelector<HTMLInputElement>('#search-input');
  const out = dialog.querySelector<HTMLElement>('#search-results');
  const rail = dialog.querySelector<HTMLElement>('#search-filters');
  const groups = dialog.querySelector<HTMLElement>('[data-filter-groups]');
  const toggle = dialog.querySelector<HTMLButtonElement>('[data-filter-toggle]');
  const badge = dialog.querySelector<HTMLElement>('[data-filter-count]');
  const status = dialog.querySelector<HTMLElement>('[data-search-status]');
  const clearBtn = dialog.querySelector<HTMLButtonElement>('[data-search-clear]');
  const chipsEl = dialog.querySelector<HTMLElement>('[data-search-chips]');
  const body = dialog.querySelector<HTMLElement>('[data-search-body]');
  if (!chipsEl || !body) return;
  if (!input || !out || !rail || !groups || !toggle || !badge || !clearBtn) return;

  const phone = () => matchMedia('(max-width: 39.99rem)').matches;
  const selected: Record<string, Set<string>> = {};
  let active = -1;
  let token = 0;
  /* The query the rows on screen answer; null once a filter change outdates them. */
  let shown: string | null = null;

  const chosen = () => {
    const out: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(selected)) if (v.size) out[k] = [...v];
    return out;
  };
  const chosenCount = () => Object.values(selected).reduce((n, v) => n + v.size, 0);

  /* ---- results list ---- */
  const options = () => Array.from(out.querySelectorAll<HTMLAnchorElement>('[role="option"]'));

  /* Desktop: one highlight that glides between rows, and a body whose height
     follows its content. Both are inert on phone. */
  const glide = document.createElement('div');
  glide.className =
    'pointer-events-none absolute inset-x-3 top-0 hidden rounded-3xl bg-raised opacity-0 ring-1 ring-accent/40 ring-inset transition-[transform,height,opacity] duration-[260ms] ease-[cubic-bezier(0.3,1.2,0.4,1)] sm:block';
  const setHtml = (html: string) => {
    out.innerHTML = html;
    out.prepend(glide);
    sizeBody();
  };
  const moveGlide = () => {
    const el = options()[active];
    if (phone() || !el) {
      glide.style.opacity = '0';
      return;
    }
    glide.style.opacity = '1';
    glide.style.height = `${el.offsetHeight}px`;
    glide.style.transform = `translateY(${el.offsetTop}px)`;
  };
  function sizeBody() {
    if (phone()) {
      body!.style.height = '';
      return;
    }
    const last = out!.lastElementChild;
    const content =
      last && last !== glide
        ? (last as HTMLElement).offsetTop + (last as HTMLElement).offsetHeight + 12
        : 0;
    body!.style.height = `${Math.min(content, innerHeight * 0.6, 520)}px`;
  }
  on(window, 'resize', () => {
    sizeBody();
    moveGlide();
  });

  const setActive = (i: number) => {
    const list = options();
    if (!list.length) {
      active = -1;
      input.removeAttribute('aria-activedescendant');
      glide.style.opacity = '0';
      return;
    }
    active = (i + list.length) % list.length;
    list.forEach((el, n) => {
      const on = n === active;
      el.setAttribute('aria-selected', String(on));
      el.classList.toggle('max-sm:bg-raised', on);
      if (on) {
        input.setAttribute('aria-activedescendant', el.id);
        // The first row keeps its section heading in view; the body may still be growing.
        if (active === 0) out.scrollTop = 0;
        else el.scrollIntoView({ block: 'nearest' });
      }
    });
    moveGlide();
  };

  const renderResults = (items: PagefindData[], hits: Hit[], q: string) => {
    /* One query paints up to three times as results arrive. A row the reader has
       moved to stays selected through the later paints. */
    const kept = q === shown && active > 0 ? options()[active]?.getAttribute('href') : null;
    const select = () =>
      setActive(
        Math.max(
          0,
          options().findIndex((o) => o.getAttribute('href') === kept),
        ),
      );
    shown = q;
    const seen = new Set(items.map((d) => pageKey(d.url)));

    /* One ranked list rather than two. Pagefind ranks on body text, which puts
       a page whose only tie to the query is a stray initial above the paper the
       reader was actually after; scoring every row's title against the query
       and sorting on that fixes the order without discarding full-text hits. */
    type Row = { href: string; title: string; section: string; sub: string; score: number };

    const rows: Row[] = items.map((d, i) => {
      const title = d.meta.title ?? d.url;
      const titleScore = scoreDoc(q, { t: title, u: d.url, s: d.meta.section ?? '' })?.score ?? 0;
      return {
        href: d.url,
        title: markQuery(title, q),
        section: d.meta.section ?? '',
        sub: d.excerpt,
        // A full-text hit is worth something even when the title says nothing.
        score: titleScore + 24 - i * 0.5,
      };
    });

    for (const h of hits) {
      const href = h.doc.u;
      if (seen.has(pageKey(href))) continue;
      rows.push({
        href,
        title: markSpans(h.doc.t, h.spans),
        section: h.doc.s,
        sub: escapeHtml(h.doc.d ?? ''),
        score: h.score,
      });
    }

    if (!rows.length) {
      setHtml(
        `<p role="presentation" class="px-3 py-10 text-center text-sm text-faint">No matches${
          q ? ` for &ldquo;${escapeHtml(q)}&rdquo;` : ''
        }.</p>`,
      );
      setActive(-1);
      return;
    }

    rows.sort((a, b) => b.score - a.score);
    // Filters alone are a list to browse, so it is complete; a query keeps its best 20.
    const top = q ? rows.slice(0, 20) : rows;
    if (phone()) {
      setHtml(
        top
          .map((r, i) => {
            const chip = r.section
              ? `<span class="chip shrink-0">${escapeHtml(r.section)}</span>`
              : '';
            return `<a id="search-opt-${i}" role="option" aria-selected="false" href="${r.href}"
          class="block rounded-none border-b border-line/60 px-3 py-3.5 transition-colors last:border-b-0 hover:bg-raised">
          <span class="flex flex-col-reverse items-start gap-1.5">
            <span class="text-base font-medium text-ink">${r.title}</span>
            ${chip}
          </span>
          ${r.sub ? `<span class="mt-1 line-clamp-2 text-small leading-relaxed text-dim">${r.sub}</span>` : ''}
        </a>`;
          })
          .join(''),
      );
      select();
      return;
    }

    /* Desktop: grouped by section, groups ordered by their best hit. */
    const order: string[] = [];
    for (const r of top) if (!order.includes(r.section)) order.push(r.section);
    const grouped = order.flatMap((sec) => top.filter((r) => r.section === sec));
    let last: string | null = null;
    setHtml(
      grouped
        .map((r, i) => {
          const head =
            r.section !== last
              ? `<div role="presentation" class="px-3 ${i === 0 ? 'pt-1' : 'pt-3'} pb-1.5 font-mono text-micro tracking-[0.14em] text-faint uppercase">${escapeHtml(r.section || 'Other')}</div>`
              : '';
          last = r.section;
          const tone = SECTION_TONE[r.section] ?? 'var(--c-dim)';
          return `${head}<a id="search-opt-${i}" role="option" aria-selected="false" href="${r.href}" style="--i:${Math.min(i, 20)}"
          class="search-row relative flex h-14 items-center gap-3 rounded-[var(--radius-md)] px-3">
          <span class="grid size-8 shrink-0 place-items-center rounded-lg " style="color:${tone};background:color-mix(in oklab, ${tone} 16%, transparent)">${iconSvg(SECTION_ICON[r.section] ?? 'file', 17, 1.8)}</span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-base text-ink">${r.title}</span>
            ${r.sub ? `<span class="block truncate text-small text-dim">${r.sub}</span>` : ''}
          </span>
          <span class="search-go shrink-0 font-mono text-micro text-faint">open ↵</span>
        </a>`;
        })
        .join(''),
    );
    select();
  };

  /* ---- filter rail ---- */
  /* Desktop chips: "All" plus each section, then the most common tags. */
  const renderChips = (counts: FilterCounts, showCounts: boolean) => {
    const sections = Object.entries(counts.section ?? {}).filter(
      ([v, n]) => n > 0 || selected.section?.has(v),
    );
    const tags = Object.entries(counts.tag ?? {})
      .filter(([v, n]) => n > 0 || selected.tag?.has(v))
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 6);
    const chip = (key: string, value: string, label: string, n: number, on: boolean) =>
      `<button type="button" data-chip-key="${escapeHtml(key)}" data-chip-value="${escapeHtml(value)}" aria-pressed="${on}"
        class="flex shrink-0 items-center gap-1.5 rounded-full border border-line-strong px-3 py-1 text-small whitespace-nowrap text-dim transition-colors hover:bg-raised aria-pressed:border-[var(--c-pill-on)] aria-pressed:bg-[var(--c-pill-on)] aria-pressed:text-[var(--c-pill-on-ink)]">${escapeHtml(label)}${
          showCounts ? `<span class="font-mono text-micro">${n}</span>` : ''
        }</button>`;
    const total = sections.reduce((n, [, c]) => n + c, 0);
    chipsEl.innerHTML =
      chip('', '', 'All', total, !selected.section?.size) +
      sections
        .map(([v, n]) => chip('section', v, v, n, selected.section?.has(v) ?? false))
        .join('') +
      (tags.length ? '<span class="mx-1 w-px shrink-0 self-stretch bg-line-strong"></span>' : '') +
      tags.map(([v, n]) => chip('tag', v, v, n, selected.tag?.has(v) ?? false)).join('');
    chipsEl.style.display = sections.length || tags.length ? '' : 'none';
  };

  /* The counts cover the whole site, so they are hidden while there is a text
     query: they would not match what a click returns. */
  const renderFilters = (counts: FilterCounts, showCounts: boolean) => {
    renderChips(counts, showCounts);
    const keys = FILTER_ORDER.filter((k) => counts[k] && Object.keys(counts[k]!).length);
    if (!keys.length) {
      groups.innerHTML = '<p class="text-small text-faint">No filters available.</p>';
      return;
    }
    /* The buttons are rebuilt below. Without this, the one just pressed is gone
       and keyboard focus drops to the top of the page. */
    const focused = groups.contains(document.activeElement)
      ? { ...(document.activeElement as HTMLElement).dataset }
      : null;
    groups.innerHTML = keys
      .map((key) => {
        const values = Object.entries(counts[key]!)
          // A zero-count value is unreachable from the current query, but one
          // already ticked stays listed so it can be un-ticked.
          .filter(([v, n]) => n > 0 || selected[key]?.has(v))
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
        if (!values.length) return '';
        return `<div>
          <h3 class="font-mono text-micro tracking-[0.14em] text-faint uppercase">${FILTER_LABEL[key] ?? key}</h3>
          <ul class="mt-2 grid gap-0.5">
            ${values
              .map(([value, n]) => {
                const on = selected[key]?.has(value) ?? false;
                return `<li><button type="button" data-filter-key="${escapeHtml(key)}" data-filter-value="${escapeHtml(value)}"
                  aria-pressed="${on}"
                  class="flex w-full items-center gap-2 rounded px-1.5 py-1 text-left text-small transition-colors hover:bg-line/60 ${
                    on ? 'text-accent-ink' : 'text-dim'
                  }">
                  <span class="grid h-3.5 w-3.5 shrink-0 place-items-center rounded-[3px] border ${
                    on ? 'border-accent bg-accent text-accent-contrast' : 'border-line-strong'
                  }">${on ? iconSvg('check', 10, 3.5) : ''}</span>
                  <span class="min-w-0 flex-1 truncate">${escapeHtml(value)}</span>
                  ${showCounts ? `<span class="shrink-0 font-mono text-micro text-faint">${n}</span>` : ''}
                </button></li>`;
              })
              .join('')}
          </ul>
        </div>`;
      })
      .join('');
    if (!focused) return;
    const buttons = [...groups.querySelectorAll<HTMLButtonElement>('[data-filter-key]')];
    const same = buttons.find(
      (b) =>
        b.dataset.filterKey === focused.filterKey && b.dataset.filterValue === focused.filterValue,
    );
    (same ?? buttons[0] ?? input).focus({ preventScroll: true });
  };

  const syncBadge = () => {
    const n = chosenCount();
    badge.hidden = n === 0;
    badge.textContent = String(n);
  };

  /* ---- the one query path ---- */
  /* Filters are applied to the in-memory title index; `skip` leaves one facet
     out so its own counts show what ticking another value would give. */
  const matchDocs = (docs: Doc[], skip?: string) =>
    docs.filter(
      (d) =>
        (skip === 'section' || !selected.section?.size || selected.section.has(d.s)) &&
        (skip === 'tag' || !selected.tag?.size || (d.g ?? []).some((t) => selected.tag!.has(t))),
    );
  const indexCounts = (docs: Doc[]): FilterCounts => {
    const section: Record<string, number> = {};
    const tag: Record<string, number> = {};
    for (const d of matchDocs(docs, 'section'))
      if (d.s !== 'Page') section[d.s] = (section[d.s] ?? 0) + 1;
    for (const d of matchDocs(docs, 'tag')) for (const t of d.g ?? []) tag[t] = (tag[t] ?? 0) + 1;
    return { section, tag };
  };
  const fuzzyNow = (q: string) => (fuzzyIndex && q ? fuzzySearch(q, matchDocs(fuzzyIndex), 8) : []);

  const cache = new Map<string, { all: PagefindData[]; total: number }>();

  /* Keystroke path: no network, no debounce. Paints title-index hits at once
     when the index is already in memory; `run` follows with full text. */
  const fast = () => {
    const q = input.value.trim();
    ++token;
    const hits = fuzzyNow(q);
    if (hits.length) renderResults([], hits, q);
  };

  const run = async () => {
    const q = input.value.trim();
    const blank = !q && !chosenCount();
    dialog.toggleAttribute('data-search-blank', blank);
    dialog.toggleAttribute('data-search-idle', blank && !!rail.hidden);
    const mine = ++token;
    const filters = chosen();
    const hasFilters = Object.keys(filters).length > 0;
    const docs = await loadIndex();
    if (mine !== token) return;

    // Always from the index. Pagefind's own counts cover only the facets a search
    // has already filtered on, and leave out every section but the chosen one.
    renderFilters(indexCounts(docs), !q);
    syncBadge();

    if (!q) {
      if (!hasFilters) {
        setHtml(
          '<p class="px-3 py-10 text-center text-sm text-faint">Type to search, or pick a filter.</p>',
        );
        setActive(-1);
        shown = q;
        if (status) status.textContent = '';
        return;
      }
      // Empty box plus ticked facets: answered entirely from memory.
      const all = matchDocs(docs);
      renderResults(
        [],
        all.map((doc) => ({ doc, score: 1, spans: [] })),
        '',
      );
      if (status) status.textContent = `${all.length} result${all.length === 1 ? '' : 's'}`;
      return;
    }

    const hits = fuzzyNow(q);
    const pf = await loadPagefind();
    if (mine !== token) return;
    if (!pf) {
      // Dev has no Pagefind bundle; the title index still answers most queries.
      renderResults([], hits, q);
      return;
    }

    const key = `${q}\u0000${JSON.stringify(filters)}`;
    const done = (all: PagefindData[], total: number) => {
      // Title hits Pagefind also returned are dropped here, so the count below
      // matches the rows on screen.
      const found = new Set(all.map((d) => pageKey(d.url)));
      const merged = all.length >= 12 ? [] : hits.filter((h) => !found.has(pageKey(h.doc.u)));
      renderResults(all, merged, q);
      if (status) {
        const n = total + merged.length;
        status.textContent = `${n} result${n === 1 ? '' : 's'}`;
      }
    };

    const hit = cache.get(key);
    if (hit) return done(hit.all, hit.total);

    // Pagefind requires every value in a plain list; `any` matches the title index.
    const { results } = await pf.search(q, {
      filters: Object.fromEntries(Object.entries(filters).map(([k, any]) => [k, { any }])),
    });
    if (mine !== token) return;
    // First paint needs only a few fragments; the rest load behind it.
    const head = await Promise.all(results.slice(0, 8).map((r) => r.data()));
    if (mine !== token) return;
    done(head, results.length);
    if (results.length <= 8) {
      cache.set(key, { all: head, total: results.length });
      return;
    }
    const rest = await Promise.all(results.slice(8, 20).map((r) => r.data()));
    const all = [...head, ...rest];
    cache.set(key, { all, total: results.length });
    if (cache.size > 50) cache.delete(cache.keys().next().value!);
    if (mine === token) done(all, results.length);
  };

  const syncClear = () => {
    clearBtn.hidden = input.value === '';
  };

  /* ---- open / close ---- */
  let lastFocused: HTMLElement | null = null;
  /* iOS Safari ignores overflow:hidden on <html>, so on phones the page is
     pinned with position:fixed (CSS) and its scroll position restored on close. */
  let lockedY: number | null = null;
  const lockPage = () => {
    if (lockedY !== null || !matchMedia('(max-width: 39.99rem)').matches) return;
    lockedY = scrollY;
    document.documentElement.style.setProperty('--search-lock-y', `-${lockedY}px`);
    document.documentElement.dataset.searchLock = '';
  };
  const unlockPage = () => {
    if (lockedY === null) return;
    delete document.documentElement.dataset.searchLock;
    document.documentElement.style.removeProperty('--search-lock-y');
    scrollTo({ top: lockedY, behavior: 'instant' });
    lockedY = null;
  };
  const open = () => {
    // The image viewer makes the rest of the page inert, this dialog included:
    // opened then, it would cover the page and take no input.
    if (dialog.closest('[inert]')) return;
    lastFocused = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    lockPage();
    document.documentElement.dataset.searchActive = '';
    syncClear();
    input.focus();
    input.select();
    warm();
    void run();
  };
  const close = () => {
    if (!dialog.open) return;
    dialog.close();
    lastFocused?.focus();
  };
  on(dialog, 'cancel', (ev) => {
    ev.preventDefault();
    close();
  });

  on(dialog, 'close', () => {
    delete document.documentElement.dataset.searchActive;
    unlockPage();
  });
  document.querySelectorAll('[data-search-open]').forEach((b) => on(b, 'click', open));
  dialog.querySelectorAll('[data-search-close]').forEach((b) => on(b, 'click', close));
  on(dialog, 'click', (ev) => {
    /* The path is fixed at dispatch. A filter button that `run()` has already
       re-rendered is detached by now, so `target.closest()` would miss the panel. */
    const panel = dialog.querySelector('[data-search-panel]');
    if (!panel || !ev.composedPath().includes(panel)) close();
  });
  on(document, 'keydown', (ev) => {
    const e = ev as KeyboardEvent;
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !isTyping(e.target))) {
      e.preventDefault();
      open();
    }
  });

  /* ---- keyboard ---- */
  /* Enter can arrive before the results for what was just typed. Wait for them
     rather than open a row left over from the previous query. */
  const openActive = async () => {
    if (shown !== input.value.trim()) {
      window.clearTimeout(timer);
      await run();
      if (!dialog.open || shown !== input.value.trim()) return;
    }
    options()[active]?.click();
  };
  on(input, 'keydown', (ev) => {
    const e = ev as KeyboardEvent;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(active + 1);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(active - 1);
    } else if (e.key === 'Home' && options().length) {
      e.preventDefault();
      setActive(0);
    } else if (e.key === 'End' && options().length) {
      e.preventDefault();
      setActive(options().length - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      void openActive();
    }
  });

  let timer: number | undefined;
  on(input, 'input', () => {
    syncClear();
    fast();
    window.clearTimeout(timer);
    timer = window.setTimeout(run, 90);
  });

  /* The small title index loads on idle. Pagefind and its wasm wait until the
     visitor reaches for search: pointer or focus on the button, or opening it. */
  const warm = () => {
    void loadIndex();
    void loadPagefind().then((p) => p?.init?.());
  };
  if ('requestIdleCallback' in window) requestIdleCallback(() => void loadIndex());
  else setTimeout(() => void loadIndex(), 2000);
  document.querySelectorAll('[data-search-open]').forEach((b) => {
    on(b, 'pointerenter', warm, { once: true });
    on(b, 'focus', warm, { once: true });
  });

  on(clearBtn, 'click', () => {
    input.value = '';
    syncClear();
    input.focus();
    void run();
  });

  /* ---- filter rail wiring ---- */
  const setRail = (openRail: boolean) => {
    rail.hidden = !openRail;
    dialog.toggleAttribute('data-filters-open', openRail);
    toggle.setAttribute('aria-expanded', String(openRail));
    void run();
  };
  on(toggle, 'click', () => setRail(!!rail.hidden));

  on(chipsEl, 'click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-chip-key]');
    if (!btn) return;
    const key = btn.dataset.chipKey!;
    const value = btn.dataset.chipValue!;
    if (!key) selected.section?.clear();
    else {
      const set = (selected[key] ??= new Set());
      if (set.has(value)) set.delete(value);
      else {
        // A page has one section, so section chips pick one at a time.
        if (key === 'section') set.clear();
        set.add(value);
      }
    }
    shown = null;
    input.focus();
    void run();
  });

  on(out, 'mousemove', (ev) => {
    if (phone()) return;
    const el = (ev.target as HTMLElement).closest<HTMLElement>('[role="option"]');
    const i = el ? options().indexOf(el as HTMLAnchorElement) : -1;
    if (i >= 0 && i !== active) setActive(i);
  });

  on(groups, 'click', (ev) => {
    const btn = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-filter-key]');
    if (!btn) return;
    const key = btn.dataset.filterKey!;
    const value = btn.dataset.filterValue!;
    const set = (selected[key] ??= new Set());
    if (set.has(value)) set.delete(value);
    else {
      if (key === 'section') set.clear();
      set.add(value);
    }
    shown = null;
    void run();
  });
}

const isTyping = (t: EventTarget | null) =>
  t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName);
