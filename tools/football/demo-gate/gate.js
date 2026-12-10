(() => {
  const form = document.querySelector('form');
  const input = document.getElementById('demo-code');
  const button = form.querySelector('button');
  const status = document.getElementById('gate-status');
  const slots = Array.from(form.querySelectorAll('.digits i'));
  const sync = () => {
    const digits = input.value.replace(/[^0-9]/g, '').slice(0, 4);
    if (digits !== input.value) input.value = digits;
    slots.forEach((slot, index) => slot.classList.toggle('filled', index < digits.length));
  };
  button.disabled = false;
  input.addEventListener('input', () => {
    sync();
    input.removeAttribute('aria-invalid');
    status.textContent = '';
  });
  input.addEventListener('invalid', () => {
    if (!input.validity.valid) status.textContent = 'Enter all four digits.';
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    button.disabled = true;
    input.readOnly = true;
    status.textContent = 'Checking your code…';
    let granted = false;
    try {
      const response = await fetch('/_demo/unlock', {
        method: 'POST', credentials: 'same-origin', headers: { 'X-Demo-Code': input.value },
      });
      if (response.ok) {
        granted = true;
        location.reload();
        return;
      }
      if (response.status === 401) {
        status.textContent = 'That code didn’t match. Try again.';
        input.setAttribute('aria-invalid', 'true');
        input.value = '';
        sync();
      } else if (response.status === 429) {
        status.textContent = 'Too many attempts. Give it a few minutes and try again.';
      } else {
        status.textContent = 'Couldn’t open the demo. Please try again.';
      }
    } catch {
      status.textContent = 'Couldn’t connect. Check your connection and try again.';
    } finally {
      if (!granted) {
        input.readOnly = false;
        button.disabled = false;
        input.focus();
      }
    }
  });
})();
