// Shows only the events on one topic. In the archive it also looks for the words that the reader types.
const buttons = [...document.querySelectorAll('[data-show-topic]')];
const words = document.querySelector('[data-search-events]');
const lists = [...document.querySelectorAll('.events, .timeline')].map(list => ({ list, items: [...list.children] }));
const update = () => {
  const topic = buttons.find(b => b.getAttribute('aria-pressed') === 'true')?.dataset.showTopic ?? '';
  const typed = (words?.value ?? '').trim().toLowerCase().split(/\s+/);
  let found = 0;
  for (const { list, items } of lists) {
    const shown = items.filter(i => (!topic || i.dataset.topic === topic) && typed.every(w => i.textContent.toLowerCase().includes(w)));
    // Taken out and not hidden, because the line of the timeline is drawn from the first item to the last.
    list.replaceChildren(...shown);
    const day = list.closest('.day');
    if (day) day.hidden = !shown.length;
    found += shown.length;
  }
  const empty = document.querySelector('.archive .empty');
  if (empty) empty.hidden = found > 0;
  // Kept with this visit to the page, so that the way back from an event leads to the same list.
  history.replaceState({ ...history.state, topic, words: words?.value ?? '' }, '');
};
const press = topic => { for (const b of buttons) b.setAttribute('aria-pressed', String(b.dataset.showTopic === topic)); };
for (const b of buttons) b.addEventListener('click', () => {
  press(b.dataset.showTopic);
  b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  update();
});
words?.addEventListener('input', update);
if (words && history.state?.words) words.value = history.state.words;
if (buttons.some(b => b.dataset.showTopic === history.state?.topic)) press(history.state.topic);
if (history.state?.topic || history.state?.words) update();
