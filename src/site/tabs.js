// Switches between the sides' summaries, and tells the article list which side is open. Without this script
// the first open summary stays visible.
for (const list of document.querySelectorAll('[role=tablist]')) {
  const tabs = [...list.querySelectorAll('[role=tab]:not(:disabled)')];
  const show = tab => {
    for (const t of tabs) {
      const on = t === tab;
      t.setAttribute('aria-selected', String(on));
      t.tabIndex = on ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
    }
    // The comparison is of all the sides, so it leaves the article list as it is.
    if (tab.dataset.side) tab.dispatchEvent(new CustomEvent('sidechange', { bubbles: true, detail: tab.dataset.side }));
  };
  for (const tab of tabs) tab.addEventListener('click', () => show(tab));
  list.addEventListener('keydown', e => {
    // The page reads right to left, so the left arrow moves forward.
    const step = { ArrowLeft: 1, ArrowRight: -1 }[e.key];
    if (!step) return;
    const next = tabs[(tabs.indexOf(document.activeElement) + step + tabs.length) % tabs.length];
    show(next);
    next.focus();
    e.preventDefault();
  });
}
