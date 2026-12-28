// The link back from an event or a page of explanations. It returns to the page the reader came from, at the same place
// in it. A reader who came from elsewhere gets the home page, which is where the link points. So does one who has just
// typed the entry code, because the page before is then this same address.
for (const link of document.querySelectorAll('[data-back]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    const from = document.referrer && new URL(document.referrer);
    if (!from || from.origin !== location.origin || from.pathname === location.pathname || history.length < 2) return;
    if (link.dataset.back && from.pathname !== link.dataset.back) return;
    event.preventDefault();
    history.back();
  });
}
// A jump inside the page is not a page to go back to.
for (const link of document.querySelectorAll('.jump a')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    location.replace(link.href);
  });
}
