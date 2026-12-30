// Sends a message about rights, without leaving the page.
for (const form of document.querySelectorAll('[data-claim]')) {
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const status = form.querySelector('[role=status]');
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = 'שולחים…';
    try {
      const { sure, ...claim } = Object.fromEntries(new FormData(form));
      const res = await fetch('/copyright', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(claim),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.reset();
      status.textContent = 'תודה, הפנייה התקבלה. התשובה תישלח למייל שכתבת.';
    } catch {
      status.textContent = 'הפנייה לא נשלחה. אפשר לנסות שוב בעוד דקה, או לכתוב לכתובת המייל שבהמשך העמוד.';
    }
    button.disabled = false;
  });
}
