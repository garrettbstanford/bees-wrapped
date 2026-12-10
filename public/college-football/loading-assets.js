// Only the assets needed by the cover and opening block the first visit.
(() => {
  const season = window.footballSeason;
  const { artwork } = season;
  const base = document.currentScript.src;
  const images = (...paths) => paths.filter(Boolean).map(path => new URL(path, base).href);
  window.wrappedLoadingAssets = {
    start: {
      images: images(artwork.openingStadium || artwork.stadium,
        artwork.loadingMark || artwork.openingEmblem || artwork.emblem,
        artwork.recapField || 'art/kickoff-night-stadium.webp'),
      videos: images(season.introVideo),
    },
  };
})();
