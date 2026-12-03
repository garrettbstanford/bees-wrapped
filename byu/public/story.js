// Builds the page for the donor named in the address (?d=…) before the player (app.js, slides.js) starts.
import { DONORS } from './data/donors.js';
import { FUNDS, PARTNERSHIPS, SPORTS } from './data/funds.js';
import { CONTENT, EVENTS, PEOPLE } from './data/content.js';
import { MEDIA } from './data/media.js';
import { buildStory } from './select.js';

const db = { FUNDS, PARTNERSHIPS, SPORTS, CONTENT, EVENTS, PEOPLE, MEDIA };
const params = new URLSearchParams(location.search);
const donor = DONORS[params.get('d')] || DONORS.sorensen;
const shared = /^[a-z0-9-]{1,24}$/.test(params.get('s') || '');   // someone else's shared page: personal sections stay out
const { pages, welcome, ctx } = buildStory(donor, db, { shared });

const frame = document.getElementById('frame');
const anchor = frame.querySelector('.finale-bg');   // story pages go before the finale backdrop; the last two sit over it
const html = pages.map(p => `
  <section class="slide story s-${p.id}" ${p.hold ? 'data-hold' : `data-duration="${p.duration || 10000}"`}${p.tone ? ` data-tone="${p.tone}"` : ''} aria-label="${p.label.replace(/"/g, '&quot;')}">${p.html}
  </section>`).join('');
// the last two pages (what's next, thank you) share the night-sky backdrop, like the Bees finale
const temp = document.createElement('template');
temp.innerHTML = html;
const built = [...temp.content.children];
const finale = built.slice(-2), rest = built.slice(0, -2);
rest.forEach(el => anchor.before(el));
anchor.after(...finale);
finale.forEach(el => el.setAttribute('data-finale', ''));

// the welcome: the intro's words, sized to the name
const nameEl = frame.querySelector('.name > span');
nameEl.textContent = welcome.greeting;
nameEl.style.fontSize = `min(16cqw, ${(92 / Math.max(welcome.greeting.length, 4)).toFixed(1)}cqw)`;
frame.querySelector('.intro-title').innerHTML = `${welcome.titleTop} <span>${welcome.titleBottom}</span>`;
frame.querySelector('.intro-words').setAttribute('aria-label', `Hey, ${welcome.greeting}`);

// the start screen and the page
for (const el of frame.querySelectorAll('[data-donor-name]')) el.textContent = donor.displayName;
document.title = `${donor.displayName} · BYU Athletics Wrapped`;
frame.setAttribute('aria-label', `${donor.displayName}: BYU Athletics Wrapped`);
if (!donor.sharing.allowed) frame.classList.add('no-share');

// what app.js needs: the share image's facts (approved, never gift amounts) and the link's donor
window.story = {
  donorId: donor.id, displayName: donor.displayName,
  shareTitle: `${donor.displayName}: BYU Athletics Wrapped`,
  shareStats: pages.flatMap(p => p.share || []).slice(0, 4),
  sharing: donor.sharing,
  sections: pages.map(p => p.id),
};
