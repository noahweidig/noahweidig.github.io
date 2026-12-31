/* ------------------------------------------------------ copy, cite menu -- */
import { on } from './dom';

export function initCopy() {
  // A <details> menu stays open on its own; close it on outside click or Escape.
  document.querySelectorAll<HTMLDetailsElement>('[data-cite-menu]').forEach((menu) => {
    on(document, 'click', (ev) => {
      if (!menu.contains(ev.target as Node)) menu.open = false;
    });
    on(document, 'keydown', (ev) => {
      if ((ev as KeyboardEvent).key !== 'Escape' || !menu.open) return;
      menu.open = false;
      menu.querySelector('summary')?.focus();
    });
  });
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    on(btn, 'click', async () => {
      const value = btn.dataset.copy ?? '';
      try {
        await navigator.clipboard.writeText(value);
        // Still showing "Copied" from the last click: reading the labels now would
        // save "Copied" as the text to go back to.
        if (btn.dataset.state === 'copied') return;
        const label = btn.querySelector('[data-copy-label]');
        const prev = label?.textContent ?? '';
        const prevTip = btn.dataset.tip;
        const prevAria = btn.getAttribute('aria-label');
        if (label) label.textContent = 'Copied';
        if (prevTip !== undefined) btn.dataset.tip = 'Copied';
        if (prevAria !== null) btn.setAttribute('aria-label', 'Copied');
        btn.dataset.state = 'copied';
        window.setTimeout(() => {
          if (label) label.textContent = prev;
          if (prevTip !== undefined) btn.dataset.tip = prevTip;
          if (prevAria !== null) btn.setAttribute('aria-label', prevAria);
          delete btn.dataset.state;
        }, 1600);
      } catch {
        /* clipboard blocked — the visible value is still selectable */
      }
    });
  });
}
