// Sends a reader's report of a mistake, without leaving the page.
for (const form of document.querySelectorAll('[data-report]')) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const status = form.querySelector('[role=status]');
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'שולחים…';
    try {
      const res = await fetch('/report', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug: form.dataset.report, text: form.elements.text.value }),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      status.textContent = 'תודה, הדיווח התקבל ונבדוק אותו.';
    } catch {
      status.textContent = 'הדיווח לא נשלח. אפשר לנסות שוב בעוד דקה, או לכתוב לנו מייל מעמוד האודות.';
    }
    button.disabled = false;
  });
}
