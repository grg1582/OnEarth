// The link back from a page of explanations. It returns to the event the reader came from, at the same place in it.
// A reader who came from elsewhere gets the home page, which is where the link points.
for (const link of document.querySelectorAll('[data-back]')) {
  link.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!document.referrer || new URL(document.referrer).origin !== location.origin || history.length < 2) return;
    event.preventDefault();
    history.back();
  });
}
