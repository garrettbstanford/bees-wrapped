// Approved content: stories, updates and moments Athletics has cleared for donor communications, each tied to a
// fund, project or sport so the story builder can match it to a donor's support. People named here are fictional.
// `permissions.share` says whether an item may appear in a donor's shared, public version of their Wrapped.
export const PEOPLE = {
  'do-whitlock': { name: 'Jenna Whitlock', title: 'Director of Development, Cougar Club', sample: true },
  'cp-reed':     { name: 'Marcus Reed', title: 'Corporate Partnerships Manager', sample: true },
};

export const EVENTS = {
  'xc-banquet':   { title: 'Cross Country Awards Banquet', date: '2026-11-20', place: 'Student Athlete Building' },
  'cc-dinner':    { title: 'Cougar Club Fall Dinner', date: '2026-10-09', place: 'Marriott Center Annex' },
  'spring-game':  { title: 'Blue & White Spring Game', date: '2026-03-28', place: 'LaVell Edwards Stadium' },
  'suite-night':  { title: 'Homecoming hospitality suite', date: '2026-10-17', place: 'LaVell Edwards Stadium' },
  'hardhat-tour': { title: 'Performance Center hard-hat tour', date: '2026-09-18', place: 'Student Athlete Building' },
  'xc-home-meet': { title: 'Autumn Classic home meet', date: '2026-09-26', place: 'East Bay Golf Course' },
};

export const CONTENT = [
  {
    id: 'xc-athlete-maren', fund: 'xc-scholarship', sport: 'cross-country', season: '2026',
    topic: 'athlete', format: 'quote',
    person: { name: 'Maren Call', year: 'Senior', major: 'Exercise Science', hometown: 'Rexburg, Idaho' },
    quote: 'I came here to run. I’m leaving with a degree, a team, and a kids’ club I can’t give up.',
    facts: ['Graduates April 2027', 'Academic All-Conference', 'Coaches kids on Saturdays'],
    permissions: { donors: true, share: true }, source: 'Athletics communications · sample',
  },
  {
    id: 'fb-coach-center', fund: 'football-performance-center', sport: 'football', season: '2026',
    topic: 'coach', format: 'quote',
    person: { name: 'Head coach', role: 'Football' },
    quote: 'The center puts the weight room, the training room and team meals under one roof.',
    goal: 'Recovery after practice: 90 minutes down to 30.',
    permissions: { donors: true, share: false }, source: 'Development office interview · sample',
  },
  {
    id: 'mbb-recipient-tanner', fund: 'hale-memorial-scholarship', sport: 'basketball-m', season: '2026',
    topic: 'recipient', format: 'note',
    person: { name: 'Tanner', year: 'Sophomore', major: 'Finance', hometown: 'Mesa, Arizona' },
    quote: 'Thank you for keeping Mr. Hale’s seat filled, and for letting me be part of it.',
    facts: ['Hale Scholarship, 2026–27', 'Sophomore guard', 'Graduates 2029'],
    permissions: { donors: true, share: false }, source: 'Recipient thank-you note, shared with permission · sample',
  },
  {
    id: 'hale-update-2026', fund: 'hale-memorial-scholarship', sport: 'basketball-m', season: '2026', topic: 'progress',
    facts: ['A fourth recipient was named for 2026–27', 'All four recipients to date are on track to graduate', 'The fund covered one full scholarship this season'],
    permissions: { donors: true, share: true }, source: 'Athletics scholarship office · sample',
  },
  {
    id: 'xc-moments-2026', sport: 'cross-country', season: '2026', topic: 'moments',
    items: [
      { date: '2026-09-26', headline: 'Men sweep the Autumn Classic' },
      { date: '2026-10-31', headline: 'Women win the conference title' },
      { date: '2026-11-21', headline: 'Three All-Americans at NCAAs' },
    ],
    permissions: { donors: true, share: true }, source: 'Season results · sample',
  },
  {
    id: 'fb-moments-2026', sport: 'football', season: '2026', topic: 'moments',
    items: [
      { date: '2026-09-12', headline: 'Rivalry win under the lights' },
      { date: '2026-10-17', headline: 'Homecoming comeback, sold out' },
      { date: '2026-11-21', headline: 'Senior night win' },
    ],
    permissions: { donors: true, share: true }, source: 'Season results · sample',
  },
  {
    id: 'mbb-moments-2026', sport: 'basketball-m', season: '2026', topic: 'moments',
    items: [
      { date: '2026-01-24', headline: 'Sellout conference opener' },
      { date: '2026-03-14', headline: 'Conference semifinal run' },
      { date: '2026-11-07', headline: 'Season opener at home' },
    ],
    permissions: { donors: true, share: true }, source: 'Season results · sample',
  },
];
