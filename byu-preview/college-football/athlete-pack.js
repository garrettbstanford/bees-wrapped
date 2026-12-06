(() => {
  const season = window.footballSeason;
  const fan = window.footballFan;
  const slide = document.querySelector('.s-pack');
  const pool = [...(season.athletes ?? [])].sort((a, b) => a.id.localeCompare(b.id));
  if (!pool.length) { slide.remove(); return; }

  const seed = `${season.slug}|${season.season}|${fan.id ?? fan.name ?? 'guest'}`;
  let hash = 2166136261;
  for (const character of seed) hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  const cards = [];
  const assigned = pool.findIndex(player => player.id === fan.cardId);
  while (cards.length < 3 && pool.length) {
    const index = !cards.length && assigned >= 0 ? assigned : (hash >>> 0) % pool.length;
    cards.push(pool.splice(index, 1)[0]);
    hash = Math.imul(hash ^ cards.length, 16777619);
  }
  const frame = slide.closest('.frame');
  const wrapper = slide.querySelector('.pack-wrapper');
  const stage = slide.querySelector('.pack-stage');
  const flight = slide.querySelector('.pack-card-flight');
  const firstMount = flight.querySelector('.pack-card-mount');
  const turn = slide.querySelector('.pack-card-turn');
  const heading = slide.querySelector('.pack-heading');
  const instruction = slide.querySelector('.pack-instruction');
  {
    // "Tap to open" lights up a letter at a time with each tap of the hand (transitions.css): read whole, shown as letters
    const readable = document.createElement('span');
    readable.className = 'wheel-sr';
    readable.textContent = instruction.textContent;
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    let index = 0;
    shown.append(...Array.from(instruction.textContent, character => {
      if (character === ' ') return ' ';
      const letter = document.createElement('span');
      letter.className = 'pack-char';
      letter.style.setProperty('--char-index', index++);
      letter.dataset.char = character;   // its white flare (athlete-pack.css)
      letter.textContent = character;
      return letter;
    }));
    instruction.replaceChildren(readable, shown);
  }
  const actions = slide.querySelector('.pack-actions');
  const save = slide.querySelector('.pack-save');
  const share = slide.querySelector('.pack-share');
  const pagination = slide.querySelector('.pack-pagination');
  const previous = pagination.querySelector('.pack-prev');
  const next = pagination.querySelector('.pack-next');
  const announcement = slide.querySelector('.pack-announcement');
  const film = slide.querySelector('.pack-film-video');
  const filmMatte = slide.querySelector('.pack-film-matte');
  const filmLayer = slide.querySelector('.pack-film');
  const filmPrint = slide.querySelector('.pack-film-print');
  const filmFlap = filmPrint.querySelector('.pack-film-flap');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const scriptUrl = document.currentScript.src;
  const { red, paper } = season.colors;
  const deck = cards.map((athlete, index) => {
    const mount = index ? firstMount.cloneNode(true) : firstMount;
    const canvas = mount.querySelector('.pack-card-front');
    const back = mount.querySelector('.pack-card-back');
    const stats = athlete.stats.slice(0, 3);
    const summary = `${athlete.name}, number ${athlete.number}, ${athlete.position}. ${stats.map(([value, label]) => `${value} ${label}`).join(', ')}.`;
    mount.style.setProperty('--card-index', index);
    mount.style.setProperty('--fan-direction', index === 1 ? -1 : 1);
    mount.setAttribute('aria-hidden', 'true');
    back.setAttribute('aria-hidden', 'true');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', summary);
    if (index) flight.insertBefore(mount, turn);
    return { athlete, mount, canvas, back, stats, summary, file:null, angle:180, spread:1 };
  });
  slide.classList.toggle('has-card-deck', deck.length > 1);
  let activeCard = 0;

  function loadImage(source) {
    if (!source) return Promise.resolve(null);
    return new Promise(resolve => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      const url = new URL(source, scriptUrl);
      if (url.origin !== location.origin) image.crossOrigin = 'anonymous';
      image.src = url.href;
    });
  }

  function renderCard({ athlete, canvas, stats }, action, portrait, logo) {
    const ctx = canvas.getContext('2d');
    const width = canvas.width, height = canvas.height;
    function rounded(x, y, w, h, radius) {
      ctx.beginPath();
      ctx.roundRect(x, y, w, h, radius);
    }
    function cover(image, x, y, w, h, focus = [.5, .43], zoom = 1) {
      const scale = Math.max(w/image.naturalWidth, h/image.naturalHeight) * zoom;
      const sw = w/scale, sh = h/scale;
      const sx = Math.max(0, Math.min(image.naturalWidth - sw, image.naturalWidth*focus[0] - sw/2));
      const sy = Math.max(0, Math.min(image.naturalHeight - sh, image.naturalHeight*focus[1] - sh/2));
      ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h);
    }
    function type(text, x, y, size, color, maxWidth, display = false) {
      ctx.font = display ? `italic 900 ${size}px Barlow, sans-serif` : `800 ${size}px Barlow, sans-serif`;
      ctx.fillStyle = color;
      ctx.fillText(String(text), x, y, maxWidth);
    }

    ctx.clearRect(0, 0, width, height);
    ctx.save();
    rounded(0, 0, width, height, 31);
    ctx.clip();
    ctx.fillStyle = '#20191d';
    ctx.fillRect(0, 0, width, height);
    rounded(19, 19, width-38, height-38, 18);
    ctx.fillStyle = '#29151d';
    ctx.fill();
    ctx.save();
    rounded(36, 112, 792, 708, 10);
    ctx.clip();
    if (action || portrait) cover(action ?? portrait, 36, 112, 792, 708,
      action ? athlete.focus : [.5,.38], action ? athlete.cardZoom ?? 1.25 : 1);
    const shade = ctx.createLinearGradient(0, 114, 0, 820);
    shade.addColorStop(0, '#120c15ae');
    shade.addColorStop(.19, '#0a07181c');
    shade.addColorStop(.62, '#0a071800');
    shade.addColorStop(1, '#100b18f5');
    ctx.fillStyle = shade;
    ctx.fillRect(36, 112, 792, 708);
    ctx.restore();

    ctx.strokeStyle = '#fff4e359';
    ctx.lineWidth = 1.5;
    rounded(29, 29, width-58, height-58, 13);
    ctx.stroke();
    rounded(48, 126, 216, 113, 12);
    ctx.fillStyle = '#0b0d17e9';
    ctx.fill();
    ctx.fillStyle = red;
    ctx.fillRect(49, 138, 6, 90);
    type('#', 65, 202, 48, '#f3c7ba', 38, true);
    type(athlete.number, 101, 218, 104, paper, 147, true);
    type(`${season.season}   /   ${season.team.toUpperCase()}`, 55, 80, 32, paper, 610);
    if (logo) {
      const logoWidth = 99, logoHeight = logoWidth*logo.naturalHeight/logo.naturalWidth;
      ctx.drawImage(logo, 699, 64-logoHeight/2, logoWidth, logoHeight);
    } else {
      ctx.textAlign = 'right';
      type(season.shortTeam, 803, 80, 31, paper, 100, true);
      ctx.textAlign = 'left';
    }

    const split = athlete.name.lastIndexOf(' ');
    const hasInset = action && portrait;
    type(athlete.position.toUpperCase(), 57, 729, 44, '#ffe1cf', hasInset ? 482 : 740);
    type((split < 0 ? '' : athlete.name.slice(0,split)).toUpperCase(), 54, 808, 82, paper, hasInset ? 486 : 740, true);
    type(athlete.name.slice(split+1).toUpperCase(), 49, 920, 140, paper, 752, true);
    if (hasInset) {
      const x = 689, y = 672, radius = 129;
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI*2);
      ctx.fillStyle = '#171520';
      ctx.fill();
      ctx.clip();
      cover(portrait, x-radius, y-radius, radius*2, radius*2, [.5,.35]);
      ctx.restore();
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI*2);
      ctx.strokeStyle = '#eddfc3';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    ctx.fillStyle = red;
    ctx.fillRect(53, 934, 758, 4);
    const statWidth = 758 / Math.max(stats.length,1);
    stats.forEach(([value, label], i) => {
      const x = 53 + i*statWidth;
      ctx.fillStyle = '#07080e55';
      ctx.fillRect(x+2, 952, statWidth-4, 140);
      ctx.textAlign = 'center';
      type(value, x + statWidth/2, 1019, 70, paper, statWidth - 19, true);
      const words = label.toUpperCase().split(' ');
      const lines = [''];
      ctx.font = '800 30px Barlow, sans-serif';
      for (const word of words) {
        const candidate = `${lines.at(-1)} ${word}`.trim();
        if (lines.length === 1 && lines[0] && ctx.measureText(candidate).width > statWidth-22) lines.push(word);
        else lines[lines.length - 1] = candidate;
      }
      lines.forEach((line, j) => type(line, x + statWidth/2, 1054 + j*28, 30, '#fff3e8', statWidth - 16));
    });
    ctx.textAlign = 'right';
    type(season.mascot.toUpperCase(), 810, 1129, 22, '#efdfd9', 385);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  const cardArtwork = Promise.all([
    loadImage(season.artwork?.openingEmblem || season.artwork?.emblem),
    document.fonts.load('italic 900 90px Barlow').catch(() => []),
    document.fonts.load('800 30px Barlow').catch(() => []),
  ]);
  for (const card of deck) {
    const { athlete, canvas } = card;
    Promise.all([loadImage(athlete.action), loadImage(athlete.portrait), cardArtwork])
      .then(([action, portrait, [logo]]) => {
        renderCard(card, action, portrait, logo);
        canvas.toBlob(blob => {
          if (!blob) return;
          card.file = new File([blob], `${season.slug}-${athlete.id}-${season.season}.png`, { type:'image/png' });
          syncCardActions();
        }, 'image/png');
      });
  }

  let phase = 'sealed', focusReveal = false, filmCallback = 0, filmGuard = 0;
  const hasVideoFrameCallback = typeof film.requestVideoFrameCallback === 'function';
  const foilTearFrame = 6; // The foil first splits here, 250 ms into the 24 fps clip.
  const lastTrackedFrame = 45;
  let lastFilmFrame = -1;

  // One row per exposed frame (8–45), measured in the film’s 420 × 630 coordinate space.
  // Each row starts with the full card bounds, followed by the visible edge behind the foil.
  const firstTrackedFrame = 8;
  const cardTrack = [
    [76, 111, 338, 570, 227, 108, 196, 158, 179, 202, 140, 369, 140, 194, 136, 151, 125, 130, 102, 111],
    [76, 114, 338, 573, 312, 110, 278, 109, 272, 115, 257, 116, 254, 119, 210, 115, 142, 115, 127, 117, 122, 126, 99, 126, 101, 130, 114, 136, 115, 140, 134, 156, 141, 171, 141, 238, 145, 277, 143, 350, 147, 356, 157, 356, 185, 328, 186, 319, 199, 306, 199, 300, 217, 282, 246, 282, 268, 263, 279, 248, 279, 211, 299, 191, 300, 177, 322, 151, 322, 138, 327, 132, 324, 129, 324, 122],
    [76, 118, 338, 576, 314, 128, 248, 127, 247, 118, 208, 113, 129, 116, 135, 121, 200, 118, 217, 121, 217, 127, 99, 126, 101, 130, 114, 136, 115, 140, 134, 157, 140, 170, 140, 230, 145, 277, 141, 356, 144, 365, 143, 392, 146, 399, 143, 410, 139, 413, 144, 414, 144, 426, 154, 413, 175, 395, 168, 387, 168, 380, 182, 360, 186, 345, 208, 311, 215, 292, 250, 239, 262, 212, 319, 145, 308, 144],
    [76, 121, 338, 580, 328, 128, 278, 127, 277, 123, 247, 116, 215, 113, 151, 114, 151, 119, 202, 117, 223, 121, 223, 127, 98, 126, 99, 129, 113, 135, 114, 140, 133, 156, 140, 174, 139, 229, 144, 276, 141, 356, 145, 428, 157, 415, 195, 346],
    [76, 124, 338, 583, 325, 127, 98, 126, 112, 135, 114, 140, 133, 156, 140, 174, 143, 326, 146, 327, 140, 354, 143, 364, 142, 392, 145, 393, 143, 424, 155, 409, 233, 270],
    [76, 124, 338, 583, 323, 128, 98, 126, 99, 130, 112, 136, 113, 141, 133, 156, 140, 170, 140, 238, 144, 277, 141, 357, 145, 394, 142, 428, 174, 397, 167, 390, 167, 383, 191, 338, 254, 231],
    [76, 124, 338, 584, 323, 128, 95, 126, 97, 131, 113, 136, 114, 140, 133, 156, 140, 171, 140, 238, 144, 277, 141, 356, 145, 394, 140, 428, 172, 398, 165, 391, 166, 382, 247, 242],
    [76, 125, 338, 584, 321, 127, 99, 126, 100, 130, 113, 136, 114, 140, 133, 156, 141, 175, 140, 238, 144, 277, 141, 356, 142, 393, 145, 394, 142, 406, 143, 419, 139, 427, 170, 399, 164, 393, 166, 379, 235, 259],
    [76, 125, 338, 584, 321, 128, 98, 127, 112, 136, 113, 141, 133, 156, 141, 175, 140, 238, 144, 277, 141, 356, 142, 393, 145, 394, 143, 419, 138, 427, 170, 399, 164, 393, 168, 375, 235, 258],
    [76, 114, 338, 573, 326, 122, 323, 127, 262, 127, 262, 121, 277, 117, 230, 114, 230, 126, 98, 125, 98, 132, 104, 131, 114, 136, 115, 141, 134, 157, 141, 175, 141, 260, 145, 277, 143, 326, 146, 328, 142, 337, 143, 392, 147, 396, 154, 396, 160, 389, 236, 258],
    [76, 117, 341, 577, 333, 117, 330, 120, 85, 119, 95, 119, 96, 133, 102, 132, 112, 137, 113, 142, 134, 161, 138, 171, 144, 328, 140, 357, 142, 393, 146, 396, 192, 343, 189, 336, 208, 304],
    [68, 109, 343, 570, 342, 117, 331, 112, 79, 109, 72, 115, 70, 134, 67, 135, 93, 143, 101, 141, 111, 148, 110, 153, 118, 156, 131, 168, 137, 181, 139, 271, 142, 287, 141, 402, 148, 403, 192, 352, 189, 344, 236, 269],
    [69, 85, 347, 547, 315, 85, 205, 85, 161, 95, 87, 94, 73, 110, 71, 142, 68, 143, 105, 151, 112, 161, 134, 178, 139, 189, 140, 279, 143, 295, 141, 317, 142, 343, 145, 345, 141, 354, 142, 409, 145, 411, 183, 368, 184, 359, 251, 254, 328, 149, 335, 131, 347, 120, 337, 106],
    [70, 88, 348, 549, 335, 88, 205, 88, 174, 96, 82, 96, 72, 106, 71, 146, 68, 147, 102, 153, 111, 164, 132, 179, 139, 193, 142, 347, 145, 348, 140, 363, 143, 404, 153, 404, 175, 377, 198, 355, 192, 353, 193, 347, 259, 242, 326, 153, 333, 133, 349, 121, 346, 99],
    [72, 90, 350, 551, 340, 95, 81, 92, 73, 97, 73, 159, 92, 166, 100, 164, 108, 171, 107, 177, 112, 176, 130, 191, 135, 200, 138, 293, 142, 309, 139, 330, 141, 358, 144, 359, 144, 363, 141, 364, 139, 385, 141, 423, 144, 426, 171, 384, 197, 356, 198, 347, 233, 291, 301, 190, 317, 170, 322, 170, 324, 152, 329, 143, 342, 131, 349, 130, 347, 102],
    [71, 90, 350, 551, 338, 93, 82, 90, 73, 101, 73, 160, 82, 170, 101, 173, 106, 183, 111, 183, 129, 199, 134, 209, 135, 268, 138, 296, 141, 297, 138, 332, 142, 365, 139, 374, 140, 429, 143, 432, 173, 389, 199, 361, 197, 354, 313, 181, 328, 170, 330, 154, 344, 140, 349, 139, 349, 106],
    [71, 90, 350, 551, 338, 93, 84, 90, 77, 92, 73, 102, 73, 179, 89, 187, 96, 184, 105, 190, 106, 194, 129, 212, 133, 222, 139, 343, 137, 349, 140, 363, 137, 402, 139, 445, 165, 408, 195, 377, 194, 369, 273, 252, 329, 180, 332, 180, 333, 173, 342, 159, 351, 154, 347, 153, 347, 104],
    [70, 90, 350, 551, 340, 95, 327, 91, 152, 93, 151, 90, 85, 90, 75, 94, 73, 181, 70, 182, 86, 186, 96, 185, 105, 190, 106, 196, 114, 199, 129, 213, 134, 227, 134, 281, 140, 328, 139, 377, 142, 378, 138, 387, 139, 445, 163, 412, 193, 380, 192, 374, 274, 254, 319, 194, 334, 181, 337, 170, 347, 156, 350, 156, 347, 154, 347, 126, 354, 125, 348, 124, 347, 105],
    [70, 91, 351, 552, 341, 96, 285, 94, 284, 91, 216, 91, 215, 94, 209, 94, 208, 91, 192, 91, 191, 94, 144, 93, 143, 90, 86, 90, 76, 94, 73, 182, 87, 186, 87, 191, 82, 196, 91, 185, 106, 190, 106, 196, 114, 199, 130, 214, 135, 228, 135, 282, 140, 329, 139, 378, 142, 379, 138, 388, 137, 404, 140, 414, 139, 446, 165, 411, 193, 383, 193, 375, 251, 287, 317, 195, 334, 180, 338, 168, 349, 157, 347, 105],
    [69, 91, 351, 553, 341, 96, 332, 95, 331, 92, 304, 92, 303, 95, 247, 94, 246, 91, 168, 91, 167, 94, 87, 90, 75, 95, 69, 102, 75, 102, 74, 183, 68, 185, 81, 185, 89, 189, 90, 186, 95, 186, 104, 191, 106, 196, 127, 214, 132, 224, 133, 283, 139, 329, 138, 378, 141, 379, 136, 405, 139, 415, 138, 444, 142, 444, 165, 412, 199, 378, 196, 376, 197, 370, 252, 287, 306, 212, 335, 180, 343, 162, 350, 158, 347, 155, 348, 110],
    [69, 92, 352, 554, 340, 97, 80, 94, 75, 106, 72, 203, 75, 207, 83, 204, 97, 212, 108, 223, 112, 235, 121, 320, 127, 337, 128, 411, 132, 418, 133, 451, 143, 449, 178, 400, 207, 369, 206, 364, 306, 221, 335, 188, 341, 189, 341, 179, 352, 167, 347, 165, 350, 138, 348, 111],
    [68, 93, 352, 555, 339, 98, 78, 96, 74, 107, 73, 267, 70, 268, 79, 307, 90, 322, 89, 337, 97, 355, 97, 367, 101, 371, 108, 399, 108, 411, 110, 415, 115, 416, 113, 423, 118, 447, 125, 452, 122, 458, 125, 463, 123, 472, 128, 471, 130, 475, 143, 460, 151, 458, 147, 458, 146, 453, 189, 396, 216, 370, 216, 363, 289, 267, 335, 213, 351, 212, 352, 200, 346, 198, 347, 109],
    [67, 94, 353, 556, 340, 98, 86, 95, 75, 102, 71, 313, 68, 322, 75, 336, 76, 351, 87, 367, 87, 376, 95, 386, 100, 399, 105, 400, 109, 418, 107, 425, 114, 437, 114, 451, 119, 450, 122, 454, 122, 459, 119, 460, 121, 472, 126, 473, 127, 480, 145, 459, 155, 457, 151, 457, 150, 452, 169, 425, 191, 399, 216, 376, 216, 371, 250, 334, 301, 270, 340, 228, 348, 227, 352, 216, 351, 199, 347, 197, 347, 109],
    [65, 91, 351, 553, 339, 94, 331, 95, 330, 91, 224, 91, 223, 95, 74, 93, 70, 379, 64, 382, 95, 417, 104, 442, 103, 449, 110, 464, 113, 464, 117, 471, 117, 478, 111, 478, 117, 484, 119, 493, 107, 505, 152, 457, 160, 456, 156, 455, 156, 451, 207, 400, 235, 381, 235, 374, 351, 257, 348, 253, 348, 106],
    [63, 92, 350, 554, 341, 94, 328, 93, 327, 90, 231, 90, 230, 94, 186, 94, 185, 90, 71, 93, 74, 94, 71, 103, 70, 419, 79, 417, 96, 437, 96, 448, 101, 452, 105, 466, 116, 477, 118, 495, 154, 457, 181, 453, 174, 453, 173, 448, 196, 421, 232, 397, 234, 390, 252, 372, 279, 351, 333, 297, 347, 288, 350, 282, 349, 106],
    [61, 93, 350, 555, 340, 95, 79, 93, 72, 99, 70, 501, 66, 503, 70, 504, 89, 526, 94, 526, 145, 471, 161, 461, 195, 456, 195, 453, 218, 434, 215, 432, 216, 427, 348, 343, 348, 104],
    [62, 93, 350, 556, 340, 95, 79, 93, 71, 100, 69, 499, 66, 505, 92, 527, 101, 523, 103, 517, 123, 495, 149, 472, 165, 464, 194, 460, 206, 446, 206, 441, 213, 438, 224, 426, 310, 374, 348, 357, 348, 104],
    [63, 93, 349, 556, 339, 95, 79, 93, 71, 100, 68, 495, 78, 505, 87, 507, 98, 519, 103, 519, 142, 477, 162, 463, 247, 461, 195, 461, 194, 455, 198, 445, 229, 420, 238, 418, 237, 413, 279, 383, 347, 343, 348, 107],
    [61, 111, 354, 575, 342, 113, 103, 111, 102, 114, 77, 114, 69, 124, 69, 566, 75, 573, 126, 573, 158, 545, 249, 544, 250, 533, 264, 519, 264, 492, 271, 488, 259, 488, 256, 481, 267, 471, 312, 449, 333, 433, 348, 431, 349, 124, 353, 123, 347, 121],
    [61, 106, 354, 572, 78, 106, 69, 116, 69, 557, 73, 567, 144, 567, 145, 574, 148, 566, 252, 565, 266, 551, 277, 547, 290, 537, 304, 534, 332, 514, 346, 513, 349, 118, 342, 108, 336, 106],
    [61, 92, 355, 558, 76, 92, 69, 105, 69, 545, 73, 556, 182, 558, 339, 554, 349, 547, 346, 546, 349, 209, 354, 208, 354, 155, 349, 154, 349, 106, 353, 105, 351, 101, 346, 102, 345, 95, 335, 92],
    [60, 83, 355, 548, 70, 85, 60, 99, 61, 531, 64, 540, 72, 547, 336, 547, 343, 544, 352, 530, 354, 99, 351, 92, 345, 86, 336, 83],
    [60, 79, 355, 544, 69, 81, 60, 94, 61, 526, 65, 537, 72, 543, 337, 542, 344, 539, 352, 525, 352, 89, 338, 79],
    [60, 77, 355, 542, 70, 79, 60, 93, 61, 525, 64, 534, 72, 541, 342, 539, 352, 523, 354, 93, 351, 86, 337, 77],
    [60, 77, 355, 542, 70, 79, 60, 93, 61, 526, 64, 534, 72, 541, 342, 539, 352, 524, 354, 94, 351, 86, 345, 80, 336, 77],
    [60, 77, 355, 543, 70, 79, 60, 92, 61, 526, 64, 534, 73, 542, 342, 539, 350, 530, 352, 523, 354, 94, 351, 86, 345, 80, 334, 77],
    [60, 77, 355, 544, 70, 79, 60, 93, 61, 526, 64, 534, 73, 541, 108, 542, 337, 541, 344, 538, 352, 523, 354, 93, 351, 86, 337, 77],
    [60, 77, 355, 544, 70, 79, 60, 93, 61, 525, 64, 533, 76, 541, 332, 543, 343, 540, 352, 526, 352, 87, 346, 80, 338, 77],
  ];
  const percent = (value, length) => `${value / length * 100}%`;
  // Upper left and right corners of the printed foil on frames 5–9 of the 420 × 630 crop.
  // The lower tip stays at (140, 425). Frame 10 exposes the silver underside.
  const flapTrack = [
    [142, 120, 365, 120],
    [150, 118, 365, 120],
    [171, 115, 365, 120],
    [227, 110, 366, 126],
    [307, 110, 376, 177],
  ];
  function paintFilm(index) {
    if (index === lastFilmFrame) return;
    lastFilmFrame = index;
    // The matte is an 8-column, 6-row sheet in the same frame order as the film.
    filmMatte.style.maskPosition = `${percent(index % 8, 7)} ${percent(Math.floor(index / 8), 5)}`;
    const flap = flapTrack[index - 5];
    filmFlap.hidden = index >= 5 + flapTrack.length;
    if (flap) {
      const [lx, ly, rx, ry] = flap;
      // Map the sealed top edge (140,120)–(365,120) around the pinned lower tip.
      filmFlap.style.transform = `matrix(${(rx-lx)/225},${(ry-ly)/225},${(140-lx)/305},${(425-ly)/305},0,0)`;
    } else if (index < 5) {
      filmFlap.style.transform = '';
    }
    const buckle = limit((index - 25) / 11, 1);
    filmPrint.style.setProperty('--print-bend', Math.max(0, buckle));
    const track = cardTrack[index - firstTrackedFrame];
    slide.classList.toggle('has-film-card', Boolean(track));
    if (!track) return;
    const [left, top, right, bottom, ...points] = track;
    const width = right - left, height = bottom - top;
    const path = [];
    for (let i = 0; i < points.length; i += 2) {
      path.push(`${percent(points[i] - left, width)} ${percent(points[i + 1] - top, height)}`);
    }
    stage.style.setProperty('--film-card-x', (left + right) / 840 - .5);
    stage.style.setProperty('--film-card-y', (top + bottom) / 1260 - .5);
    stage.style.setProperty('--film-card-w', width / 420);
    stage.style.setProperty('--film-card-h', height / 630);
    flight.style.clipPath = `polygon(${path.join(',')})`;
  }

  function scheduleFilmFrame() {
    filmCallback = hasVideoFrameCallback
      ? film.requestVideoFrameCallback(tickFilm)
      : requestAnimationFrame(tickFilm);
  }

  function tickFilm(_now, metadata) {
    const index = metadata ? Math.round(metadata.mediaTime * 24) : Math.floor(film.currentTime * 24 + .08);
    if (lastFilmFrame < foilTearFrame && index >= foilTearFrame) window.sound?.effect('foilRip', wrapper);
    paintFilm(Math.min(lastTrackedFrame, index));
    scheduleFilmFrame();
  }

  function stopFilm() {
    if (hasVideoFrameCallback) film.cancelVideoFrameCallback(filmCallback);
    else cancelAnimationFrame(filmCallback);
    film.pause();
    clearTimeout(filmGuard);
  }

  function revealFilmDeck() {
    if (!slide.classList.contains('is-filming')) return;
    stopFilm();
    paintFilm(lastTrackedFrame);
    flight.style.clipPath = '';
    slide.classList.add('has-finished-pack-film');
    void flight.offsetWidth;
    slide.classList.replace('is-filming', deck.length > 1 ? 'is-film-fanning' : 'is-film-flipping');
  }

  function filmFailed() {
    stopFilm();
    slide.classList.remove('has-pack-film', 'has-film-card', 'is-filming');
    flight.style.clipPath = '';
  }

  film.addEventListener('error', filmFailed);
  film.addEventListener('ended', revealFilmDeck);
  film.addEventListener('playing', () => clearTimeout(filmGuard));
  const syncFilmPlayback = () => {
    if (!slide.classList.contains('is-filming')) return;
    if (document.hidden || frame.classList.contains('paused')) film.pause();
    else if (film.paused && !film.ended) film.play().catch(filmFailed);
  };
  new MutationObserver(syncFilmPlayback).observe(frame, { attributeFilter:['class'] });
  document.addEventListener('visibilitychange', syncFilmPlayback);
  if (!film.error) slide.classList.add('has-pack-film');

  const swipeDistance = 20; // CSS pixels of sideways travel to turn one page in the deck
  let cardDrag = null, skipTurnClick = false;
  let deckMotion = null, motionFrame = 0, peekFrame = 0;
  let edgeBounce = null;

  const limit = (amount, maximum) => Math.max(-maximum, Math.min(maximum, amount));
  const clamp = value => Math.max(0, Math.min(1, value));
  const mix = (from, to, progress) => from + (to - from) * progress;
  const easeOut = progress => 1 - (1 - progress) ** 3;

  function syncCardActions() {
    save.disabled = share.disabled = !deck[activeCard].file;
  }

  function describeCard() {
    const { angle, back, canvas } = deck[activeCard];
    const front = Math.abs(angle / 180) % 2 === 1;
    turn.setAttribute('aria-label', front ? 'Turn card to the back' : 'Turn card to the front');
    canvas.setAttribute('aria-hidden', String(!front));
    back.setAttribute('aria-hidden', String(front));
  }

  function showCard(index) {
    if (index < 0 || index >= deck.length) return;
    const changed = activeCard !== index;
    activeCard = index;
    flight.style.setProperty('--deck-position', index);
    deck.forEach(({ mount }, position) => mount.setAttribute('aria-hidden', String(position !== index)));
    previous.setAttribute('aria-disabled', String(index === 0));
    next.setAttribute('aria-disabled', String(index === deck.length - 1));
    describeCard();
    syncCardActions();
    if (changed) window.sound?.effect('card', turn);
    if (phase === 'revealed') announcement.textContent = `Card ${index + 1} of ${deck.length}. ${deck[index].summary}`;
  }
  showCard(0);

  function setSpread(card, spread) {
    card.spread = spread;
    card.mount.style.setProperty('--card-spread', spread);
  }

  function peekDeck(delay) {
    cancelAnimationFrame(peekFrame);
    const cardsBehind = deck.filter(card => card.spread < 1);
    if (!cardsBehind.length) return;
    const start = performance.now();
    const initial = cardsBehind.map(card => card.spread);
    function step(now) {
      cardsBehind.forEach((card, index) => {
        const progress = easeOut(clamp((now - start - delay - index * 165) / 490));
        setSpread(card, mix(initial[index], 1, progress));
      });
      if (cardsBehind.at(-1).spread < 1) peekFrame = requestAnimationFrame(step);
    }
    peekFrame = requestAnimationFrame(step);
  }

  function paintSwipe(progress) {
    const landed = progress === 1 && deckMotion.progress < 1 && deckMotion.target > activeCard;
    deckMotion.progress = progress;
    flight.style.setProperty('--deck-position', mix(activeCard, deckMotion.target, progress));
    flight.style.setProperty('--swipe-progress', progress);
    if (landed && !reduce.matches) {
      // Compress into the left pile, then spring past the resting edge and settle.
      edgeBounce?.cancel();
      edgeBounce = deck[activeCard].mount.animate([
        { transform:'none', easing:'ease-out' },
        { offset:.20, transform:'translateX(-4px) skewX(-1.4deg) scale(.968,1.015)', easing:'ease-in-out' },
        { offset:.51, transform:'translateX(5px) skewX(.85deg) scale(1.018,.993)', easing:'ease-in-out' },
        { offset:.76, transform:'translateX(-2px) skewX(-.3deg) scale(.995,1.003)', easing:'ease-in-out' },
        { transform:'none' },
      ], { duration:360 });
    }
  }

  function clearSwipe() {
    cancelAnimationFrame(motionFrame);
    deckMotion = null;
    flight.style.setProperty('--deck-position', activeCard);
    flight.style.removeProperty('--swipe-progress');
  }

  function startSwipe(target) {
    cancelAnimationFrame(peekFrame);
    flight.classList.remove('is-deck-rebounding');
    flight.style.removeProperty('--deck-edge');
    deckMotion = { target, direction:Math.sign(activeCard - target), span:flight.clientWidth * 1.06, progress:0, destination:0 };
  }

  function settleSwipe(destination) {
    if (!deckMotion) { peekDeck(0); return; }
    cancelAnimationFrame(motionFrame);
    const motion = deckMotion;
    const { target, progress } = motion;
    deckMotion.destination = destination;
    const start = performance.now();
    const parking = destination && target > activeCard;
    const duration = parking ? 310 * (1 - progress)
      : destination ? mix(300, 510, 1 - progress) : mix(180, 380, progress);
    function step(now) {
      const time = duration ? clamp((now - start) / duration) : 1;
      // Carry a little speed into contact rather than coasting to a stop before the bounce.
      const travel = parking ? time * (1.6 - .6 * time) : easeOut(time);
      paintSwipe(mix(progress, destination, travel));
      if (time < 1) {
        motionFrame = requestAnimationFrame(step);
        return;
      }
      clearSwipe();
      if (destination) {
        deck.forEach(card => setSpread(card, 1));
        showCard(target);
        if (motion.nextStep) browseCard(motion.nextStep);
      } else {
        peekDeck(0);
      }
    }
    motionFrame = requestAnimationFrame(step);
  }

  function browseCard(step) {
    const settling = deckMotion?.destination === 1;
    const index = (settling ? deckMotion.target : activeCard) + step;
    if (index < 0 || index >= deck.length || cardDrag) return;
    if (settling) {
      deckMotion.nextStep = step;
      return;
    }
    if (reduce.matches) { showCard(index); return; }
    if (deckMotion && deckMotion.target !== index) clearSwipe();
    if (!deckMotion) startSwipe(index);
    settleSwipe(1);
  }

  function finish({ leaving = false } = {}) {
    if (phase !== 'opening') return;
    phase = 'revealed';
    stopFilm();
    flight.style.clipPath = '';
    slide.classList.remove('is-filming', 'is-film-fanning', 'is-film-flipping');
    if (slide.classList.contains('has-pack-film')) slide.classList.add('has-finished-pack-film');
    slide.classList.replace('is-opening', 'is-revealed');
    wrapper.hidden = true;
    instruction.hidden = true;
    // Leaving during the opening finishes the deck for the next visit.
    // Keep the buttons hidden until that visit so they never flash on the outgoing slide.
    actions.hidden = leaving;
    pagination.hidden = deck.length < 2;
    turn.hidden = false;
    flight.removeAttribute('aria-hidden');
    heading.removeAttribute('aria-label');
    heading.textContent = 'Legendary Pull!';
    if (!leaving && !reduce.matches && slide.classList.contains('active')) {
      deck.slice(1).forEach(card => setSpread(card, 0));
      peekDeck(335);
    }
    frame.dispatchEvent(new CustomEvent('packrevealed', { detail:slide }));
    showCard(activeCard);
    if (!leaving && focusReveal && slide.classList.contains('active')) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll:true });
    }
  }

  function open(fromKeyboard = false) {
    slide.classList.remove('is-pack-pressed');
    if (phase !== 'sealed' || !slide.classList.contains('active')) return;
    phase = 'opening';
    focusReveal = fromKeyboard;
    stage.style.setProperty('--tear', 1);
    wrapper.setAttribute('aria-disabled','true');
    if (!reduce.matches && slide.classList.contains('has-pack-film')) {
      const { translate, rotate } = getComputedStyle(filmLayer);
      slide.classList.add('is-filming');
      filmLayer.animate([{ translate, rotate }, { translate:'none', rotate:'none' }], { duration:150, easing:'ease-out' });
    }
    slide.classList.add('is-opening');
    if (reduce.matches) { finish(); return; }
    if (slide.classList.contains('is-filming')) {
      film.play().catch(filmFailed);
      filmGuard = setTimeout(() => {
        if (slide.classList.contains('is-filming')) filmFailed();
      }, 4500);
      scheduleFilmFrame();
    }
  }

  // A finger or the mouse pressing on the sealed pack pushes it in where it's pressed (.is-pack-pressed, --press-x/-y,
  // transitions.css). Letting go opens it, once the press has bottomed out, so even a quick tap shows it; let go off
  // the pack, or swipe away, and it springs back. A key opens it at once.
  const PRESS_HOLD = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--press-in')) * 1000 || 200;
  let pressedAt = -Infinity, pendingOpen = 0;
  const unpress = () => { if (!pendingOpen) slide.classList.remove('is-pack-pressed'); };
  wrapper.addEventListener('pointerdown', event => {
    if (phase !== 'sealed' || !slide.classList.contains('active') || event.button > 0 || reduce.matches) return;
    const box = (slide.classList.contains('has-pack-film') ? wrapper : wrapper.querySelector('.pack-sleeve')).getBoundingClientRect();
    const across = (value, start, size) => Math.max(-1, Math.min(1, (value - start) / size * 2 - 1)).toFixed(3);
    stage.style.setProperty('--press-x', across(event.clientX, box.left, box.width));
    stage.style.setProperty('--press-y', across(event.clientY, box.top, box.height));
    pressedAt = performance.now();
    slide.classList.add('is-pack-pressed');
  });
  wrapper.addEventListener('pointercancel', unpress);
  wrapper.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') unpress(); });
  wrapper.addEventListener('pointerup', () => setTimeout(unpress, 80));   // unless the tap's click has come to open it
  wrapper.addEventListener('click', event => {
    const fromKeyboard = event.detail === 0;
    const wait = fromKeyboard || !slide.classList.contains('is-pack-pressed') ? 0 : pressedAt + PRESS_HOLD - performance.now();
    clearTimeout(pendingOpen);
    pendingOpen = 0;
    if (wait <= 0) { open(fromKeyboard); return; }
    pendingOpen = setTimeout(() => { pendingOpen = 0; open(); }, wait);
  });
  flight.addEventListener('animationend', event => {
    if (event.animationName === 'pack-card-fan') slide.classList.replace('is-film-fanning', 'is-film-flipping');
    if (event.animationName === 'pack-card-flip' && firstMount.contains(event.target)) finish();
  });
  previous.addEventListener('click', () => browseCard(-1));
  next.addEventListener('click', () => browseCard(1));
  slide.addEventListener('keydown', event => {
    if (phase !== 'revealed' || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    if (!event.repeat) browseCard(event.key === 'ArrowRight' ? 1 : -1);
  });
  // Trackpad momentum can deliver many wheel events after a single two-finger swipe.
  let lastWheel = -Infinity, wheelAxis, wheelTravel, wheelMoved;
  slide.addEventListener('wheel', event => {
    if (phase !== 'revealed' || deck.length < 2 || event.ctrlKey || (!event.deltaX && !event.deltaY)) return;
    if (event.timeStamp - lastWheel >= 200) {
      wheelAxis = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? 'x' : 'y';
      wheelTravel = 0;
      wheelMoved = false;
    }
    lastWheel = event.timeStamp;
    if (wheelAxis !== 'x') return;
    event.preventDefault();
    if (wheelMoved) return;
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? slide.clientWidth : 1;
    wheelTravel += event.deltaX * unit;
    if (Math.abs(wheelTravel) >= swipeDistance) {
      wheelMoved = true;
      browseCard(Math.sign(wheelTravel));
    }
  }, { passive:false });

  turn.addEventListener('pointerdown', event => {
    if (phase !== 'revealed' || event.button !== 0 || !event.isPrimary) return;
    const settling = deckMotion?.destination === 1;
    if (!settling) cancelAnimationFrame(motionFrame);
    flight.classList.remove('is-deck-rebounding');
    const cardBox = turn.getBoundingClientRect();
    skipTurnClick = Boolean(deckMotion) || event.clientX < cardBox.left || event.clientX > cardBox.right;
    const offset = deckMotion && !settling ? deckMotion.progress * deckMotion.span * deckMotion.direction : 0;
    cardDrag = { id:event.pointerId, x:event.clientX, y:event.clientY, offset, axis:null, settling };
    turn.setPointerCapture(event.pointerId);
  });
  function trackDrag(event) {
    if (cardDrag?.id !== event.pointerId) return;
    const dx = event.clientX - cardDrag.x;
    const dy = event.clientY - cardDrag.y;
    if (!cardDrag.axis && Math.max(Math.abs(dx), Math.abs(dy)) >= 8) {
      if (Math.abs(dx) >= Math.abs(dy)) cardDrag.axis = 'x';
      else if (Math.abs(dy) > Math.abs(dx) * 1.3) cardDrag.axis = 'y';
      skipTurnClick = true;
    }
    if (cardDrag.axis !== 'x' || deck.length < 2) return;
    event.preventDefault(); // Keep a sideways swipe in the deck even if the finger later drifts vertically.
    if (reduce.matches || (cardDrag.settling && deckMotion?.destination)) return;
    const offset = cardDrag.offset + dx;
    const target = activeCard - Math.sign(offset);
    if (deckMotion && target !== deckMotion.target) clearSwipe();
    if (target < 0 || target >= deck.length) {
      flight.style.setProperty('--deck-edge', `${limit(offset * .18, 25)}px`);
      return;
    }
    if (target === activeCard) return;
    if (!deckMotion) startSwipe(target);
    paintSwipe(clamp(Math.abs(offset) / deckMotion.span));
  }
  turn.addEventListener('pointermove', trackDrag);
  turn.addEventListener('pointerup', event => {
    if (cardDrag?.id !== event.pointerId) return;
    trackDrag(event);
    const dx = event.clientX - cardDrag.x;
    const { axis, settling, offset } = cardDrag;
    cardDrag = null;
    if (axis === 'x' && deck.length > 1) {
      const travel = dx + offset;
      const commit = Math.abs(travel) >= swipeDistance;
      if (reduce.matches || (settling && deckMotion?.destination)) {
        if (commit) browseCard(-Math.sign(travel));
      } else {
        settleSwipe(Number(commit));
      }
    } else if (deckMotion && !deckMotion.destination) {
      settleSwipe(0);
    }
    releaseEdge();
  });
  function releaseEdge() {
    if (!flight.style.getPropertyValue('--deck-edge')) return;
    flight.classList.add('is-deck-rebounding');
    flight.style.removeProperty('--deck-edge');
  }
  turn.addEventListener('lostpointercapture', () => {
    if (!cardDrag) return;
    cardDrag = null;
    if (!deckMotion?.destination) settleSwipe(0);
    releaseEdge();
  });
  turn.addEventListener('click', event => {
    if (deckMotion || (skipTurnClick && event.detail !== 0)) return;
    const card = deck[activeCard];
    card.angle += 180;
    card.mount.style.setProperty('--card-turn', `${card.angle}deg`);
    describeCard();
  });

  function resetDeckMotion() {
    edgeBounce?.cancel();
    edgeBounce = null;
    const destination = deckMotion?.destination ? deckMotion.target : activeCard;
    cardDrag = null;
    clearSwipe();
    cancelAnimationFrame(peekFrame);
    deck.forEach(card => setSpread(card, 1));
    flight.classList.remove('is-deck-rebounding');
    flight.style.removeProperty('--deck-edge');
    if (destination !== activeCard) showCard(destination);
  }
  reduce.addEventListener('change', () => {
    if (reduce.matches) { resetDeckMotion(); finish(); }
  });
  frame.addEventListener('slideleave', event => {
    if (event.detail !== slide) return;
    releaseAction();
    resetDeckMotion();
    finish({ leaving:true });
  });
  // Still on the sealed pack seven seconds into a visit, as at kickoff (kickoff.js), the screen dims under "Tap to
  // open" and the hand (.is-hinting, athlete-pack.css) until the pack is opened or the viewer moves on. Counted afresh
  // each visit, and not while paused or out of sight.
  const HINT_AFTER = 7000;
  let hintTimer = 0, waiting = false;
  const watchHint = () => {
    const now = phase === 'sealed' && slide.classList.contains('active') && !frame.classList.contains('paused');
    if (now === waiting) return;
    waiting = now;
    clearTimeout(hintTimer);
    if (!waiting) { slide.classList.remove('is-hinting'); return; }
    hintTimer = setTimeout(function show() {
      if (document.hidden) hintTimer = setTimeout(show, 1000);
      else slide.classList.add('is-hinting');
    }, HINT_AFTER);
  };
  const hintWatch = new MutationObserver(watchHint);
  for (const target of [slide, frame]) hintWatch.observe(target, { attributes:true, attributeFilter:['class'] });
  watchHint();

  // Coming back to cards already pulled deals them in again (transitions.css). On the first visit the sealed pack
  // waits for the heading's first build (season.js) and comes in once it has settled (.is-first-visit). The mark
  // stays until the next visit, so the pack's entrance keeps its timing all the way through.
  let visited = false;
  frame.addEventListener('slideenter', event => {
    if (event.detail !== slide) return;
    actions.hidden = phase !== 'revealed';
    slide.classList.toggle('is-returning', phase === 'revealed');
    slide.classList.toggle('is-first-visit', !visited);
    visited = true;
  });

  function downloadCard(cardFile = deck[activeCard].file) {
    if (!cardFile) return;
    const url = URL.createObjectURL(cardFile);
    const link = document.createElement('a');
    link.href = url;
    link.download = cardFile.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    announcement.textContent = 'Card download started.';
  }
  // The buttons show their press from the moment of contact (.is-pressed, haptics.js). Leaving lets go of them.
  const releaseAction = () => actions.querySelectorAll('.is-pressed').forEach(button => button.classList.remove('is-pressed'));
  save.addEventListener('click', () => downloadCard());
  share.addEventListener('click', async () => {
    const { athlete, file:cardFile } = deck[activeCard];
    if (!cardFile) return;
    const attachment = { files:[cardFile] };
    if (!navigator.canShare?.(attachment)) { downloadCard(cardFile); return; }
    const payload = {
      title: `My ${athlete.name} trading card`,
      text: `Look who I pulled! Check out my ${athlete.name} trading card.`,
      ...attachment,
    };
    try { await navigator.share(navigator.canShare(payload) ? payload : attachment); }
    catch (error) { if (error.name !== 'AbortError') downloadCard(cardFile); }
  });
})();
