// Filters an event's article list by side, by outlet and by words. Without this script all the articles are shown.
for (const box of document.querySelectorAll('[data-articles]')) {
  const items = [...box.querySelectorAll('.cards > li')];
  const sides = [...box.querySelectorAll('[data-show]')];
  const outlets = [...box.querySelectorAll('[data-outlet]')];
  const search = box.querySelector('[data-search]');
  const pressed = button => button.getAttribute('aria-pressed') === 'true';
  const update = () => {
    const side = sides.find(pressed).dataset.show;
    const chosen = outlets.filter(pressed).map(b => b.dataset.outlet);
    const words = search.value.trim().toLowerCase().split(/\s+/);
    let shown = 0;
    for (const item of items) {
      const text = item.textContent.toLowerCase();
      item.hidden = !((!side || item.dataset.group === side)
        && (!chosen.length || chosen.includes(item.dataset.source))
        && words.every(w => text.includes(w)));
      if (!item.hidden) shown++;
    }
    box.querySelector('.empty').hidden = shown > 0;
  };
  for (const b of sides) b.addEventListener('click', () => {
    for (const other of sides) other.setAttribute('aria-pressed', String(other === b));
    update();
  });
  for (const b of outlets) b.addEventListener('click', () => {
    b.setAttribute('aria-pressed', String(!pressed(b)));
    update();
  });
  search.addEventListener('input', update);
  for (const b of box.querySelectorAll('[data-toggle]')) b.addEventListener('click', () => {
    const panel = document.getElementById(b.dataset.toggle);
    panel.hidden = !panel.hidden;
    b.setAttribute('aria-expanded', String(!panel.hidden));
    if (!panel.hidden) panel.querySelector('input')?.focus();
  });
}
