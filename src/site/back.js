// The link back leads to the home page. A reader who has just come from there returns to the same place in it.
for (const link of document.querySelectorAll('.back')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (document.referrer.split('?')[0] !== link.href || history.length < 2) return;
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
