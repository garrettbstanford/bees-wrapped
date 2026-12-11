(() => {
  const input = document.getElementById('demo-code');
  const form = input.form;
  const retry = form.querySelector('button');
  const status = document.getElementById('gate-status');

  input.addEventListener('input', () => {
    const digits = input.value.replace(/[^0-9]/g, '').slice(0, 4);
    if (input.value !== digits) input.value = digits;
    input.removeAttribute('aria-invalid');
    status.textContent = '';
    retry.hidden = true;
    if (digits.length === 4) form.requestSubmit();
  });

  input.addEventListener('invalid', () => { status.textContent = 'Enter all four digits.'; });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (input.readOnly || !input.validity.valid) return;

    input.readOnly = true;
    retry.hidden = true;
    status.textContent = 'Checking your code…';
    try {
      const response = await fetch('/_demo/unlock', {
        method: 'POST', credentials: 'same-origin', headers: { 'X-Demo-Code': input.value },
      });
      if (response.ok) {
        location.reload();
        return;
      }
      if (response.status === 401) {
        input.value = '';
        input.setAttribute('aria-invalid', 'true');
        status.textContent = 'That code didn’t match. Try again.';
      } else if (response.status === 429) {
        status.textContent = 'Too many attempts. Try again in a few minutes.';
      } else {
        status.textContent = 'Couldn’t open the demo. Please try again.';
      }
    } catch {
      status.textContent = 'Couldn’t connect. Check your connection and try again.';
    }
    input.readOnly = false;
    retry.hidden = !input.value;
    input.focus();
  });
})();
