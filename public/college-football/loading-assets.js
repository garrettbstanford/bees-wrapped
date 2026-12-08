// Wait for the opening only. Warm each later chapter in story order.
(() => {
  const season = window.footballSeason;
  const { artwork, coachMessage, finale } = season;
  const base = document.currentScript.src;
  const asset = path => new URL(path, base).href;
  const images = (...paths) => paths.filter(Boolean).map(asset);
  const art = (...names) => images(...names.map(name => `art/${name}`));
  // season.js has already removed optional chapters and populated their media.
  const chapter = selector => document.querySelector(selector);
  const athleteCuts = [...document.querySelectorAll('.opening-athlete-cut video, .moment-cut video')];
  const oldFinale = season.finalePage && !finale;
  const flag = oldFinale ? { apple: 'art/finale-flag-apple.mov', other: 'art/finale-flag.webm' } :
    finale?.flagWebm ? { apple: finale.flagApple, other: finale.flagWebm } : null;
  const moment = chapter('.s-moment');
  const opponent = moment && [...season.homeGames, ...(season.otherGames ?? [])].find(game =>
    String(game.id ?? game.date) === moment.dataset.gameId);
  window.wrappedLoadingAssets = {
    start: {
      images: images(artwork.openingStadium || artwork.stadium,
        artwork.loadingMark || artwork.openingEmblem || artwork.emblem,
        moment && (season.helmet?.logo || artwork.emblem || artwork.openingEmblem),
        artwork.recapField || 'art/kickoff-night-stadium.webp'),
      videos: images(season.introVideo),
    },
    later: [
      { videos: [...new Set(athleteCuts.map(video => video.src).filter(Boolean))] },
      { images: art('scoreboard-night.webp') },
      chapter('.s-championship') && {
        images: images(season.championship?.background, season.championship?.photo,
          ...(season.championship?.honors ?? []).map(honor => honor.photo)),
      },
      chapter('.s-pack') && {
        images: [...art('pack-team-store.webp', 'pack-store-fabric.webp', 'pack-sealed.webp', 'pack-opening-poster.webp',
          'pack-opening-mask.webp', 'athlete-card-back.webp'), ...images(artwork.cardPack || 'art/athlete-pack.webp')],
        videos: art('pack-opening.mp4'),
      },
      chapter('.s-jersey') && {
        images: [...art('jersey-trophy-wall.webp', 'jersey-display-case.webp'), ...images(season.jersey?.artwork || 'art/jersey-blank.webp')],
      },
      moment && {
        images: [...art('rivalry-field-helmets.webp', 'rivalry-shell-left.webp', 'rivalry-shell-right.webp'),
          ...images(season.highlightTransition?.poster, opponent?.highlightsPoster,
            opponent?.opponentHelmet?.logo, opponent?.opponentLogo)],
      },
      chapter('.s-fan') && {
        images: [...art('fan-medallion.webp', 'fan-tailgate.webp', 'fan-wheel-pointer.webp'),
          ...images(season.highlightExitTransition?.poster)],
      },
      chapter('.s-coach') && { images: images(coachMessage?.headshot, coachMessage?.poster) },
      season.finalePage && {
        images: images(finale?.stadium, finale?.flagStill),
        videos: flag ? [{ apple: asset(flag.apple), other: asset(flag.other) }] : [],
        pages: images(season.finalePage),
      },
    ].filter(Boolean),
  };
})();
