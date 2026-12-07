(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('s') !== 'championship' || params.get('preview') !== 'indiana') return;
  window.footballHonorsPreview = {
    record: '16–0',
    background: 'art/championship/indiana-crowd.webp',
    photo: 'art/championship/indiana-trophy.webp',
    photoAlt: 'Indiana players gather around the national championship trophy',
    photoCredit: "Bobak Ha’Eri · CC BY 3.0 · AI-assisted cutout",
    photoSource: 'https://commons.wikimedia.org/wiki/File:2026-0119_NCG_postgame_trophy_ceremony.jpeg',
    photoLicense: 'https://creativecommons.org/licenses/by/3.0/',
    honors: [
      { type:'rank', name:'Final AP Poll', title:'No. 1', detail:'2025 Indiana Hoosiers' },
      { type:'national', name:'National', title:'Champions', detail:'Defeated Miami 27–21' },
      { type:'conference', name:'Big Ten', title:'Champions', detail:'Defeated Ohio State 13–10' },
      { type:'bowl', name:'Rose Bowl', title:'Champions', detail:'Defeated Alabama 38–3' },
      { type:'bowl', name:'Peach Bowl', title:'Champions', detail:'Defeated Oregon 56–22' },
    ],
  };
  document.body.dataset.loadRecap = 'false';
  document.body.dataset.loadingArt = '/college-football/art/championship/indiana-trophy.webp';
  document.querySelector('.site-loading-mark img').remove();
})();
