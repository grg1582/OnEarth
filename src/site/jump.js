// A jump inside the page is not a page to go back to.
for (const link of document.querySelectorAll('.jump a')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    event.preventDefault();
    location.replace(link.href);
  });
}
