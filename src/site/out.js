// Counts a click on a link to an article, by the outlet only. The middle button opens a link too, and is not a "click".
const count = e => {
  const link = e.button < 2 && e.target.closest?.('a[data-out]');
  if (link && (e.type === 'click' || e.button === 1)) navigator.sendBeacon('/out', link.dataset.out);
};
document.addEventListener('click', count);
document.addEventListener('auxclick', count);
