const path = location.pathname.replace(/\/$/,'').replace(/\/invite$/,'');
const form = document.querySelector('#access-form');
const message = document.querySelector('#access-message');
const input = document.querySelector('#access-token');
const token = location.hash.slice(1);
if (token) history.replaceState(null,'',location.pathname + location.search);

async function open(token) {
  form.hidden = true;
  message.textContent = 'Checking your private link.';
  try {
    const response = await fetch(path + '/access',{ method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ token }) });
    if (!response.ok) throw new Error('This invite is invalid or has expired. Ask the sender for a new link.');
    location.replace(path + '/' + location.search);
  } catch (error) {
    message.textContent = error.message;
    form.hidden = false;
  }
}
form.addEventListener('submit',event => {
  event.preventDefault();
  open(input.value.trim());
});
if (token) open(token);
else {
  document.querySelector('#access-title').textContent = 'Open your private link';
  message.textContent = 'Use the original invite, or enter the code from the link.';
  form.hidden = false;
}
