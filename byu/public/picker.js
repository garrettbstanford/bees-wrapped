// The first screen: one tile per donor motivation (after Ko et al., 2014), each opening a demo donor's Wrapped.
import { DONORS, DONOR_ORDER } from './data/donors.js';
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ICONS = {
  mission:    '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4zM17 5.5h3V8a3 3 0 0 1-3 3M7 5.5H4V8a3 3 0 0 0 3 3"/>',
  connection: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  benefits:   '<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4V8zM14.5 6v2.2M14.5 10.9v2.2M14.5 15.8V18"/>',
  influence:  '<circle cx="12" cy="12" r="9"/><path d="M14.8 9.6c-.4-1-1.5-1.6-2.8-1.6-1.6 0-2.8.8-2.8 2s1.2 1.7 2.8 2 2.8.8 2.8 2-1.2 2-2.8 2c-1.3 0-2.4-.6-2.8-1.6M12 6.2v11.6"/>',
};
document.getElementById('profiles').innerHTML = DONOR_ORDER.map(id => {
  const d = DONORS[id], m = d.motivation;
  return `
  <li class="profile">
    <a href="story.html?d=${encodeURIComponent(id)}">
      <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[m.key] || ''}</svg>
      <h2>${esc(m.title)}</h2>
      <p class="quote">“${esc(m.quote)}”</p>
      <p class="name">${esc(d.displayName)}</p>
    </a>
  </li>`;
}).join('');
