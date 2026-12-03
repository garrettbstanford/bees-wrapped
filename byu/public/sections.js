// The story pages: reusable templates that each say how relevant they are to a donor (from the donor's
// archetype weights), whether the data to fill them exists, and how to render themselves. select.js picks
// and orders them; story.js puts the result on the page. Markup only here: motion comes from slides.css.
//
// Each page is one plain sentence a person would say, over a photo, with at most one thing beside it (a
// number, or a short list). And each page is honest about what a gift did: donors give to a fund, and the
// fund's results are the fund's; a project's funding is reported apart from its delivery; team results are
// the team's; a partnership is a paid agreement, never a gift.

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const wheel = (n, d, slots) => `<span class="wheel fx" data-value="${n}"${slots ? ` data-slots="${slots}"` : ''} style="--d:${d}s"></span>`;
const date = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const FULL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const when = iso => { const d = date(iso); return `${MONTHS[d.getMonth()]} ${d.getDate()}`; };
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
const words = n => WORDS[n] || String(n);
const list = (items, from = 1.05, step = .18, inner = esc) =>
  items.map((x, i) => `<li class="fx slide-l" style="--d:${(from + i * step).toFixed(2)}s">${inner(x)}</li>`).join('');
const joinAnd = xs => xs.length < 2 ? xs.join('') : xs.slice(0, -1).join(', ') + ' and ' + xs.at(-1);
// a photo behind the page (decorative; the text carries the meaning), darkened so the words read
const photo = (ctx, id, scrim = '') => {
  const m = ctx.db.MEDIA?.find(x => x.id === id);
  return m ? `<span class="photo fx" style="--img:url('${m.file}')" aria-hidden="true"></span><span class="scrim ${scrim}" aria-hidden="true"></span>` : '';
};
const SPORT_PHOTO = { 'cross-country': { athlete: 'track-women', moments: 'track-race', home: 'campus-y' },
                      football:        { athlete: 'football-sideline', moments: 'football-huddle', home: 'stadium-wide' },
                      'basketball-m':  { athlete: 'basketball-player', moments: 'basketball-game', home: 'marriott-empty' } };
const ATHLETES = { 'cross-country': 'runners', football: 'players', 'basketball-m': 'players' };

// ---------- the donor's context ----------
export function makeCtx(donor, db, shared = false) {
  const w = k => donor.profile[k] || 0;
  const funds = (donor.supports || []).map(id => db.FUNDS[id]).filter(Boolean);
  const partnership = donor.partnership ? db.PARTNERSHIPS[donor.partnership] : null;
  const sports = new Set([...(donor.sports || []), ...funds.map(f => f.sport)]);
  const content = db.CONTENT.filter(c => c.permissions.donors && (!shared || c.permissions.share) &&
    ((c.fund && donor.supports.includes(c.fund)) || (!c.fund && c.sport && sports.has(c.sport))));
  const officer = db.PEOPLE[donor.officer];
  const events = (donor.events || []).map(id => ({ id, ...db.EVENTS[id] })).filter(e => e.title).sort((a, b) => a.date < b.date ? -1 : 1);
  // a donor's years of support are full years since the first gift; a partnership counts seasons, this one included
  const years = donor.relationship === 'sponsor' ? 2026 - donor.since + 1 : 2026 - donor.since;
  const mainSport = [...sports][0];
  return { donor, db, shared, w, funds, partnership, sports, mainSport, content, officer, events, years };
}
const byTopic = (ctx, topic) => ctx.content.filter(c => c.topic === topic);
const projects = ctx => ctx.funds.filter(f => f.kind === 'project');
const scholarships = ctx => ctx.funds.filter(f => f.kind === 'scholarship');
const sportName = (ctx, id) => ctx.db.SPORTS[id]?.name || id;
const nextStep = ctx => {
  if (ctx.donor.next) return ctx.donor.next;
  const f = projects(ctx)[0], m = f?.milestones.find(x => x.next);
  if (m) return { when: m.when, title: m.title, detail: m.invite ? `You’re invited to the ${m.title.toLowerCase()}.` : '', photo: 'stadium-front' };
  if (ctx.partnership?.next) return ctx.partnership.next;
  return null;
};

// ---------- the pages ----------
export const SECTIONS = [
  {
    id: 'relationship', title: 'Your years with BYU', for: ['donor', 'sponsor'], order: 10,
    relevance: ({ w }) => .45 + .5 * w('lifelong') + .3 * w('legacy') + .2 * w('formerAthlete') + .2 * w('sponsor'),
    available: () => true,
    build(ctx) {
      const { donor, years, funds, mainSport } = ctx;
      const sponsor = donor.relationship === 'sponsor';
      const fund = funds[0];
      const line = sponsor ? 'as a BYU Athletics partner.'
        : fund?.kind === 'project' ? 'supporting BYU Athletics.'
        : `giving to ${fund.plain || fund.name}.`;
      return {
        label: `${years} years ${line}`, duration: 8000,
        html: `
    <div class="bg">${photo(ctx, sponsor ? 'dusk-field' : SPORT_PHOTO[mainSport]?.home || 'campus-y')}</div>
    <div class="body low">
      <p class="cond big-years fx rise" style="--d:.5s">${wheel(years, .8)}<em>${years === 1 ? 'season' : 'years'}</em></p>
      <h2 class="headline fx rise" style="--d:1.2s">${esc(line)}</h2>
    </div>`,
        share: [[years, sponsor ? 'Seasons together' : 'Years with BYU']],
      };
    },
  },
  {
    id: 'legacy', title: 'In memory', for: ['donor'], order: 15, personal: true, follow: 'progress-fund',
    relevance: ({ w }) => .3 + 1.0 * w('legacy'),
    available: ({ donor }) => !!donor.legacy,
    build(ctx) {
      const L = ctx.donor.legacy, fund = scholarships(ctx).find(f => f.honoree) || scholarships(ctx)[0];
      return {
        label: `In memory of ${L.formal}`, duration: 11000, tone: 'light',
        html: `
    <div class="bg">${photo(ctx, 'marriott-empty', 'paper')}</div>
    <div class="body">
      <div class="keepsake fx rise" style="--d:.4s">
        <p class="eyebrow fx rise" style="--d:.6s">In memory of</p>
        <h2 class="script fx pop" style="--d:.75s">${esc(L.honoree)}</h2>
        <p class="keepsake-years fx rise" style="--d:.95s">${esc(L.years)}</p>
        <p class="keepsake-story fx rise" style="--d:1.15s">${esc(L.story)}</p>
      </div>
    </div>`,
        share: [[fund.results.awardedSince, 'Scholarships in Bob’s name']],
      };
    },
  },
  {
    id: 'athlete', title: 'Meet an athlete', for: ['donor'], order: 20, follow: 'thennow',
    relevance: ({ w }) => .3 + .8 * w('athleteFirst') + .35 * w('formerAthlete') + .3 * w('mission') + .2 * w('legacy'),
    available: ctx => byTopic(ctx, 'athlete').length + byTopic(ctx, 'recipient').length > 0,
    build(ctx) {
      const c = byTopic(ctx, 'athlete')[0] || byTopic(ctx, 'recipient')[0];
      const fund = ctx.db.FUNDS[c.fund], p = c.person, recipient = c.topic === 'recipient';
      const one = { runners: 'A runner', players: 'A player' }[ATHLETES[c.sport]] || 'An athlete';
      const eyebrow = recipient ? `This year’s ${fund.shortName || fund.name} recipient` : `${one} your fund supports`;
      return {
        label: `${p.name}: ${eyebrow}`, duration: 11000,
        html: `
    <div class="bg">${photo(ctx, SPORT_PHOTO[c.sport]?.athlete)}</div>
    <div class="body low">
      <p class="eyebrow fx rise" style="--d:.4s">${esc(eyebrow)}</p>
      <blockquote class="quote fx rise" style="--d:.6s">
        <p>${esc(c.quote)}</p>
        <footer><b class="cond">${esc(p.name)}</b><span>${esc([p.year, p.major].filter(Boolean).join(' · '))}</span></footer>
      </blockquote>
    </div>`,
        share: recipient ? [] : [[fund.results.studentAthletes, 'Athletes on scholarship']],
      };
    },
  },
  {
    id: 'coach', title: 'From the coach', for: ['donor'], order: 21,
    relevance: ({ w }) => .15 + .9 * w('competitive') + .2 * w('lifelong'),
    available: ctx => byTopic(ctx, 'coach').length > 0,
    build(ctx) {
      const c = byTopic(ctx, 'coach')[0];
      return {
        label: 'From the head coach', duration: 10000,
        html: `
    <div class="bg">${photo(ctx, SPORT_PHOTO[c.sport]?.athlete)}</div>
    <div class="body low">
      <p class="eyebrow fx rise" style="--d:.4s">From the head coach</p>
      <blockquote class="quote fx rise" style="--d:.6s"><p>${esc(c.quote)}</p></blockquote>
    </div>`,
      };
    },
  },
  {
    id: 'thennow', title: 'Then and now', for: ['donor'], order: 25, personal: true,
    relevance: ({ w }) => 1.0 * w('formerAthlete'),
    available: ({ donor }) => !!donor.formerAthlete,
    build(ctx) {
      const F = ctx.donor.formerAthlete, now = scholarships(ctx)[0]?.results.studentAthletes;
      return {
        label: `${F.who}’s team, then and now: ${F.thenScholarships} on scholarship in ${F.thenYear}, ${now} today`, duration: 9000,
        html: `
    <div class="bg">${photo(ctx, 'track-race')}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.4s">${esc(F.who)}’s team, then and now.</h2>
      <div class="pair fx rise" style="--d:.7s">
        <div><b class="cond">${wheel(F.thenScholarships, .9)}</b><span>on scholarship in ${F.thenYear}</span></div>
        <div><b class="cond">${wheel(now, 1.3)}</b><span>on scholarship today</span></div>
      </div>
    </div>`,
      };
    },
  },
  {
    id: 'progress-project', title: 'How the project is going', for: ['donor'], order: 30, follow: 'coach',
    relevance: ({ w }) => .5 + .7 * w('competitive') + .4 * w('institutional'),
    available: ctx => projects(ctx).length > 0,
    build(ctx) {
      const f = projects(ctx)[0], s = f.status, next = f.milestones.find(m => m.next);
      const nextLine = s.delivered ? 'Open and in use.' : next ? `${next.title} in ${next.when.replace(/^([A-Z][a-z]{2}) /, (m, mo) => FULL[MONTHS.indexOf(mo)] + ' ')}.` : '';
      return {
        label: `The ${f.shortName || f.name} is ${s.fundedPct}% funded. ${nextLine}`, duration: 10000,
        html: `
    <div class="bg">${photo(ctx, 'weight-room')}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.5s">The ${esc(f.shortName || f.name)} is</h2>
      <p class="cond big-years fx rise" style="--d:.6s">${wheel(s.fundedPct, .8)}<em>% funded</em></p>
      <div class="meter fx rise" style="--d:.9s;--v:${s.fundedPct}"><i class="meter-bar" aria-hidden="true"></i></div>
      <p class="tagline fx rise" style="--d:1.5s">${esc(nextLine)}</p>
    </div>`,
        share: [[s.fundedPct, `${f.shortName || f.name} funded (%)`]],
      };
    },
  },
  {
    id: 'progress-fund', title: 'What the fund did this year', for: ['donor'], order: 31,
    relevance: ({ w }) => .55 + .3 * w('athleteFirst') + .3 * w('legacy') + .3 * w('institutional'),
    available: ctx => scholarships(ctx).length > 0,
    build(ctx) {
      const f = scholarships(ctx)[0], r = f.results, who = ATHLETES[f.sport] || 'athletes';
      const line = r.awardedSince ? `${r.awardedSince} since ${f.established}.`
        : r.graduating ? `${r.graduating} of those ${who} graduate this spring.` : '';
      return {
        label: `This year your fund covered ${r.studentAthletes} scholarship${r.studentAthletes === 1 ? '' : 's'}. ${line}`, duration: 9000, tone: 'light',
        html: `
    <div class="bg"><span class="paper fx"></span><span class="logo-tile" aria-hidden="true"></span></div>
    <div class="body">
      <h2 class="att-title">
        <span class="script fx pop sway" style="--d:.45s">This year your fund covered</span>
        <span class="cond fx rise float" style="--d:.6s">${wheel(r.studentAthletes, .7)} scholarship${r.studentAthletes === 1 ? '' : 's'}</span>
      </h2>
      <p class="tagline fx rise" style="--d:1.4s">${esc(line)}</p>
    </div>`,
        share: [[r.studentAthletes, 'Athletes on scholarship']],
      };
    },
  },
  {
    id: 'moments', title: 'Season highlights', for: ['donor', 'sponsor'], order: 40,
    relevance: ({ w }) => .35 + .4 * w('competitive') + .3 * w('lifelong') + .2 * w('sponsor') + .15 * w('connection'),
    available: ctx => byTopic(ctx, 'moments').length > 0,
    build(ctx) {
      const items = byTopic(ctx, 'moments').flatMap(c => c.items.map(i => ({ ...i, sport: c.sport }))).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 3);
      return {
        label: `Season highlights: ${items.map(i => i.headline).join('; ')}`, duration: 9000,
        html: `
    <div class="bg">${photo(ctx, SPORT_PHOTO[items[0]?.sport]?.moments)}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.4s">Season highlights</h2>
      <ol class="timeline fx rise" style="--d:.7s">${items.map((m, i) => `<li class="fx slide-l" style="--d:${(.85 + i * .22).toFixed(2)}s"><span class="when cond">${esc(when(m.date))}</span><span class="what">${esc(m.headline)}</span></li>`).join('')}</ol>
    </div>`,
      };
    },
  },
  {
    id: 'results', title: 'What the sponsorship delivered', for: ['sponsor'], order: 12, follow: 'activations',
    relevance: () => 1.5,
    available: ctx => !!ctx.partnership,
    build(ctx) {
      const P = ctx.partnership, metrics = P.metrics.slice(0, 3);
      return {
        label: `Your ${P.season} results`, duration: 10000,
        html: `
    <div class="bg">${photo(ctx, 'night-stadium', 'heavy')}</div>
    <div class="body">
      <h2 class="headline fx rise" style="--d:.4s">Your ${esc(P.season)} results</h2>
      <ol class="board">${metrics.map((m, i) => `<li class="${i === 0 ? 'gold ' : ''}fx rise" style="--d:${(.7 + i * .5).toFixed(2)}s"><span class="plates cond">${wheel(m.value, +(.8 + i * .5).toFixed(2), 5)}</span><span class="label">${esc(m.label)}</span></li>`).join('')}</ol>
    </div>`,
        share: [[P.metrics[0].value, 'Fan Fest visitors'], [P.metrics[2].value, 'Activations delivered']],
      };
    },
  },
  {
    id: 'activations', title: 'What ran, and what’s next', for: ['sponsor'], order: 14,
    relevance: () => 1.2,
    available: ctx => !!ctx.partnership?.activations?.length,
    build(ctx) {
      const P = ctx.partnership, STATUS = { delivered: 'Done', scheduled: 'Next' };
      return {
        label: 'What ran, and what’s next', duration: 9000,
        html: `
    <div class="bg">${photo(ctx, 'tailgate-tent')}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.4s">What ran, and what’s next</h2>
      <ul class="activations fx rise" style="--d:.7s">${P.activations.slice(0, 4).map((a, i) => `<li class="fx slide-l ${a.status}" style="--d:${(.85 + i * .18).toFixed(2)}s"><b>${esc(a.title)}</b><span class="pill">${STATUS[a.status] || a.status}</span></li>`).join('')}</ul>
    </div>`,
      };
    },
  },
  {
    id: 'events', title: 'Events you came to', for: ['donor', 'sponsor'], order: 50, personal: true,
    relevance: ({ w }) => .15 + .7 * w('connection') + .3 * w('lifelong') + .25 * w('athleteFirst') + .15 * w('legacy') + .2 * w('sponsor') + .2 * w('community'),
    available: ctx => ctx.events.length > 0,
    build(ctx) {
      const ev = ctx.events.slice(0, 3), n = ev.length;
      const headline = n === 1 ? 'You joined us this year.' : `You came to ${words(n)} events this year.`;
      return {
        label: `${headline} ${ev.map(e => e.title).join(', ')}`, duration: 8000,
        html: `
    <div class="bg">${photo(ctx, ctx.sports.has('football') ? 'field-storm' : 'fans-blue')}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.4s">${esc(headline)}</h2>
      <ol class="timeline fx rise" style="--d:.8s">${ev.map((e, i) => `<li class="fx slide-l" style="--d:${(.9 + i * .2).toFixed(2)}s"><span class="when cond">${esc(when(e.date))}</span><span class="what">${esc(e.title)}</span></li>`).join('')}</ol>
    </div>`,
      };
    },
  },
  {
    id: 'recognition', title: 'How we’re saying thanks', for: ['donor', 'sponsor'], order: 60,
    relevance: ({ w }) => .3 + .4 * w('lifelong') + .3 * w('community') + .3 * w('sponsor') + .3 * w('legacy'),
    available: ({ donor }) => !!donor.recognition?.public,
    build(ctx) {
      const R = ctx.donor.recognition;
      return {
        label: R.sentence, duration: 7000,
        html: `
    <div class="bg">${photo(ctx, R.photo || 'cougar-statue')}</div>
    <div class="body low">
      <h2 class="headline fx rise" style="--d:.5s">${esc(R.sentence)}</h2>
    </div>`,
      };
    },
  },
  {
    id: 'thanks', title: 'A note from your BYU contact', for: ['donor', 'sponsor'], slot: 'close', order: 90, private: true,
    relevance: () => 1,
    available: ctx => !!ctx.officer,
    build(ctx) {
      const { donor, officer } = ctx, first = officer.name.split(' ')[0];
      return {
        label: `A note from ${officer.name}`, duration: 10000, tone: 'light',
        html: `
    <div class="bg"><span class="paper fx"></span></div>
    <div class="body">
      <div class="letter fx rise" style="--d:.4s">
        <p class="letter-body fx rise" style="--d:.6s">${esc(donor.message)}</p>
        <p class="letter-sign fx rise" style="--d:1.1s"><b class="script">${esc(first)}</b><span>${esc(officer.name)}, BYU Athletics</span></p>
      </div>
    </div>`,
      };
    },
  },
  {
    id: 'next', title: 'Coming up', for: ['donor', 'sponsor'], slot: 'close', order: 95,
    relevance: () => .6,
    available: ctx => !!nextStep(ctx),
    build(ctx) {
      const n = nextStep(ctx);
      return {
        label: `Coming up: ${n.title}, ${n.when}`, duration: 7000,
        html: `
    <div class="bg">${photo(ctx, n.photo || 'carillon')}</div>
    <div class="body low">
      <p class="eyebrow fx rise" style="--d:.4s">Coming up · ${esc(n.when)}</p>
      <h2 class="headline big fx rise" style="--d:.6s">${esc(n.title)}</h2>
    </div>`,
      };
    },
  },
  {
    id: 'end', title: 'Thank you', for: ['donor', 'sponsor'], slot: 'close', order: 99,
    relevance: () => 1,
    available: () => true,
    build(ctx) {
      const { donor, officer } = ctx;
      const actions = [
        officer ? `<a class="cta primary fx pop" style="--d:.5s" href="#note" data-soon="A note to ${esc(officer.name)}">Send ${esc(officer.name.split(' ')[0])} a note</a>` : '',
        donor.sharing.allowed ? `<button class="cta fx pop" style="--d:.6s" type="button" data-share>Share</button>` : '',
      ].filter(Boolean).join('');
      return {
        label: 'Thank you', hold: true,
        html: `
    <div class="body">
      <h2 class="final-title">
        <span class="script fx pop sway" style="--d:.3s">Thank you,</span>
        <span class="cond fx rise float" style="--d:.45s">${esc(donor.greeting)}</span>
      </h2>
      <div class="next-ctas fx" style="--d:.4s">${actions}</div>
      <div class="again fx rise" style="--d:1s"><button type="button" class="link" data-replay>Watch again</button><a class="link" href="./">Pick another donor</a></div>
      <div class="signoff fx rise" style="--d:1.2s"><span class="wordmark" role="img" aria-label="BYU Football"></span></div>
    </div>`,
      };
    },
  },
];

// The welcome is the intro page in story.html; it only needs its words.
export function welcome(ctx) {
  const sponsor = ctx.donor.relationship === 'sponsor';
  return { greeting: ctx.donor.greeting, titleTop: sponsor ? 'Your season' : 'Here’s your year', titleBottom: 'with BYU' };
}
