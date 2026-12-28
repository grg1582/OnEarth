// On a phone the coverage split shows only one bar, and the arrow opens the outlets and the details. The styles
// close it only where scripts run, so without this script everything is shown.
for (const side of document.querySelectorAll('[data-coverage]')) {
  const button = side.querySelector('[data-open]');
  button.addEventListener('click', () => {
    const open = side.classList.toggle('open');
    button.setAttribute('aria-expanded', String(open));
  });
}
