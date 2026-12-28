// Filters an event's article list by side, by outlet and by words, and shows it in parts. Without this script
// all the articles are shown.
const FIRST = 6; // one from each side, when every side has an article
const MORE = 12;
for (const box of document.querySelectorAll('[data-articles]')) {
  const items = [...box.querySelectorAll('.cards > li')];
  const sides = [...box.querySelectorAll('[data-show]')];
  const outlets = [...box.querySelectorAll('[data-outlet]')];
  const search = box.querySelector('[data-search]');
  const more = box.querySelector('[data-more]');
  let limit = FIRST;
  const pressed = button => button.getAttribute('aria-pressed') === 'true';
  const update = () => {
    const side = sides.find(pressed).dataset.show;
    const chosen = outlets.filter(pressed).map(b => b.dataset.outlet);
    const words = search.value.trim().toLowerCase().split(/\s+/);
    const found = items.filter(item => {
      const text = item.textContent.toLowerCase();
      return (!side || item.dataset.group === side)
        && (!chosen.length || chosen.includes(item.dataset.source))
        && words.every(w => text.includes(w));
    });
    const shown = new Set(found.slice(0, limit));
    for (const item of items) item.hidden = !shown.has(item);
    box.querySelector('.empty').hidden = found.length > 0;
    more.hidden = found.length <= limit;
    return found;
  };
  const restart = () => {
    limit = FIRST;
    update();
  };
  for (const b of sides) b.addEventListener('click', () => {
    for (const other of sides) other.setAttribute('aria-pressed', String(other === b));
    restart();
  });
  for (const b of outlets) b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', String(!pressed(b)));
    restart();
  });
  search.addEventListener('input', restart);
  more.addEventListener('click', () => {
    const next = limit;
    limit += MORE;
    // The button moves or disappears, so a keyboard reader goes on from the first added article.
    update()[next].querySelector('a').focus({ preventScroll: true });
  });
  for (const b of box.querySelectorAll('[data-toggle]')) b.addEventListener('click', () => {
    const panel = document.getElementById(b.dataset.toggle);
    panel.hidden = !panel.hidden;
    b.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) panel.querySelector('input')?.focus();
  });
  update();
}
