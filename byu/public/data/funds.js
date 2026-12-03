// Funds, projects and partnerships: what a donor's support is attached to, and the verified, fund-level facts
// Athletics has approved for sharing with supporters. Everything here is fictional sample data.
//
// Wording rules the sections rely on: a scholarship fund's results are the fund's, not any one gift's; a project
// reports funding progress separately from delivery; a partnership is a paid agreement, never a gift.
export const SPORTS = {
  'cross-country': { name: 'Cross Country', short: 'XC', venue: 'Clarence F. Robison Track' },
  football:        { name: 'Football', short: 'FB', venue: 'LaVell Edwards Stadium' },
  'basketball-m':  { name: 'Men’s Basketball', short: 'MBB', venue: 'Marriott Center' },
};

export const FUNDS = {
  'xc-scholarship': {
    id: 'xc-scholarship', kind: 'scholarship', sport: 'cross-country',
    name: 'Cross Country Scholarship Fund', shortName: 'XC Scholarship Fund', plain: 'cross country scholarships', season: '2026',
    results: { studentAthletes: 9, graduating: 3, teamGpa: '3.6' },   // fund-level, this season
    note: 'Awards are made by Athletics from the pooled fund; no single gift is tied to a named athlete.',
  },
  'football-performance-center': {
    id: 'football-performance-center', kind: 'project', sport: 'football',
    name: 'Football Performance Center', shortName: 'Performance Center',
    status: { fundedPct: 68, phase: 'Funding · construction scheduled', delivered: false },
    provides: ['Bigger weight room', 'Recovery suite', 'Team dining'],
    milestones: [
      { when: 'Sep 2026', title: 'Design complete', done: true },
      { when: 'Mar 2027', title: 'Groundbreaking', done: false, next: true, invite: true },
      { when: 'Aug 2028', title: 'Opens to the team', done: false },
    ],
  },
  'hale-memorial-scholarship': {
    id: 'hale-memorial-scholarship', kind: 'scholarship', sport: 'basketball-m',
    name: 'Robert Hale Memorial Scholarship', shortName: 'Hale Scholarship', plain: 'the Hale Scholarship', established: 2019,
    honoree: { name: 'Robert “Bob” Hale', years: '1947–2018' },
    results: { studentAthletes: 1, awardedSince: 4, graduating: 1, teamGpa: '3.4' },
    note: 'The fund covers one scholarship each year; recipients are chosen by Athletics.',
  },
};

export const PARTNERSHIPS = {
  'wasatch-peak-2026': {
    id: 'wasatch-peak-2026', company: 'Wasatch Peak Credit Union', season: '2026', since: 2024,
    sports: ['football', 'basketball-m'],
    assets: ['Field-level signage', 'Radio presenting sponsor', 'Fan Fest activation', 'Hospitality suite · 20 seats'],
    // Sample campaign metrics for demonstration. A real build reads these from the partnership's verified reporting.
    metrics: [
      { value: 12400, label: 'Fan Fest visitors' },
      { value: 2310, label: 'promo codes redeemed' },
      { value: 7, label: 'of 7 activations delivered' },
      { value: 184, label: 'of 200 suite seats used' },
    ],
    activations: [
      { title: 'Fan Fest booth', detail: 'All 7 home football games', status: 'delivered' },
      { title: 'Halftime promotion', detail: '2 football games', status: 'delivered' },
      { title: 'Homecoming suite', detail: '20 guests on Oct 17', status: 'delivered' },
      { title: 'Courtside signage', detail: 'Every home basketball game this winter', status: 'scheduled' },
      { title: 'Employee night', detail: 'Marriott Center, January', status: 'scheduled' },
    ],
    next: { when: 'Feb 2027', title: 'Season review', detail: 'We’ll go through the numbers and talk about next season.', photo: 'dusk-field' },
  },
};
