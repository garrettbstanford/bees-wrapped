// Team and demo fan data. Game scores are from the official 2026 SUU schedule.
window.footballSeason = {
  team: 'Southern Utah',
  shortTeam: 'SUU',
  mascot: 'Thunderbirds',
  slug: 'southern-utah',
  season: 2026,
  chapters: { gamedayHeroes: false },
  venue: 'Eccles Coliseum',
  city: 'Cedar City, Utah',
  ticketsUrl: 'https://tbirdtickets.com/',
  socialPost: {
    platform: 'X',
    handle: 'SUUFB_',
    url: 'https://x.com/SUUFB_/status/2106539257301180797',
    image: 'art/will-burns-social-video-poster.webp',
    video: 'art/will-burns-social-post.mp4',
    imageAlt: 'Will Burns reaches the Utah Tech end zone as an official signals touchdown.',
    caption: "Will Burns with the keeper on our first offensive play and we're off to the races! #EarnIt ⚡️ #TBirdNation ⚡️ #RaisetheHammer",
    // X public engagement snapshot, December 7, 2026.
    likes: 30,
    comments: 0,
  },
  // One question after the fan type (fan-question.js): which of SUU's other teams the fan would like to see at
  // home next. Sample choices for the demo. A release lists teams with home games on sale, each with its ticket link.
  fanQuestion: {
    choices: [
      { id: 'mens-basketball', label: 'Men’s basketball' },
      { id: 'womens-basketball', label: 'Women’s basketball' },
      { id: 'gymnastics', label: 'Gymnastics' },
    ],
  },
  merch: {
    storeUrl: 'https://store.suu.edu/merchandise/bestsellers-6834',
    catalog: 'art/merch/southern-utah.json',
  },
  introVideo: 'art/suu-opening-film.mp4?v=f4956354b181',
  introMotionImage: 'art/suu-opening-film-motion.webp',
  introFrames: { image: 'art/suu-opening-film-frames.webp', count: 77, resumeImage: 'art/suu-opening-closeup-frames.webp' },
  introTitleCue: 49 / 24, // first frame of the player close-up
  introMusicCue: 2.275,
  music: {
    track: 'art/suu-fight-song.mp3',
    start: .094558,
    loopStart: .094558,
    loopEnd: 33.544558, // The final chord rings under the pickup on the next beat.
  },
  highlightTransition: {
    video: 'art/suu-rivalry-handoff.mp4',
    poster: 'art/suu-rivalry-handoff.webp',
    frames: 'art/suu-rivalry-handoff-frames.webp',
  },
  highlightExitTransition: {
    video: 'art/suu-rivalry-exit.mp4',
    poster: 'art/suu-rivalry-exit.webp',
    frames: 'art/suu-rivalry-exit-frames.webp',
  },
  finalePage: 'finale/Back_In_2027.html',
  coachMessage: {
    name: 'DeLane Fitzgerald',
    headshot: 'art/suu-coach-fitzgerald.webp',
    video: 'art/suu-coach-preview.mp4',
    poster: 'art/suu-coach-preview.webp',
    preview: 'animated',
  },
  // The donor series at the end (donor-club.js), for a recipient with a club membership. The demo pretends the fan
  // is in the Touchdown Club, football's giving club in the Thunderbird Athletic Fund, at its third level, in the
  // words of TAF's 2024-25 Membership Guide. The guide lists the TD Club's four levels by amount only ($1,000,
  // $2,500, $5,000, $10,000): "Level 1" to "Level 4" and the card color are ours until SUU confirms them.
  donorClub: {
    name: 'Touchdown Club',
    shortName: 'TD Club',
    foundation: { name: 'Thunderbird Athletic Fund', shortName: 'TAF' },
    sample: true,
    thanksLine: 'Thanks for backing T-Bird Football.',
    nextLine: 'What’s next is TD Club only.',
    levels: [
      { id: 'level-1', label: 'Level 1', color: '#c9a45c' },
      { id: 'level-2', label: 'Level 2', color: '#c9a45c' },
      { id: 'level-3', label: 'Level 3', color: '#c9a45c' },
      { id: 'level-4', label: 'Level 4', color: '#c9a45c' },
    ],
    locker: {
      name: 'clubhouse',
    },
    // Level 3 benefits from the guide (sideline access, the President's Tailgate, the pre-game team meal), on sample dates
    events: [
      { title: 'Spring game sideline pass', start: '2027-04-24T13:00', end: '2027-04-24T16:00', location: 'Eccles Coliseum' },
      { title: 'President’s Tailgate', start: '2027-09-04T14:00', end: '2027-09-04T16:30', location: 'Eccles Coliseum',
        detail: 'Before the home opener.' },
      { title: 'Pre-game team meal', start: '2027-10-02T11:00', end: '2027-10-02T12:00', location: 'Cedar City, Utah',
        detail: 'With the team before the home game.' },
    ],
    messages: [
      { from: 'coach', quote: 'T-Bird Family, thank you for your continued commitment to this team. We felt it all season.' },
      { athlete: 'floyd-chalk', quote: 'You help us be elite in competition, in the classroom and in the community.' },
      { athlete: 'will-burns', quote: 'We felt it every Saturday. Thank you.' },
      { athlete: 'parker-vance', quote: 'Thank you for backing us all season. Go T-Birds!' },
    ],
    footage: {
      title: 'Beehive Bowl highlights',
      url: 'https://www.youtube.com/watch?v=23Ghpkk-M-s',
      poster: 'art/beehive-bowl-highlights.webp',
    },
  },
  helmet: { color: '#a91f32' },
  gamedayLoadout: {
    tailgatePlateText: 'T-BIRDS',
    stadiumLightMap: 'art/loadout/suu-eccles-light-map.webp',
    fanCaveVideo: 'art/suu-fan-cave-tv.mp4',
    fanCaveMascotPlush: 'art/suu-mascot-plush.webp',
    locations: [{ label: 'Stadium', image: 'art/loadout/suu-eccles-coliseum.webp' }],
    snacks: [{ label: 'Thunder Dog', image: 'art/loadout/hot-dog.webp' }],
  },
  jersey: {
    color: '#b3172e',
    lettering: '#f5f1ed',
    outline: '#221a1d',
    sleeveStripes: ['#221a1d', '#f5f1ed', '#221a1d'],
    backNeckMark: true,
    defaultNumber: '26',
    verified: true,   // the verified check after the team name in the story preview
  },
  colors: {
    accent: '#ff5e63',
    red: '#b3172e',
    redOnDark: '#c84153',   // the red lifted to read on black, as on the schools page: 73% red, 27% #ffb4b7
    deep: '#6d0b1e',
    background: '#120d10',
    paper: '#f8efe2',
    fireworks: ['255,78,91', '255,206,204', '255,240,222', '205,24,62'],
  },
  // Opening art is independent so the rest of the story can use different crops.
  artwork: {
    openingStadium: 'art/eccles-opener.webp',
    openingEmblem: 'art/suu-thunderbird.png',
    stadium: '',
    stadiumForeground: '',
    football: '',
    wordmark: '',
    emblem: '',
    // Where the stands meet the sky in openingStadium, at the photo's horizontal center: `at` percent of the
    // way down the photo, rising `tilt` degrees to the right. The opening's lit sky takes over above that line.
    // Here it sits just above the obelisk tips (the roofs are at about 49%).
    openingSkyline: { at: 45, tilt: 0 },
    // openingStadium is "Eccles Coliseum at night" (2009), cropped to its center and color-graded.
    openingStadiumCredit: {
      author: 'Jekyllman',
      source: 'https://commons.wikimedia.org/wiki/File:Ecclescoliseumatnight.jpg',
      license: 'CC BY-SA 3.0',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/3.0/',
    },
  },
  // Illustrative copy for the demo. Cards label these as samples until a player supplies their own answers.
  cardAnswerSamples: [
    { walkoutSong: 'Seven Nation Army — The White Stripes',
      walkoutReason: 'I can hum that riff even when the tunnel gets loud.',
      numberReason: 'It was the number on the first jersey I got to keep.' },
    { walkoutSong: 'The Pretender — Foo Fighters',
      walkoutReason: 'I like the quiet start. When the drums hit, I’m ready to run.',
      numberReason: 'I picked it at my first practice. Now it feels like part of my name.' },
    { walkoutSong: 'Good as Hell — Lizzo',
      walkoutReason: 'It gets me smiling. I play better when I’m loose.',
      numberReason: 'It’s the number my family looks for from the stands.' },
    { walkoutSong: 'Back in Black — AC/DC',
      walkoutReason: 'Three notes in and I’m tapping my cleats on the concrete.',
      numberReason: 'I wore it in flag football. The jersey fits a little better now.' },
    { walkoutSong: 'Can’t Hold Us — Macklemore & Ryan Lewis',
      walkoutReason: 'The whole locker room knows when to come in on the chorus.',
      numberReason: 'My brother wore it first. It was finally my turn.' },
    { walkoutSong: 'Levels — Avicii',
      walkoutReason: 'It’s been on my warmup playlist so long I know when to start my last sprint.',
      numberReason: 'It was the last one in my size. Now I’d ask for it first.' },
    { walkoutSong: 'September — Earth, Wind & Fire',
      walkoutReason: 'It’s hard to be nervous when I’m trying to sing that high.',
      numberReason: 'It was my pick in every football video game growing up.' },
    { walkoutSong: 'The Middle — Jimmy Eat World',
      walkoutReason: 'I like a song I can sing on the walk from the locker room.',
      numberReason: 'I liked how it looked on the practice jersey and asked to keep it.' },
    { walkoutSong: 'Lose Yourself — Eminem',
      walkoutReason: 'That piano intro gives me a second to settle my breathing.',
      numberReason: 'I wore it the first time I started a game. That one stuck.' },
    { walkoutSong: 'Dreams and Nightmares — Meek Mill',
      walkoutReason: 'We all wait for the beat to switch. That’s when the tunnel gets loud.',
      numberReason: 'It was on the jersey my dad wore to my games when I was little.' },
  ],
  // Athlete identities and totals verified against the official SUU roster and cumulative stats.
  athletes: [
    { id: 'floyd-chalk', name: 'Floyd Chalk', number: '3', position: 'Running back',
      action: 'art/cards/floyd-chalk-action.webp', portrait: 'art/cards/floyd-chalk-roster.webp', focus: [0.57, 0.45],
      stats: [["1,433", "Rush yards"], ["15", "Rush TDs"], ["5.8", "Yards per rush"]],
      profile: 'https://suutbirds.com/sports/football/roster/floyd-chalk/13039',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'will-burns', name: 'Will Burns', number: '7', position: 'Quarterback',
      action: 'art/cards/will-burns-action.webp', portrait: 'art/cards/will-burns-roster.webp', focus: [0.55, 0.42],
      stats: [["2,134", "Pass yards"], ["16", "Pass TDs"], ["13", "Rush TDs"]],
      profile: 'https://suutbirds.com/sports/football/roster/will-burns/12810',
      actionSource: 'https://suutbirds.com/news/2026/10/25/football-thunderbirds-erase-10-point-deficit-late-fall-31-28-on-final-play-field-goal-at-idaho.aspx', },
    { id: 'joshua-acord', name: 'Joshua Acord', number: '8', position: 'Tight end',
      action: 'art/cards/joshua-acord-action.webp', portrait: 'art/cards/joshua-acord-roster.webp', focus: [0.5, 0.42],
      stats: [["40", "Catches"], ["421", "Receiving yards"], ["7", "Receiving TDs"]],
      profile: 'https://suutbirds.com/sports/football/roster/joshua-acord/12993',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'parker-vance', name: 'Parker Vance', number: '22', position: 'Safety',
      action: 'art/cards/parker-vance-action.webp', portrait: 'art/cards/parker-vance-roster.webp', focus: [0.50, 0.48], cardZoom: 1.24,
      stats: [["95", "Tackles"], ["6", "Interceptions"], ["2.5", "Tackles for loss"]],
      profile: 'https://suutbirds.com/sports/football/roster/parker-vance/12868',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'david-spjut', name: 'David Spjut', number: '15', position: 'Wide receiver / returner',
      action: 'art/cards/david-spjut-action.webp', portrait: 'art/cards/david-spjut-roster.webp', focus: [0.52, 0.49], cardZoom: 1.30,
      stats: [["453", "Receiving yards"], ["305", "Punt return yards"], ["37", "Catches"]],
      profile: 'https://suutbirds.com/sports/football/roster/david-spjut/12861',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'myles-amey', name: 'Myles Amey', number: '11', position: 'Defensive end',
      action: 'art/cards/myles-amey-action.webp', portrait: 'art/cards/myles-amey-roster.webp', focus: [0.40, 0.34], cardZoom: 1.48,
      stats: [["35", "Tackles"], ["4", "Sacks"], ["6.5", "Tackles for loss"]],
      profile: 'https://suutbirds.com/sports/football/roster/myles-amey/12797',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'jayden-rogers', name: 'Jayden Rogers', number: '42', position: 'Kicker',
      action: 'art/cards/jayden-rogers-action.webp', portrait: 'art/cards/jayden-rogers-roster.webp', focus: [0.45, 0.44],
      stats: [["14/16", "Field goals"], ["54 yd", "Long field goal"], ["79", "Points scored"]],
      profile: 'https://suutbirds.com/sports/football/roster/jayden-rogers/12855',
      actionSource: 'https://suutbirds.com/news/2026/11/25/football-chalk-claims-big-sky-newcomer-of-the-year-as-six-thunderbirds-earn-all-conference-honors.aspx', },
    { id: 'mark-bails', name: 'Mark Bails', number: '5', position: 'Wide receiver',
      action: 'art/cards/mark-bails-action.webp', portrait: 'art/cards/mark-bails-roster.webp', focus: [0.51, 0.45],
      stats: [["570", "Receiving yards"], ["29", "Catches"], ["4", "Receiving TDs"]],
      profile: 'https://suutbirds.com/sports/football/roster/mark-bails/13106',
      actionSource: 'https://suutbirds.com/news/2026/9/12/football-thunderbirds-battle-fbs-foe-fall-58-24-in-fort-collins.aspx', },
    { id: 'lincoln-tuioti-mariner', name: 'Lincoln Tuioti-Mariner', number: '4', position: 'Linebacker',
      action: 'art/cards/lincoln-tuioti-mariner-action.webp', portrait: 'art/cards/lincoln-tuioti-mariner-roster.webp', focus: [0.5, 0.44],
      stats: [["47", "Tackles"], ["7", "Tackles for loss"], ["1", "Sack"]],
      profile: 'https://suutbirds.com/sports/football/roster/lincoln-tuioti-mariner/12867',
      actionSource: 'https://suutbirds.com/news/2026/6/2/burns-and-tuioti-mariner-selected-to-represent-southern-utah-at-2026-big-sky-football-kickoff-weekend.aspx', },
    { id: 'mason-stromstad', name: 'Mason Stromstad', number: '6', position: 'Linebacker',
      action: 'art/cards/mason-stromstad-action.webp', portrait: 'art/cards/mason-stromstad-roster.webp', focus: [0.52, 0.46],
      stats: [["71", "Tackles"], ["4", "Tackles for loss"], ["6", "QB hurries"]],
      profile: 'https://suutbirds.com/sports/football/roster/mason-stromstad/12862',
      actionSource: 'https://suutbirds.com/news/2026/8/27/football-thunderbirds-return-to-the-big-sky-with-showdown-at-no-2-montana.aspx', },
  ],
  homeGames: [
    { date: '2026-09-05', opponent: 'Weber State', points: 47, allowed: 42, rivalry: true,
      opponentLogo: 'art/weber-state-wildcat.webp',
      opponentHelmet: { color: '#4e2874', logo: 'art/weber-state-wildcat.webp' },
      highlightsUrl: 'https://www.youtube.com/watch?v=23Ghpkk-M-s',
      highlightsPoster: 'art/beehive-bowl-highlights.webp' },
    { date: '2026-09-26', opponent: 'Idaho State', opponentLogo: 'art/idaho-state-logo.png', points: 24, allowed: 28 },
    { date: '2026-10-17', opponent: 'UC Davis', opponentLogo: 'art/uc-davis-logo.png', points: 38, allowed: 17 },
    { date: '2026-10-31', opponent: 'Northern Arizona', opponentLogo: 'art/northern-arizona-logo.png', points: 27, allowed: 34 },
    { date: '2026-11-07', opponent: 'Northern Colorado', opponentLogo: 'art/northern-colorado-logo.png', points: 31, allowed: 24 },
    { date: '2026-11-21', opponent: 'Chicago State', opponentLogo: 'art/chicago-state-logo.png', points: 65, allowed: 3 },
  ],
  highlight: { date: '2026-09-05', title: 'The Beehive Bowl', detail: 'The T-Birds opened their home season with a rivalry win.' },
};

// The review link can supply a display name in its fragment without putting it in the demo files.
const previewOptions = window.location?.hash ? new URLSearchParams(window.location.hash.slice(1)) : null;
const previewName = previewOptions?.get('previewName')?.trim().replace(/\s+/g, ' ');
const namedReview = previewName && previewName.length <= 80;
window.footballFan = {
  name: namedReview ? previewName : 'John Doe',
  attended: ['2026-09-05', '2026-09-26', '2026-10-17', '2026-11-07'],
};
// The demo defaults to its fictional member. Real recipients get membership from their records.
const sharedChapter = window.location?.search && new URLSearchParams(window.location.search).has('s');
if (!sharedChapter && previewOptions?.get('demo') !== 'fan') {
  window.footballFan.donorClub = { level: 'level-3', since: 2019 };
}
