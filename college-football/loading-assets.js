// What the recap downloads ahead of time, in the order the story reaches it.
// The loading screen waits only for `start` (the opening screens and film). Each `later` group
// downloads in the background after that, one slide's worth at a time, well before the story
// gets there. Left out on purpose:
// - fallback art (the opening film's motion image, the clip frame sheets, the finale flag's motion
//   image): the player loads it on demand, only on devices that can't play a clip;
// - images a page already requests for itself (the fan's chosen athlete card and fan icon);
// - art nothing shows (unused fan illustrations, sponsor logos while the finale's sponsor footer is off).
(() => {
  const art = name => `/college-football/art/${name}`;
  const openingImages = ['eccles-opener.webp', 'suu-thunderbird.png', 'kickoff-night-stadium.webp'];
  if (document.querySelector('.opening-card') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    openingImages.push('opening-electricity.webp');
  }
  window.wrappedLoadingAssets = {
    start: {
      images: openingImages.map(art),
      videos: [art('suu-opening-film.mp4')],
    },
    later: [
      { // Scoreboard
        images: ['scoreboard-night.webp', 'scoreboard-crowd-back.webp', 'scoreboard-crowd-front.webp'].map(art),
      },
      { // Athlete card pack
        images: ['athlete-pack.webp', 'pack-opening-poster.webp', 'athlete-card-back.webp'].map(art),
        videos: [art('pack-opening.mp4')],
      },
      { // Personalized jersey
        images: ['jersey-trophy-wall.webp', 'jersey-display-case.webp', 'jersey-blank.webp'].map(art),
      },
      { // A game you attended
        images: ['suu-rivalry-handoff.webp', 'rivalry-field-helmets.webp', 'rivalry-shell-left.webp',
          'rivalry-shell-right.webp', 'beehive-bowl-highlights.webp', 'weber-state-wildcat.webp'].map(art),
        videos: [art('suu-rivalry-handoff.mp4')],
      },
      { // Fan type
        images: ['suu-rivalry-exit.webp', 'fan-medallion.webp', 'fan-tailgate.webp', 'fan-wheel-pointer.webp'].map(art),
        videos: [art('suu-rivalry-exit.mp4')],
      },
      { // Coach message
        images: ['suu-coach-fitzgerald.webp', 'suu-coach-preview.webp'].map(art),
      },
      { // Finale: only the flag this browser plays (finale/Back_In_2027.html makes the same choice)
        videos: [{ apple: art('finale-flag-apple.mov'), other: art('finale-flag.webm') }],
        // The finale is its own page in a frame; fetching it now means the last swipe doesn't wait on it.
        pages: ['/college-football/finale/Back_In_2027.html'],
      },
    ],
  };
})();
