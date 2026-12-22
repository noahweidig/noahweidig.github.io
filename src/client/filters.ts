/* -------------------------------------------------------------- filters -- */
import { on } from './dom';

const num = (v?: string) => Number(v ?? 0);
const SORTS: Record<string, (a: HTMLElement, b: HTMLElement) => number> = {
  newest: (a, b) => num(b.dataset.date) - num(a.dataset.date),
  oldest: (a, b) => num(a.dataset.date) - num(b.dataset.date),
  title: (a, b) => (a.dataset.title ?? '').localeCompare(b.dataset.title ?? '', 'en'),
  cited: (a, b) => num(b.dataset.cites) - num(a.dataset.cites),
};

export function initFilters() {
  document.querySelectorAll<HTMLElement>('[data-filter-bar]').forEach((bar) => {
    const targetSel = bar.dataset.filterFor;
    if (!targetSel) return;
    const noun = bar.dataset.filterNoun ?? 'items';
    const scopes = Array.from(document.querySelectorAll<HTMLElement>(targetSel));
    const items = scopes.flatMap((s) => Array.from(s.querySelectorAll<HTMLElement>('[data-cats]')));
    const count = bar.querySelector<HTMLElement>('[data-filter-count]');

    const setActive = (value: string) => {
      bar.querySelectorAll<HTMLButtonElement>('button[data-filter]').forEach((b) => {
        b.setAttribute('aria-pressed', String(b.dataset.filter === value));
      });
      let shown = 0;
      items.forEach((item) => {
        const cats = (item.dataset.cats ?? '').split('|').filter(Boolean);
        const match = value === '*' || cats.includes(value);
        item.hidden = !match;
        if (match) shown++;
      });
      scopes.forEach((s) => {
        const any = Array.from(s.querySelectorAll<HTMLElement>('[data-cats]')).some(
          (i) => !i.hidden,
        );
        const section = s.closest<HTMLElement>('[data-filter-section]') ?? s;
        section.hidden = !any;
      });
      if (count) count.textContent = `${shown} ${shown === 1 ? noun.replace(/s$/, '') : noun}`;
      const url = new URL(location.href);
      if (value === '*') url.searchParams.delete('filter');
      else url.searchParams.set('filter', value);
      history.replaceState(history.state, '', url);
    };

    bar.querySelectorAll<HTMLButtonElement>('button[data-filter]').forEach((b) => {
      on(b, 'click', () => setActive(b.dataset.filter!));
    });

    const sort = bar.querySelector<HTMLSelectElement>('select[data-sort]');
    if (sort) {
      /* Sorts within each scope from the server order, so ties stay newest first. */
      const applySort = () => {
        scopes.forEach((s) => {
          s.append(...items.filter((i) => s.contains(i)).sort(SORTS[sort.value]));
        });
      };
      on(sort, 'change', () => {
        applySort();
        const url = new URL(location.href);
        if (sort.value === 'newest') url.searchParams.delete('sort');
        else url.searchParams.set('sort', sort.value);
        history.replaceState(history.state, '', url);
      });
      const wanted = new URL(location.href).searchParams.get('sort');
      const valid = Array.from(sort.options).some((o) => o.value === wanted);
      sort.value = wanted && valid ? wanted : 'newest';
      if (sort.value !== 'newest') applySort();
    }

    const initial = new URL(location.href).searchParams.get('filter');
    const known = Array.from(bar.querySelectorAll<HTMLButtonElement>('button[data-filter]')).map(
      (b) => b.dataset.filter,
    );
    setActive(initial && known.includes(initial) ? initial : '*');
  });
}
