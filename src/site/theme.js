// The light and dark versions. It runs before the page is drawn, so that a saved choice does not flash.
(() => {
  const root = document.documentElement;
  const device = matchMedia('(prefers-color-scheme: dark)');
  let chosen;
  const read = () => {
    try { chosen = localStorage.getItem('theme'); } catch { /* The browser does not allow saving. */ }
  };
  const show = () => {
    const dark = chosen ? chosen === 'dark' : device.matches;
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#1c1c1c' : '#f3f3f3');
    document.querySelector('.theme')?.setAttribute('aria-pressed', dark);
  };
  read();
  show();
  document.addEventListener('DOMContentLoaded', show);
  device.addEventListener('change', show);
  // The choice holds for the whole site. The browser keeps the page before as it was, and shows it again without
  // running this file, so a choice made since then is read when the page comes back, and when another tab changes it.
  addEventListener('pageshow', event => { if (event.persisted) { read(); show(); } });
  addEventListener('storage', event => { if (event.key === 'theme' || event.key === null) { read(); show(); } });
  document.addEventListener('click', event => {
    if (!event.target.closest('.theme')) return;
    chosen = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('theme', chosen); } catch { /* The choice holds for this page only. */ }
    show();
  });
})();
