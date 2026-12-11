// Applied only to fictional previews. Private recipient configs are served separately.
(() => {
  const { footballSeason: season, footballFan: fan } = window;
  season.cardAnswerSamples = [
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
  ];
  const location = window.location;
  const options = location?.hash ? new URLSearchParams(location.hash.slice(1)) : null;
  const name = options?.get('previewName')?.trim().replace(/\s+/g, ' ');
  if (name && name.length <= 80) fan.name = name;
  if (options?.get('demo') === 'fan' || (location?.search && new URLSearchParams(location.search).has('s'))) {
    delete fan.donorClub;
  }
})();
