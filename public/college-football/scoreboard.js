(() => {
  const rig = document.querySelector('.scoreboard-rig');
  const face = rig.querySelector('.scoreboard-face');
  const slide = rig.closest('.scoreboard');
  const frame = slide.closest('.football');
  const confetti = rig.parentElement.querySelector('.scoreboard-confetti');
  const perf = window.storyPerf;
  const screen = document.createElement('canvas');
  const output = screen.getContext('2d');
  const corners = [[94, 307], [863, 591], [894, 1335], [91, 1245]];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  // Work that can wait: after the move between chapters, in a quiet moment between frames
  const later = work => setTimeout(() => window.requestIdleCallback ? requestIdleCallback(() => work(), { timeout:1500 }) : work(), 900);

  if (output) {
    screen.className = 'scoreboard-screen';
    screen.setAttribute('aria-hidden','true');
    const reflections = document.createElement('canvas');
    reflections.className = 'scoreboard-reflections';
    reflections.setAttribute('aria-hidden','true');
    const trim = document.createElement('canvas');
    const material = trim.getContext('2d'), light = reflections.getContext('2d');
    // The board's own glow on its frame, drawn once; football.css brings it up as the score lights
    const spill = document.createElement('canvas');
    spill.className = 'scoreboard-spill';
    spill.setAttribute('aria-hidden','true');
    face.after(screen, spill, reflections);
    face.classList.add('is-projected');

    const art = window.footballSeason.artwork;
    const emblem = new Image();
    let panels, lines, glyphs, mesh, grain, largeDots, smallDots, scale, layout, project, branding;
    let sweepSpan = [0,1];   // where the sweep finds the first glyph and the last, 0 to 1 across the board
    // The face's size, the rig's, and the part of the rig the screen canvas covers (in the canvas's pixels): the
    // board with the soft edge round it, not the whole photo, so the phone keeps and blends that much less.
    let flat = null, rigSize = null, crop = null;
    // Everything the board shows is drawn once for each size of the screen, already projected, and a frame only
    // copies pieces of it: the board unlit (dark), with every line lit (lit) and with no picture at all (blank),
    // and one sheet holding two pieces for every glyph. One is the lit board cut out round the glyph (cut), which
    // lights it; the other is the glyph burning hotter than lit, its bulbs and their wide glow (hot), which is
    // added over the board by however hot the glyph is. A frame redraws only the boxes round the glyphs that
    // changed, so a lighting line, or the sweep, costs a few small copies and no lettering, blur or projection.
    let dark = null, lit = null, blank = null, glyphSheet = null;
    let fresh = true;   // the screen doesn't show what the glyphs remember: draw all of it
    let raf = 0, clock = 0, previous = 0, active = false, lastLit = 0, end = 0;
    // Going on, the board loses its picture as it leaves (glitch): offClock counts from the moment it's left. It's
    // drawn from finished projections too, so the screen's travel stays smooth: the blank board, and the board as
    // it was left, split into its red and its green and blue (torn) so the two can slip apart.
    let leaving = false, offClock = 0, torn = null, spare = null, tearing = 0, glitchFrame = -1;

    // A glyph lights in a flicker, in milliseconds from its start: on and hot, a dip, then on for good
    // while the flash settles. Once the board is lit, a brighter sweep crosses it every few seconds,
    // lifting each glyph in turn from left to right.
    const LIT = 110, FLASH = 650;
    const shine = age => age <= 0 ? 0 : age < 60 || age >= LIT ? 1 : .4;
    const flash = age => age <= 0 ? 0 : age < 60 ? 1 : age < LIT ? .25 : .85*Math.max(0,1-(age-LIT)/(FLASH-LIT))**2;
    const SWEEP = { wait:300, every:2600, across:1100, rise:80, fall:420, peak:.55 };
    // Going on, the picture breaks up like a lost signal: a new frame every GLITCH.step ms, each tearing the board
    // into bands along its rows that slip sideways, part into red and cyan, flare and drop out, more of them each
    // frame, until it goes dark. The board itself stays as it is and leaves with the screen.
    const GLITCH = { step:45, frames:6 };
    const offEnd = GLITCH.step*GLITCH.frames;
    function sweep(t, glyph) {
      if (t < SWEEP.wait) return 0;
      const since = (t-SWEEP.wait)%SWEEP.every - glyph.order*SWEEP.across;
      if (since <= 0) return 0;
      return SWEEP.peak*(since < SWEEP.rise ? since/SWEEP.rise : Math.max(0,1-(since-SWEEP.rise)/SWEEP.fall)**2);
    }
    // With motion reduced, and on the slowest phones, the lit board holds still: no sweep. That's asked on every frame
    // the board draws, so of a list of its own: in Chrome, a list read in a frame between the setting's change and the
    // page's next style update never tells its listeners of the change (the confetti's, below, listens on reduced).
    const reducedNow = matchMedia('(prefers-reduced-motion: reduce)');
    const resting = () => reducedNow.matches || perf.low;

    function position(el) {
      let x = 0, y = 0;
      for (let node = el; node && node !== face; node = node.offsetParent) {
        x += node.offsetLeft;
        y += node.offsetTop;
      }
      return [x,y];
    }

    function word(el, text, start = 0) {
      const [x,y] = position(el);
      const style = getComputedStyle(el);
      return { text, x, y:y+el.offsetHeight/2, font:`${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`, start };
    }

    // A bulb grid: one tile per bulb, repeating from the board's top left corner. Also gives the
    // tile's size, so the lettering can light whole tiles.
    function diodePattern(pitch, lit) {
      const tile = document.createElement('canvas');
      tile.width = tile.height = Math.max(3,Math.round(pitch*scale));
      const ctx = tile.getContext('2d');
      const center = tile.width/2;
      ctx.fillStyle = lit ? '#9b4118' : '#101218';
      ctx.fillRect(0,0,tile.width,tile.height);
      const glow = ctx.createRadialGradient(center,center,0,center,center,center);
      glow.addColorStop(0,lit?'#fff9e4':'#4e4a51');
      glow.addColorStop(lit?.51:.3,lit?'#ffdab2':'#3c373b');
      glow.addColorStop(1,lit?'#e47936':'#111218');
      ctx.fillStyle = glow;
      ctx.fillRect(0,0,tile.width,tile.height);
      const pattern = output.createPattern(tile,'repeat');
      pattern.setTransform(new DOMMatrix().scale(1/scale));
      return { pattern, pitch:tile.width/scale };
    }

    const sample = document.createElement('canvas');
    const sampler = sample.getContext('2d',{ willReadFrequently:true });
    // The box a glyph's ink fills: left, top, right, bottom
    function measure(glyph) {
      sampler.setTransform(1,0,0,1,0,0);
      sampler.font = glyph.font;
      sampler.textBaseline = 'middle';
      const box = sampler.measureText(glyph.text);
      return [glyph.x-box.actualBoundingBoxLeft,glyph.y-box.actualBoundingBoxAscent,glyph.x+box.actualBoundingBoxRight,glyph.y+box.actualBoundingBoxDescent];
    }

    // The bulbs one of the score's digits lights: every tile of the grid it covers at least half of.
    // Lighting whole bulbs, not the digit's exact outline, keeps every bulb round. Coverage is read
    // off the digit drawn at four samples a side per bulb. The smaller lines keep their outlines.
    // The glyph's box grows to hold every bulb it lights.
    function bulbs(glyph, pitch) {
      const cells = new Path2D();
      if (!glyph.text.trim()) return cells;
      const S = 4, [left,top,right,bottom] = glyph.box;
      const c0 = Math.floor(left/pitch)-1, c1 = Math.ceil(right/pitch)+1;
      const r0 = Math.floor(top/pitch)-1, r1 = Math.ceil(bottom/pitch)+1;
      sample.width = (c1-c0)*S;
      sample.height = (r1-r0)*S;
      sampler.setTransform(S/pitch,0,0,S/pitch,-c0*S,-r0*S);
      sampler.font = glyph.font;
      sampler.textBaseline = 'middle';
      sampler.fillStyle = '#fff';
      sampler.fillText(glyph.text,glyph.x,glyph.y);
      const { data } = sampler.getImageData(0,0,sample.width,sample.height);
      const reach = glyph.reach = [...glyph.box];
      for (let row = 0; row < r1-r0; row++) for (let col = 0; col < c1-c0; col++) {
        let covered = 0;
        for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) covered += data[((row*S+v)*sample.width+col*S+u)*4+3];
        if (covered < 255*S*S/2) continue;
        const x = (c0+col)*pitch, y = (r0+row)*pitch;
        cells.rect(x,y,pitch,pitch);
        reach[0] = Math.min(reach[0],x); reach[1] = Math.min(reach[1],y);
        reach[2] = Math.max(reach[2],x+pitch); reach[3] = Math.max(reach[3],y+pitch);
      }
      sampler.setTransform(1,0,0,1,0,0);
      return cells;
    }

    // Cache how much light the glass and metal catch, using the same projected corners as the LEDs. The light is
    // soft, so below the top tier it's kept at fewer pixels; the slowest phones go without it (football.css) and
    // keep only the board's own glow, which needs the photo read at no more than half size.
    let lastLightFrame = -1, lightShown = false;
    // The light itself is soft (each shell's is a glow stretched over most of the rig), so it's worked out on a
    // canvas a quarter the size each way and stretched once over the steel: only the cut to the steel is full size
    const glow = document.createElement('canvas'), haze = glow.getContext('2d');
    function buildReflectors() {
      if (!material || !light) return;
      const { w:rw, h:rh } = rigSize;
      const ratio = Math.min(1, 480/rw, 900/rh)*perf.pick(1,.75,.5);
      const w = Math.round(rw*ratio), h = Math.round(rh*ratio);
      const lights = !perf.low;
      metalwork = { w, h, lights };
      lastLightFrame = -1;
      lightShown = false;
      reflections.style.visibility = 'hidden';
      reflections.width = trim.width = lights ? w : 0;
      reflections.height = trim.height = lights ? h : 0;
      glow.width = lights ? Math.ceil(w/4) : 0;
      glow.height = lights ? Math.ceil(h/4) : 0;
      if (lights) {
        material.setTransform(w/rw, 0, 0, h/rh, 0, 0);
        material.lineJoin = 'round';
        const rail = (x, y, w, h, chassis) => {
          const path = new Path2D();
          const [tl,tr,br,bl] = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>project(u/flat.w,v/flat.h));
          path.moveTo(...tl); path.lineTo(...tr); path.lineTo(...br); path.lineTo(...bl); path.closePath();
          material.fillStyle = chassis ? '#ffffff04' : '#ffffff1b';
          material.fill(path);
          material.strokeStyle = chassis ? '#ffffffc8' : '#ffffff82';
          material.lineWidth = chassis ? 2.6 : 1.3;
          material.shadowColor = 'white';
          material.shadowBlur = (chassis ? 5 : 3)*ratio;
          material.stroke(path);
          material.shadowBlur = 0;
          // The sky-facing lip takes the sharpest highlight; the lower rail stays softer.
          material.beginPath();
          material.moveTo(...tl); material.lineTo(...tr);
          material.strokeStyle = 'white';
          material.lineWidth = chassis ? 2.2 : 1.5;
          material.stroke();
        };
        rail(0,0,flat.w,flat.h,true);
        for (const {xy:[x,y],w,h} of panels) rail(x,y,w,h,false);
        const at = onRig(w,h), halo = haloOf(trim, 8*w/rw, at);
        soften(material, halo, at);   // soft at the screen's edge, as the board is
        release(halo);
      }
      buildMetal();
    }
    // Where the screen canvas sits on a picture of the whole rig that is w by h pixels
    const onRig = (w, h) => [crop.x/scale*w/rigSize.w, crop.y/scale*h/rigSize.h, screen.width/scale*w/rigSize.w, screen.height/scale*h/rigSize.h];

    // The photo's metal (the truss, the frame, the legs and the tower) catches the light too: how much each spot
    // catches is read off the photo itself, from how bright and how grey it is, so the dark sky and the blue
    // haze round the floodlight take none, and the bottom of the rig as much as its shadow (the rig's
    // gradient, football.css) lets through. Added to the material, it puts each shell's color on the steel. The
    // same metal, by how near it is to the screen, takes the board's own warm glow (spill).
    const photo = new Image();
    let metalwork = null, steelMap = null;   // the steel is read once for each size of the board
    const photoUrl = getComputedStyle(rig).backgroundImage.match(/url\(["']?([^"')]*scoreboard[^"')]*)["']?\)/)?.[1];
    if (photoUrl) {
      photo.src = photoUrl;
      photo.decode().then(buildMetal, () => {});
    }
    async function buildMetal() {
      const target = metalwork;
      if (!target || target.hasSteel || !photo.naturalWidth) return;
      const { w, h } = target;
      // The screen's outline: its corners clockwise on screen, and each edge as a start and a step
      const quad = [[0,0],[1,0],[1,1],[0,1]].map(([u,v]) => project(u,v)).map(([x,y]) => [x*w/rigSize.w, y*h/rigSize.h]);
      const size = [w, h, ...quad.flat().map(v => v.toFixed(1))].join();
      if (size !== steelMap?.size) {
        const map = steelMap = {size};
        map.ready = readSteel(quad, w, h, map);
      }
      const steel = await steelMap.ready;
      if (!steel || metalwork !== target || target.hasSteel) return;
      target.hasSteel = true;
      if (!target.lights) return;
      material.save();
      material.setTransform(1,0,0,1,0,0);
      material.globalCompositeOperation = 'lighter';
      material.drawImage(steel, 0, 0);
      material.restore();
      lastLightFrame = -1;
    }
    // The rig as it shows under the glow: its photo, the shadow football.css lays over the foot of it (a gradient
    // at 187deg), and the dark board with its soft edge.
    function paintRig(ctx, w, h) {
      ctx.fillStyle = '#070b13';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(photo, 0, 0, w, h);   // as the rig shows it: center/100% 100%
      const pixels = ctx.getImageData(0, 0, w, h);
      const angle = 187*Math.PI/180, dx = Math.sin(angle), dy = -Math.cos(angle), half = (Math.abs(w*dx)+Math.abs(h*dy))/2;
      const shade = ctx.createLinearGradient(w/2-dx*half, h/2-dy*half, w/2+dx*half, h/2+dy*half);
      for (const [stop, alpha] of [[.76,0],[.79,92],[.86,163],[1,196]]) shade.addColorStop(stop, `rgba(3,5,8,${alpha/255})`);
      ctx.fillStyle = shade;
      ctx.fillRect(0, 0, w, h);
      if (dark) ctx.drawImage(dark, ...onRig(w, h));
      return pixels;
    }
    async function readSteel(quad, w, h, map) {
      const steel = document.createElement('canvas');
      steel.width = w;
      steel.height = h;
      const read = steel.getContext('2d', { willReadFrequently:true });
      const pixels = paintRig(read, w, h), under = read.getImageData(0, 0, w, h).data, warm = read.createImageData(w, h);
      const edges = quad.map(([ax,ay],i) => {
        const [bx,by] = quad[(i+1)%4], dx = bx-ax, dy = by-ay;
        return { ax, ay, dx, dy, length:dx*dx+dy*dy };
      });
      const shadow = v => v < .76 ? 0 : v < .79 ? .45*(v-.76)/.03 : v < .86 ? .45+.35*(v-.79)/.07 : .8+.12*(v-.86)/.14;
      const near = .018*w, far = .06*w, soft = .008*w;
      const data = pixels.data, heat = warm.data;
      const glow = [255,178,104], reach = [w,h,0,0];   // the box the glow reaches: left, top, right, bottom
      let deadline = performance.now() + 3;
      for (let y = 0; y < h; y++) {
        // A cold visit or a rotation can land here during the first shell. Yield between strips,
        // then publish both finished maps together if this is still the current layout.
        if (y % 8 === 0 && performance.now() >= deadline) {
          await new Promise(done => setTimeout(done, 0));
          if (map !== steelMap) return null;
          deadline = performance.now() + 3;
        }
        const unshaded = 1-shadow(y/h), py = y+.5;
        let left = Infinity, right = -Infinity;
        for (const {ax,ay,dx,dy} of edges) {
          if (!dy) continue;
          const t = (py-ay)/dy;
          if (t < 0 || t > 1) continue;
          const cross = ax+t*dx;
          left = Math.min(left,cross);
          right = Math.max(right,cross);
        }
        for (let x = 0; x < w; x++) {
          const i = 4*(y*w+x), px = x+.5;
          const r = data[i], g = data[i+1], b = data[i+2];
          data[i+3] = 0;
          if (px >= left && px <= right) continue;
          const top = Math.max(r,g,b), grey = top ? 1-Math.min(1, Math.max(0, ((top-Math.min(r,g,b))/top-.2)/.3)) : 0;
          let metal = Math.min(1, Math.max(0, ((.2126*r+.7152*g+.0722*b)/255-.06)/.28))*grey*unshaded;
          if (!metal) continue;
          let d = Infinity;
          for (const {ax,ay,dx,dy,length} of edges) {
            const t = Math.max(0, Math.min(1, ((px-ax)*dx+(py-ay)*dy)/length));
            const ex = px-ax-t*dx, ey = py-ay-t*dy;
            d = Math.min(d, ex*ex+ey*ey);
          }
          d = Math.sqrt(d);
          metal *= Math.min(1, d/soft);   // coming in from the screen's edge over a few pixels, as soft as the photo
          data[i] = data[i+1] = data[i+2] = 255;
          data[i+3] = Math.round(255*.75*metal);
          const warmth = Math.round(255*metal*Math.min(1, .38*Math.exp(-d/near)+.05*Math.exp(-d/far)));   // a rim, not a wash
          if (warmth < 2) continue;   // too faint to show at the glow's strength
          // The glow is light added to the metal. Each pixel holds the color that light makes of what is under
          // it (the two screened together), so the canvas lies over the rig as a plain picture and the phone
          // has nothing to blend.
          for (let c = 0; c < 3; c++) heat[i+c] = 255-(255-glow[c])*(255-under[i+c])/255;
          heat[i+3] = warmth;
          if (x < reach[0]) reach[0] = x;
          if (x >= reach[2]) reach[2] = x+1;
          if (y < reach[1]) reach[1] = y;
          reach[3] = y+1;
        }
      }
      read.putImageData(pixels, 0, 0);
      // The glow's canvas covers only the part of the rig the glow reaches
      const [left,top] = reach, across = Math.max(1,reach[2]-left), down = Math.max(1,reach[3]-top);
      spill.width = across;
      spill.height = down;
      spill.getContext('2d').putImageData(warm, -left, -top, left, top, across, down);
      Object.assign(spill.style, { left:left/w*100+'%', top:top/h*100+'%', width:across/w*100+'%', height:down/h*100+'%' });
      return steel;
    }

    // The sky supplies its own shell sprites and clock. Blend overlapping bursts before
    // applying the cached material, so independently colored reflections can coexist.
    window.storyTheme.drawScoreboardReflections = (clock, bursts, whiteGlow) => {
      const frame = Math.floor(clock*30);
      if (!light || !material || !haze || frame === lastLightFrame) return;
      lastLightFrame = frame;
      const w = reflections.width, h = reflections.height;
      let lit = false;
      if (w && !perf.low) for (const burst of bursts) {
        const age = clock - burst.time;
        if (age < 0 || age >= burst.kind.life) continue;
        // The steel flares as the shell breaks and is dark again within a second, well before the next one
        const color = .95*Math.exp(-2.6*age)*(1-age/burst.kind.life)**2, white = .9*Math.exp(-age*9);
        if (color < .004 && white < .004) continue;   // too faint to show
        if (!lit) {
          haze.setTransform(glow.width/w,0,0,glow.height/h,0,0);   // drawn in the reflections' own pixels
          haze.clearRect(0,0,w,h);
          haze.globalCompositeOperation = 'lighter';
          lit = true;
        }
        const reach = burst.size*Math.min(w,h*.6);
        const radius = h*.52 + reach*(1.4 + .45*(1-Math.exp(-3*age)));
        // A narrow specular footprint follows the shell across the glass; its spill reaches the rails below.
        const spread = .54*w + .42*reach;
        const x = w*burst.x-spread, y = h*burst.y-radius;
        if (color >= .004) {
          haze.globalAlpha = color;
          haze.drawImage(burst.light,x,y,2*spread,2*radius);
        }
        if (white >= .004) {
          haze.globalAlpha = white;
          haze.drawImage(whiteGlow,x,y,2*spread,2*radius);
        }
      }
      if (lit) {
        light.globalCompositeOperation = 'copy';   // in place of what was there: no clearing first
        light.drawImage(glow,0,0,w,h);
        light.globalCompositeOperation = 'destination-in';
        light.drawImage(trim,0,0);
      } else if (lightShown) light.clearRect(0,0,w,h);   // between shells the steel is dark, and nothing is drawn
      // Dark, the canvas is put away, so the phone doesn't blend a screen of nothing over the rig every frame
      if (lit !== lightShown) reflections.style.visibility = lit ? '' : 'hidden';
      lightShown = lit;
    };

    // The board is built once its lettering's font and its emblem are in, or sooner if the chapter is up, and
    // again if the font or the emblem comes in after that. Whether the emblem was in is kept with the board's size:
    // the loading screen shows the same picture, so it's often in from memory at the first build, with its load
    // event still to come, and that event remakes only a board built without it.
    const typeset = () => ['700','800','900'].every(weight => document.fonts.check(`${weight} 16px Barlow`));
    // The face's size and the rig's as last laid out, kept by a ResizeObserver (sizer), where reading them costs
    // nothing. Read on the way into the chapter, they had the browser lay out the whole story there and then, in the
    // middle of the chapter change, only to find the board already built for them.
    let sizes = null;
    const measured = () => [face.clientWidth, face.clientHeight, rig.clientWidth, rig.clientHeight];
    function setup() {
      const [fv, fh, rw, rh] = sizes || measured();
      if (!fv || !fh || !rw || !rh) return;
      const lettered = typeset();
      if (!mesh && !(lettered && emblem.complete) && !slide.classList.contains('active')) return;
      // The board is the chapter, so it keeps more of its sharpness than other canvases do on slower phones
      const sharpness = Math.min(devicePixelRatio || 1, perf.pick(2,1.5,1.25));
      const dimensions = `${fv}:${fh}:${rw}:${rh}:${sharpness}:${perf.tier}:${lettered}:${emblem.complete && emblem.naturalWidth > 0}`;
      if (layout === dimensions) return;
      layout = dimensions;
      scale = sharpness;
      flat = { w:fv, h:fh };
      rigSize = { w:rw, h:rh };
      grain = diodePattern(2.05,false).pattern;
      largeDots = diodePattern(Math.max(2.4,rw*.009),true);
      smallDots = diodePattern(1.9,true);
      panels = [...face.children].map(el=>({ el, xy:position(el), w:el.offsetWidth, h:el.offsetHeight }));
      const mark = face.querySelector('.scoreboard-mark');
      const [logoX,logoY] = position(mark);
      const logo = { x:logoX, y:logoY, w:mark.offsetWidth, h:mark.offsetHeight };
      const brand = [...face.querySelectorAll('.scoreboard-team strong,.scoreboard-team span')].map(el=>word(el,el.textContent.trim().toUpperCase()));
      branding = { logo, brand };
      lines = [...face.querySelectorAll('.scoreboard-led')].map((line,index)=>{
        const style = getComputedStyle(line);
        const delay = parseFloat(style.getPropertyValue('--line-start'))*1000;
        const step = parseFloat(style.getPropertyValue('--glyph-step'))*1000;
        return [...line.querySelectorAll('.scoreboard-glyph')].map((el,i)=>{
          const glyph = word(el,el.textContent,delay+i*step);
          glyph.line = index;
          glyph.box = glyph.reach = measure(glyph);
          glyph.order = (glyph.box[0]+glyph.box[2])/2/fv;   // where the sweep finds it, 0 to 1
          if (index===0) glyph.bulbs = bulbs(glyph,largeDots.pitch);
          return glyph;
        });
      });
      glyphs = lines.flat();
      sweepSpan = [Math.min(...glyphs.map(glyph=>glyph.order)),Math.max(...glyphs.map(glyph=>glyph.order))];
      const starts = glyphs.map(glyph=>glyph.start);
      lastLit = Math.max(...starts)+LIT;
      end = Math.max(...starts)+FLASH;
      if (reduced.matches) clock = end;

      const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = corners.map(([x,y])=>[x*rw/941,y*rh/1672]);
      const right = [x1-x2,y1-y2], bottom = [x3-x2,y3-y2], diagonal = [x0-x1+x2-x3,y0-y1+y2-y3];
      const cross = (a,b)=>a[0]*b[1]-a[1]*b[0];
      const px = cross(diagonal,bottom)/cross(right,bottom);
      const py = cross(right,diagonal)/cross(right,bottom);
      project = (x,y) => {
        const w = 1+px*x+py*y;
        return [(x0+(x1-x0+px*x1)*x+(x3-x0+py*x3)*y)/w,(y0+(y1-y0+px*y1)*x+(y3-y0+py*y3)*y)/w];
      };
      // The screen canvas: the board's outline and the room its soft edge takes, in whole canvas pixels. It
      // starts on a multiple of the edge's blur, so the edge comes out the same wherever the board sits.
      const outline = [[0,0],[1,0],[1,1],[0,1]].map(([u,v])=>project(u,v));
      const room = EDGE.halo+4, step = 16;
      const from = index => Math.max(0,Math.floor((Math.min(...outline.map(point=>point[index]))-room)*scale/step)*step);
      const to = (index,size) => Math.min(Math.round(size*scale),Math.ceil((Math.max(...outline.map(point=>point[index]))+room)*scale));
      crop = { x:from(0), y:from(1) };
      screen.width = to(0,rw)-crop.x;
      screen.height = to(1,rh)-crop.y;
      Object.assign(screen.style, { left:crop.x/scale+'px', top:crop.y/scale+'px', width:screen.width/scale+'px', height:screen.height/scale+'px' });

      const cols = 5, rows = 7;
      mesh = [];
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const x=col/cols, y=row/rows, x2=(col+1)/cols, y2=(row+1)/rows;
        const tile = {x:x*fv, y:y*fh, w:fv/cols, h:fh/rows};
        const tl=project(x,y), tr=project(x2,y), bl=project(x,y2), br=project(x2,y2);
        tile.triangles = [mappedTriangle(tile,tl,tr,bl,false), mappedTriangle(tile,br,bl,tr,true)];
        mesh.push(tile);
      }
      mend();
      leaving = false;
      buildBoards();
      fresh = true;
      draw();
    }

    // One half of a mesh tile: a flat layer of the board mapped onto the board's quad, on a screen-sized canvas.
    // Each half is drawn a little oversize, so neighbours overlap and no antialias seam shows between them; an
    // added layer is drawn true to size instead, so the overlaps don't add up twice.
    function mappedTriangle(tile, origin, horizontal, vertical, reverse) {
      const {x,y,w,h} = tile;
      const sign = reverse?-1:1;
      const a=(horizontal[0]-origin[0])/w*sign, b=(horizontal[1]-origin[1])/w*sign;
      const c=(vertical[0]-origin[0])/h*sign, d=(vertical[1]-origin[1])/h*sign;
      const sourceX=x+(reverse?w:0), sourceY=y+(reverse?h:0);
      const mx=(origin[0]+horizontal[0]+vertical[0])/3, my=(origin[1]+horizontal[1]+vertical[1])/3;
      const clip = grow => {
        const path = new Path2D();
        for(const [u,v] of [origin,horizontal,vertical]) path.lineTo(mx+(u-mx)*grow,my+(v-my)*grow);
        path.closePath();
        return path;
      };
      return {a,b,c,d,tx:origin[0]-a*sourceX-c*sourceY,ty:origin[1]-b*sourceX-d*sourceY,
        baseClip:clip(1.018), lightClip:clip(1)};
    }

    function drawTile(tile, source, target, additive = false) {
      for (const part of tile.triangles) {
        target.save();
        target.clip(additive ? part.lightClip : part.baseClip);
        target.transform(part.a,part.b,part.c,part.d,part.tx,part.ty);
        target.drawImage(source,0,0,flat.w,flat.h);
        target.restore();
      }
    }

    // A flat layer projected whole onto a canvas of its own, the size of the screen canvas
    function projected(source) {
      const canvas = document.createElement('canvas');
      canvas.width = screen.width;
      canvas.height = screen.height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,-crop.x,-crop.y);
      for(const tile of mesh) {
        drawTile(tile,source,ctx);
      }
      return canvas;
    }

    // Where a box on the flat board lands on the screen canvas: its corners, in the canvas's pixels
    const landed = ([left,top,right,bottom]) => [[left,top],[right,top],[right,bottom],[left,bottom]].map(([x,y]) => {
      const [u,v] = project(x/flat.w,y/flat.h);
      return [u*scale-crop.x,v*scale-crop.y];
    });
    // The whole pixels of the screen canvas a quad touches
    function touched(quad, pad = 0) {
      const x = Math.max(0,Math.floor(Math.min(...quad.map(point=>point[0]))-pad));
      const y = Math.max(0,Math.floor(Math.min(...quad.map(point=>point[1]))-pad));
      const right = Math.min(screen.width,Math.ceil(Math.max(...quad.map(point=>point[0]))+pad));
      const bottom = Math.min(screen.height,Math.ceil(Math.max(...quad.map(point=>point[1]))+pad));
      return { x, y, w:Math.max(0,right-x), h:Math.max(0,bottom-y) };
    }

    // The screen's outer edge is as soft as the blurred photo round it, so the sharp board never cuts off hard
    // against the frame: over its last few pixels the board gives way to a blurred copy of itself (the halo),
    // which carries on a little past the edge. Sizes are CSS pixels on the screen. edge.mask is how much of the
    // sharp board shows; the halo is cut away further in (edge.cut), so the gaps between the panels still show
    // the photo. Made with each layout from the outline of the panels as projected, not the face, whose
    // margin round them is empty.
    const EDGE = { inset:5, sigma:2.5, halo:20 };
    let edge = null;
    function softEdge() {
      const left = Math.min(...panels.map(p=>p.xy[0])), top = Math.min(...panels.map(p=>p.xy[1]));
      const right = Math.max(...panels.map(p=>p.xy[0]+p.w)), bottom = Math.max(...panels.map(p=>p.xy[1]+p.h));
      const outline = landed([left,top,right,bottom]);
      // The outline moved in by `by` along each edge's inward normal (it runs clockwise on screen), filled as
      // a blur of its own shape: drawn off the canvas, so only its shadow lands
      const mask = by => {
        const canvas = document.createElement('canvas');
        canvas.width = screen.width;
        canvas.height = screen.height;
        const ctx = canvas.getContext('2d');
        const sides = outline.map(([x,y],i) => {
          const [nx,ny] = outline[(i+1)%4], dx = nx-x, dy = ny-y, length = Math.hypot(dx,dy);
          return { x:x-dy/length*by*scale, y:y+dx/length*by*scale, dx, dy };
        });
        const away = canvas.width+canvas.height;
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 2*EDGE.sigma*scale;
        ctx.shadowOffsetX = away;
        ctx.beginPath();
        sides.forEach((b,i) => {
          const a = sides[(i+3)%4], t = ((b.x-a.x)*b.dy-(b.y-a.y)*b.dx)/(a.dx*b.dy-a.dy*b.dx);
          ctx.lineTo(a.x+t*a.dx-away, a.y+t*a.dy);
        });
        ctx.fill();
        return canvas;
      };
      return { mask:mask(EDGE.inset), cut:mask(EDGE.halo), halo:null };
    }

    // A blur by scaling down and back up (a canvas filter isn't there in every Safari): halved until each pixel
    // holds `across` of the source's (about 8 CSS pixels' worth), exactly, then stretched back over the source.
    function blurred(source, across) {
      let small = source, factor = 1;
      const steps = [];
      while (factor < across) {
        const half = document.createElement('canvas');
        half.width = Math.ceil(small.width/2);
        half.height = Math.ceil(small.height/2);
        half.getContext('2d').drawImage(small,0,0,small.width/2,small.height/2);
        steps.push(small = half);
        factor *= 2;
      }
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.getContext('2d').drawImage(small,0,0,small.width*factor,small.height*factor);
      release(...steps);
      return canvas;
    }

    // A layer's halo: its blur, kept only round the outline. `at` is where the screen canvas lies on the layer.
    function haloOf(canvas, across, at = [0,0,canvas.width,canvas.height]) {
      const halo = blurred(canvas, across), ctx = halo.getContext('2d');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(edge.cut,...at);
      return halo;
    }

    // A sharp layer of the board, cut back to the mask with its halo laid under it. The layer holds nothing
    // beyond the screen canvas (`at`), so only that much of it is cut.
    function soften(ctx, halo = edge.halo, at = [0,0,ctx.canvas.width,ctx.canvas.height]) {
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(...at);
      ctx.clip();
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(edge.mask,...at);
      ctx.restore();
      ctx.globalCompositeOperation = 'destination-over';
      ctx.drawImage(halo,0,0,ctx.canvas.width,ctx.canvas.height);
      ctx.restore();
    }

    // A flat layer: the board as the face lays it out, before it's projected
    function layer() {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(flat.w*scale);
      canvas.height = Math.round(flat.h*scale);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,0,0);
      return [canvas,ctx];
    }
    // Canvases that were only needed to make others give their memory back at once, not when the browser gets
    // round to it: phones are short of it, and Safari counts every canvas against a fixed allowance
    const release = (...canvases) => { for (const canvas of canvases) if (canvas) canvas.width = canvas.height = 0; };

    // The unlit board: panels, emblem and team name.
    function paintBase(ink, branded = true) {
      const border = getComputedStyle(rig).getPropertyValue('--board-rail');
      for(const [index,{xy:[x,y],w,h}] of panels.entries()) {
        ink.fillStyle = index===0?'#101621':grain;
        ink.fillRect(x,y,w,h);
        const wash = ink.createLinearGradient(x,y,x+w,y+h);
        wash.addColorStop(0,'#7b82972d');
        wash.addColorStop(.45,'#28101422');
        wash.addColorStop(1,'#07080ab3');
        ink.fillStyle = wash;
        ink.fillRect(x,y,w,h);
        ink.strokeStyle = index===0?'#545364':border;
        ink.lineWidth=.75;
        ink.strokeRect(x+.5,y+.5,w-1,h-1);
      }
      if (!branded) return;

      const {logo,brand}=branding;
      if(emblem.naturalWidth) {
        const factor=Math.min(logo.w/emblem.naturalWidth,logo.h/emblem.naturalHeight);
        const w=emblem.naturalWidth*factor, h=emblem.naturalHeight*factor;
        ink.drawImage(emblem,logo.x+(logo.w-w)/2,logo.y+(logo.h-h)/2,w,h);
      }
      ink.textBaseline='middle';
      for(const [i,glyph] of brand.entries()) {
        ink.fillStyle=i===0?'#fff2e1':'#bfc8d4';
        ink.font=glyph.font;
        ink.fillText(glyph.text,glyph.x,glyph.y);
      }
    }

    // Lit lettering is a stencil of its glyphs' shapes with the bulb grid laid into it: the score's digits as
    // whole bulbs, the rest as lettering. The stencil is a flat layer, cut over the box asked for.
    function stencilled([letters,mask], shapes, index, x, y, w, h) {
      mask.clearRect(x,y,w,h);
      mask.textBaseline='middle';
      mask.fillStyle='#fff';
      for(const glyph of shapes) {
        if (glyph.bulbs) mask.fill(glyph.bulbs);
        else {
          mask.font=glyph.font;
          mask.fillText(glyph.text,glyph.x,glyph.y);
        }
      }
      mask.globalCompositeOperation='source-in';
      mask.fillStyle=(index===0?largeDots:smallDots).pattern;
      mask.fillRect(x,y,w,h);
      mask.globalCompositeOperation='source-over';
      return letters;
    }
    // Glows are sized in CSS pixels, so the board looks the same at any sharpness: the soft one round lit
    // lettering, and the wide one round a glyph burning hot. The score's are the bigger.
    const glowOf = (glyph, wide) => glyph.line===0 ? (wide ? 8 : 3) : (wide ? 3 : 1.5);

    // One line of lettering, lit, with its glow
    function paintLine(ink, stencil, index, row) {
      ink.shadowColor='#ed732847';
      ink.shadowBlur=glowOf(row[0],false)*scale;
      ink.drawImage(stencilled(stencil,row,index,0,0,flat.w,flat.h),0,0,flat.w,flat.h);
      ink.shadowBlur=0;
    }

    // The box a glyph fills when it burns hotter than lit, its wide glow included
    function hotBox(glyph) {
      const pad=glowOf(glyph,true)*2+4;
      return [Math.max(0,Math.floor(glyph.box[0]-pad)),Math.max(0,Math.floor(glyph.box[1]-pad)),
        Math.min(flat.w,Math.ceil(glyph.box[2]+pad)),Math.min(flat.h,Math.ceil(glyph.box[3]+pad))];
    }
    // One glyph burning hotter than lit: its bulbs again with a wide glow, on a clear layer, to be added over
    // the board
    function paintHot(target, stencil, glyph, [x0,y0,x1,y1]) {
      const letters=stencilled(stencil,[glyph],glyph.line,x0,y0,x1-x0,y1-y0);
      target.globalCompositeOperation='lighter';
      target.shadowColor='#ffa04f99';
      target.shadowBlur=glowOf(glyph,true)*scale;
      target.drawImage(letters,x0*scale,y0*scale,(x1-x0)*scale,(y1-y0)*scale,x0,y0,x1-x0,y1-y0);
      target.shadowBlur=0;
      target.globalCompositeOperation='source-over';
    }

    // Everything a frame copies from, for this size of the screen. The flat layers and the edge's parts are
    // only steps on the way, and are let go at the end.
    function buildBoards() {
      const old = [dark,lit,blank,glyphSheet];
      const [flatBoard,ink] = layer(), stencil = layer();
      paintBase(ink);
      edge = softEdge();
      // The unlit board as projected, with its edge softened; its blur is the halo for every board
      dark = projected(flatBoard);
      edge.halo = haloOf(dark, 8*scale);
      soften(dark.getContext('2d'));
      for (const [index,row] of lines.entries()) if (row.length) paintLine(ink,stencil,index,row);
      lit = projected(flatBoard);
      soften(lit.getContext('2d'));
      // The board with no picture at all: only its panels, without the emblem and name it shows when it's on
      ink.clearRect(0,0,flat.w,flat.h);
      paintBase(ink,false);
      blank = projected(flatBoard);
      soften(blank.getContext('2d'));
      ink.clearRect(0,0,flat.w,flat.h);

      // Each glyph's two pieces. The cut is the lit board inside the glyph's cell: its box and the room its glow
      // takes, as far as halfway to the glyphs beside it. The hot piece is projected like the boards, a tile at a time.
      const pieces = [];
      for (const row of lines) for (const [i,glyph] of row.entries()) {
        const room = glowOf(glyph,false)*1.5+1, [left,top,right,bottom] = glyph.reach;
        const beside = other => other && Math.abs(other.y-glyph.y) < 1 ? other.reach : null;
        const before = beside(row[i-1]), after = beside(row[i+1]);
        glyph.cell = landed([before ? Math.max(left-room,(before[2]+left)/2) : left-room, top-room,
          after ? Math.min(right+room,(right+after[0])/2) : right+room, bottom+room]);
        glyph.cut = touched(glyph.cell);
        glyph.hot = touched(landed(hotBox(glyph)),2);
        pieces.push(glyph.cut,glyph.hot);
        glyph.on = glyph.heat = 0;
      }
      // Packed onto one sheet in rows, tallest first
      glyphSheet = document.createElement('canvas');
      glyphSheet.width = Math.max(Math.round(512*scale),...pieces.map(piece=>piece.w));
      let x = 0, y = 0, tall = 0;
      for (const piece of pieces.slice().sort((a,b)=>b.h-a.h)) {
        if (x+piece.w > glyphSheet.width) { x = 0; y += tall; tall = 0; }
        piece.sx = x;
        piece.sy = y;
        x += piece.w;
        tall = Math.max(tall,piece.h);
      }
      glyphSheet.height = Math.max(1,y+tall);
      const paper = glyphSheet.getContext('2d');
      for (const glyph of glyphs) {
        const { cut, hot } = glyph;
        if (cut.w && cut.h) {
          paper.save();
          paper.beginPath();
          for (const [u,v] of glyph.cell) paper.lineTo(u-cut.x+cut.sx,v-cut.y+cut.sy);
          paper.closePath();
          paper.clip();
          paper.drawImage(lit,cut.x,cut.y,cut.w,cut.h,cut.sx,cut.sy,cut.w,cut.h);
          paper.restore();
        }
        if (!hot.w || !hot.h) continue;
        const [x0,y0,x1,y1] = hotBox(glyph);
        if (x1<=x0 || y1<=y0) continue;
        paintHot(ink,stencil,glyph,[x0,y0,x1,y1]);
        paper.save();
        paper.beginPath();
        paper.rect(hot.sx,hot.sy,hot.w,hot.h);
        paper.clip();
        paper.setTransform(scale,0,0,scale,hot.sx-hot.x-crop.x,hot.sy-hot.y-crop.y);
        paper.globalCompositeOperation = 'lighter';
        for (const tile of mesh) {
          if (tile.x>x1 || tile.x+tile.w<x0 || tile.y>y1 || tile.y+tile.h<y0) continue;
          drawTile(tile,flatBoard,paper,true);
        }
        paper.setTransform(1,0,0,1,0,0);
        paper.globalCompositeOperation = 'destination-in';   // soft at the screen's edge, as the board is
        paper.drawImage(edge.mask,hot.x,hot.y,hot.w,hot.h,hot.sx,hot.sy,hot.w,hot.h);
        paper.restore();
        ink.clearRect(x0-1,y0-1,x1-x0+2,y1-y0+2);
      }
      buildReflectors();
      release(...old,flatBoard,stencil[0],edge.mask,edge.cut,edge.halo);
      edge = null;
    }

    // The part of a piece inside a box of the screen, copied from the sheet pixel for pixel
    function stamp(piece, [left,top,right,bottom]) {
      const x = Math.max(left,piece.x), y = Math.max(top,piece.y);
      const w = Math.min(right,piece.x+piece.w)-x, h = Math.min(bottom,piece.y+piece.h)-y;
      if (w>0 && h>0) output.drawImage(glyphSheet,piece.sx+x-piece.x,piece.sy+y-piece.y,w,h,x,y,w,h);
    }
    const stretch = (box, piece) => {
      if (!piece.w || !piece.h) return;
      box[0] = Math.min(box[0],piece.x); box[1] = Math.min(box[1],piece.y);
      box[2] = Math.max(box[2],piece.x+piece.w); box[3] = Math.max(box[3],piece.y+piece.h);
    };

    // The board at the clock. Each glyph is unlit, dipping or lit (on), and as hot as its flash or the sweep
    // makes it (heat). Only the glyphs that changed since the last frame are redrawn, a box for each line of
    // them: the board under them, the cuts of the glyphs that are on, then the heat added. Between sweeps,
    // and before the first glyph lights, nothing is drawn at all.
    function paint() {
      const lighting = clock<end, still = resting();
      const boxes = fresh ? [[0,0,screen.width,screen.height]] : [];
      for (const glyph of glyphs) {
        const age = clock-glyph.start, on = shine(age);
        let heat = lighting ? flash(age) : still ? 0 : sweep(clock-end,glyph);
        if (heat<=.01) heat = 0;
        if (!fresh) {
          const turned = on!==glyph.on;
          const warmed = heat!==glyph.heat && (!heat || !glyph.heat || Math.abs(heat-glyph.heat)>=.004);
          if (!turned && !warmed) continue;
          const box = boxes[glyph.line] ||= [Infinity,Infinity,-Infinity,-Infinity];
          if (turned) stretch(box,glyph.cut);
          if (warmed) stretch(box,glyph.hot);
        }
        glyph.on = on;
        glyph.heat = heat;
      }
      const whole = clock>=lastLit;   // every glyph is on: the lit board is the picture under the heat
      output.setTransform(1,0,0,1,0,0);
      for (const box of boxes) {
        if (!box) continue;
        const [x,y] = box, w = box[2]-x, h = box[3]-y;
        if (!(w>0 && h>0)) continue;
        output.clearRect(x,y,w,h);
        output.drawImage(whole?lit:dark,x,y,w,h,x,y,w,h);
        if (!whole) for (const glyph of glyphs) {
          if (!glyph.on) continue;
          output.globalAlpha = glyph.on;
          stamp(glyph.cut,box);
        }
        output.globalCompositeOperation = 'lighter';
        for (const glyph of glyphs) {
          if (!glyph.heat) continue;
          output.globalAlpha = Math.min(1,glyph.heat);
          stamp(glyph.hot,box);
        }
        output.globalCompositeOperation = 'source-over';
        output.globalAlpha = 1;
      }
      fresh = false;
    }

    // Going out: the blank board, and over it the board as it was left, torn into bands along its rows. Each band
    // is its red, with its green and blue added, so where they line up it is the board as it was; slipped apart,
    // they fringe red and cyan, and black comes in at the side.
    function powerDown() {
      const index=Math.floor(offClock/GLITCH.step);
      if (index===glitchFrame) return;   // each frame of the glitch holds for its step
      glitchFrame=index;
      fresh=true;
      // In the rig's CSS pixels, as the board's corners are: the screen canvas is a part of the rig
      const x=crop.x/scale, y=crop.y/scale, w=screen.width/scale, h=screen.height/scale;
      output.setTransform(scale,0,0,scale,-crop.x,-crop.y);
      output.clearRect(x,y,w,h);
      output.drawImage(blank,x,y,w,h);
      if (index>=GLITCH.frames || !torn) return;
      const t=index/(GLITCH.frames-1), last=index===GLITCH.frames-1;
      const [lx,ly]=project(0,.5), [rx,ry]=project(1,.5), reach=Math.hypot(rx-lx,ry-ly);   // the board's width
      output.save();
      for (let top=0; top<1;) {
        const bottom=Math.min(1,top+(last ? .015+.035*Math.random() : .03+.11*Math.random()));
        if (Math.random() >= (last ? .8 : .08+.55*t*t)) {   // this band still has a picture
          const [ax,ay]=project(0,(top+bottom)/2), [bx,by]=project(1,(top+bottom)/2), length=Math.hypot(bx-ax,by-ay);
          const ux=(bx-ax)/length, uy=(by-ay)/length;   // along the board's rows, on the screen
          const slip=(Math.random()<.45 ? 0 : (Math.random()*2-1)*(.025+.14*t))*reach;
          const part=(1.5+5*Math.random()*(.5+t))*reach/350;
          const band=new Path2D();
          for (const [u,v] of [[0,top],[1,top],[1,bottom],[0,bottom]]) band.lineTo(...project(u,v));
          output.save();
          output.clip(band);
          output.globalAlpha=last ? 1 : .55+.45*Math.random();
          output.globalCompositeOperation='source-over';
          output.drawImage(torn.red,x+(slip+part)*ux,y+(slip+part)*uy,w,h);
          output.globalCompositeOperation='lighter';
          output.drawImage(torn.rest,x+(slip-part)*ux,y+(slip-part)*uy,w,h);
          if (Math.random()<.18+.3*t) {   // and it flares
            output.globalAlpha=.6;
            output.drawImage(torn.red,x+slip*ux,y+slip*uy,w,h);
            output.drawImage(torn.rest,x+slip*ux,y+slip*uy,w,h);
          }
          output.restore();
        }
        top=bottom;
      }
      output.restore();
    }
    // One part of the board as it was left: its red, or its green and blue
    function tornPart(from, color) {
      const canvas=document.createElement('canvas');
      canvas.width=from.width;
      canvas.height=from.height;
      const ctx=canvas.getContext('2d');
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(from,0,0);
      ctx.globalCompositeOperation='multiply';
      ctx.fillStyle=color;
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.globalCompositeOperation='destination-in';   // only where the board was: the frame round it shows through
      ctx.drawImage(from,0,0);
      return canvas;
    }
    const tear = from => ({ from, red:tornPart(from,'#f00'), rest:tornPart(from,'#0ff') });
    function mend() {
      clearTimeout(tearing);
      release(spare,torn?.red,torn?.rest,torn?.from!==lit && torn?.from);
      torn=spare=null;
    }
    // Ready for leaving while the lit board is looked at, so going on costs the screen's travel nothing: a part
    // at a time, so neither holds up a frame of the fireworks for long.
    function tearAhead() {
      const from=lit;
      const wanted=() => active && lit===from && !torn;
      tearing=setTimeout(() => {
        if (!wanted()) return;
        spare=tornPart(from,'#f00');
        tearing=setTimeout(() => {
          if (!wanted()) return;
          torn={ from, red:spare, rest:tornPart(from,'#0ff') };
          spare=null;
        },120);
      },300);
    }

    let settled = false;
    function draw() {
      if (!mesh) return;
      if (leaving) { powerDown(); return; }
      paint();
      if (clock>=end && !settled && active && !resting()) {   // lit and settled, on a phone that will glitch
        settled=true;
        tearAhead();
      }
    }

    // Between sweeps the lit board holds still for over a second: the clock waits that out on a timer (nap), so the
    // phone draws no frames for it. How long until the next sweep reaches its first glyph, or 0 while one crosses.
    let nap = 0, napFrom = 0;
    function lull() {
      if (clock<end || glyphs.some(glyph=>glyph.heat)) return 0;
      const t = clock-end-SWEEP.wait, first = sweepSpan[0]*SWEEP.across;
      if (t<first) return first-t;
      const phase = t%SWEEP.every;
      return phase<first ? first-phase : phase>=sweepSpan[1]*SWEEP.across+SWEEP.rise+SWEEP.fall ? SWEEP.every-phase+first : 0;
    }
    function napOver() {
      clearTimeout(nap);
      nap=0;
      clock+=performance.now()-napFrom;
    }
    const wake = () => { napOver(); raf=requestAnimationFrame(tick); };
    // The board draws a frame at most every STEP ms, and asks for the frame only when it is nearly due (perf.js,
    // frameAt): a frame asked for and skipped still has the page restyle everything that moves on it (the confetti)
    // and hand the compositor a new picture. The frame is the screen's first refresh at or after the due time, so
    // the board draws on the same refreshes as before: every third at 60 Hz, every fifth at 120. A phone too busy
    // to run timers on time is shown every frame instead, and draws those that are due. Whether a frame is the one
    // asked for is perf.js's to say, counted in refreshes from the board's last frame: one stamped a little early, as
    // Firefox and Safari stamp them, is still that one, where the board's own clock would pass over it and draw a
    // refresh late. Until the screen's pace is known it goes by the due time, as the board's clock did.
    const STEP = 41;
    let pace = null;   // calls off the frame asked for
    function frameAt(due, callback, from) {
      pace=perf.frameAt(due, (time, on) => { pace=null; callback(time, on); }, from);
    }
    // Stops the board's clock where it is, in a frame or a nap
    function halt() {
      cancelAnimationFrame(raf);
      raf=0;
      pace?.();
      pace=null;
      if (nap) napOver();
      previous=0;
    }

    function tick(time, due = true) {
      raf=0;
      if(previous && !due) { frameAt(previous+STEP,tick,previous); return; }
      clock+=previous?Math.min(100,time-previous):0;
      previous=time;
      draw();
      if(clock<end) frameAt(time+STEP,tick,time);
      else if(!resting()) {
        const gap=lull();
        if(gap>80) {
          napFrom=performance.now();
          nap=setTimeout(wake,gap-30);
          previous=0;
        } else frameAt(time+STEP,tick,time);
      }
    }

    // The power-down plays out whatever the story's pause, while the screen travels away: a frame for each of the
    // glitch's steps
    function fade(time) {
      raf=0;
      offClock+=previous?Math.min(100,time-previous):0;
      previous=time;
      draw();
      if(offClock<offEnd) frameAt(time+GLITCH.step-offClock%GLITCH.step,fade);
      else mend();   // dark now, and the parts aren't needed again
    }

    function sync() {
      if(!slide.classList.contains('active')) {
        if(active && mesh && !frame.classList.contains('story-back') && !reduced.matches) {   // going on: the picture breaks up
          leaving=true;
          offClock=0;
          previous=0;
          glitchFrame=-1;
          clearTimeout(tearing);
          halt();
          if (perf.low) {   // on the slowest phones it only goes dark
            mend();
            offClock=offEnd;
            draw();
          } else {
            let from=clock>=end ? lit : null;   // as it was left: lit and settled, or else as last drawn
            if (torn?.from!==lit || !from) mend();
            if (!from) {
              from=document.createElement('canvas');
              from.width=screen.width;
              from.height=screen.height;
              from.getContext('2d').drawImage(screen,0,0);
            }
            torn||=tear(from);
            raf=requestAnimationFrame(fade);
          }
        } else if(!leaving) {   // going back, the board stays lit as the camera pulls away
          halt();
          mend();
        }
        if (active) later(setup);   // a change of drawing level while the board was up waits until it has gone
        active=false;
        return;
      }
      if(!active) {
        active=true;
        leaving=false;
        mend();
        halt();   // a power-down cut short by coming straight back
        setup();
        clock=reduced.matches?end:0;
        settled=false;
        fresh=true;
        draw();
      }
      if(frame.classList.contains('paused')||document.hidden) halt();
      else if(!raf && !nap && !pace && (clock<end || !resting())) raf=requestAnimationFrame(tick);
    }
    const sizer = new ResizeObserver(() => { sizes = measured(); setup(); });
    sizer.observe(rig);
    sizer.observe(face);
    const updates=new MutationObserver(sync);
    for(const element of [slide,frame]) updates.observe(element,{attributeFilter:['class']});
    document.addEventListener('visibilitychange',sync);
    document.fonts.ready.then(setup);
    document.fonts.addEventListener('loadingdone',setup);
    // A lower drawing level takes a smaller, softer board. It's remade off screen, never under the viewer's eyes.
    perf.onChange(() => { if (!active) later(setup); });
    emblem.addEventListener('load',setup);
    emblem.addEventListener('error',setup);
    if(art.openingEmblem||art.emblem) emblem.src=new URL(art.openingEmblem||art.emblem,document.currentScript.src).href;
    sync();
  }

  // Confetti: 44 pieces of paper, each falling along five waypoints with a fade at each end while it tumbles in 3D.
  // A piece is one element with two motions, the fall (translate, rotate, scale and opacity) and the tumble (its
  // transform), and the browser's compositor plays both by itself, so the paper needs no drawing between frames.
  // It was drawn on a full-screen canvas before, which had to be cleared, drawn and handed over every frame. The page
  // still restyles a moving element on each frame something else draws (the fireworks), so a piece is one element,
  // not two. Browsers without the separate transform properties fall back to two: an outer one falls, an inner tumbles.
  const nested = !window.CSS?.supports?.('translate','1px');
  const FALL = [[0,0,0,0],[.27,.55,26,.31],[.54,.20,55,.62],[.78,.98,83,.83],[1,.77,111,1]];   // progress, drift, cqh, spin
  const STOPS = [0,.08,.27,.54,.78,.88,1];   // the waypoints, and where the fade in ends and the fade out starts
  const TUMBLE = [
    { transform:'perspective(40px) rotateX(-49deg) rotateY(-38deg)' },
    { transform:'perspective(40px) rotateX(54deg) rotateY(148deg)' },
  ];
  // linear-gradient(135deg,#fffc,color 32% 82%,#0005) inside the clipped corner shape, the colour
  // lifted a little toward white so the pieces read bright against the night. CSS blends colours
  // with their transparency multiplied in, so the two fades are built from short steps.
  // Drawn once at 1x, which is what gives the pieces their soft edges; x and y are the shape's centre.
  function confettiSprite(color, size) {
    const w = size, h = size*.68, pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w) + pad*2;
    canvas.height = Math.ceil(h) + pad*2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    const [r,g,b] = ctx.fillStyle.match(/[\da-f]{2}/gi).map(part => { const value = parseInt(part,16); return Math.round(value + (255-value)*.14); });
    const reach = (w+h)/4;
    const paint = ctx.createLinearGradient(pad+w/2-reach,pad+h/2-reach,pad+w/2+reach,pad+h/2+reach);
    const fade = (from, to, end, endAlpha) => {
      for (let i = 0; i <= 8; i += 1) {
        const k = i/8, solid = from === 0 ? k : 1-k, alpha = endAlpha + (1-endAlpha)*solid;
        const channel = (edge, colour) => Math.round((edge*endAlpha*(1-solid) + colour*solid)/alpha);
        paint.addColorStop(from + (to-from)*k,`rgba(${channel(end,r)},${channel(end,g)},${channel(end,b)},${alpha})`);
      }
    };
    fade(0,.32,255,.8);
    fade(.82,1,0,1/3);
    ctx.fillStyle = paint;
    ctx.beginPath();
    for (const [x,y] of [[0,.11],[.95,0],[1,.95],[.09,1]]) ctx.lineTo(pad+x*w,pad+y*h);
    ctx.closePath();
    ctx.fill();
    return { url:canvas.toDataURL(), width:canvas.width, height:canvas.height, x:pad+w/2, y:pad+h/2, size };
  }

  if (confetti && Element.prototype.animate) {
    const random = (min, max) => min + (max - min) * Math.random();
    const palette = ['--team-red', '--team-accent', '--team-paper', '#d7dce7'];
    const pieces = Array.from({ length: 44 }, (_, i) => {
      const side = i % 2 ? -1 : 1;
      return {
        left: +random(0, 100).toFixed(1) / 100,
        color: palette[i % palette.length],
        size: +random(6, 13.5).toFixed(1),
        delay: .42 + +(i * .064 + random(0, .17)).toFixed(2),   // falling as the board arrives
        fall: +random(4.4, 6.4).toFixed(2),
        tumble: +random(.63, 1.57).toFixed(2),
        drift: +(side * random(9, 26)).toFixed(1),
        spin: +(side * random(155, 370)).toFixed(0),
      };
    });
    // The paper falls, again and again, until the last piece has fallen once, and then holds still where it is
    const end = Math.max(...pieces.map(piece => piece.delay + piece.fall));
    let flights = null, shown = false, playing = false;

    // Where a piece is at each waypoint: its shape's centre moved into place, spun, and scaled from the sprite's size
    // to its own. The sizes are measured once for all the paper (paperBox): read after each motion made, they had the
    // page's style worked out again for every piece. They're kept from the last layout (laid, the ResizeObserver
    // below): read when the paper is made on arrival, in the middle of the chapter change, they had the browser lay
    // the whole page out early.
    let laid = null;
    const paperBox = () => laid || { width:confetti.clientWidth, cqw:frame.clientWidth/100, cqh:frame.clientHeight/100 };
    function fallFrames(piece, sprite, { width, cqw, cqh }) {
      return STOPS.map(progress => {
        let stop = 1;
        while (progress > FALL[stop][0]) stop += 1;
        const from = FALL[stop-1], to = FALL[stop], mix = (progress-from[0])/(to[0]-from[0]);
        const at = index => from[index] + (to[index]-from[index])*mix;
        const cx = piece.left*width + piece.size/2 + piece.drift*cqw*at(1), cy = -2*cqh + piece.size*.34 + cqh*at(2);
        const x = (cx-sprite.x).toFixed(2), y = (cy-sprite.y).toFixed(2), spin = (piece.spin*at(3)).toFixed(1), scale = (piece.size/sprite.size).toFixed(3);
        return {
          offset:progress,
          opacity:progress < .08 ? progress/.08 : progress <= .88 ? 1 : (1-progress)/.12,
          ...nested ? { transform:`translate(${x}px,${y}px) rotate(${spin}deg) scale(${scale})` } : { translate:`${x}px ${y}px`, rotate:`${spin}deg`, scale },
        };
      });
    }
    // Slower phones drop some of the paper, evenly from first piece to last, so it still falls for as long
    function thin() {
      const share = perf.count(pieces.length)/pieces.length;
      flights.forEach((flight, i) => { flight.element.hidden = Math.floor((i+1)*share) === Math.floor(i*share); });
      settle();
    }
    // Every piece kept plays while the show does, at the show's time: the furthest any piece has got, as they all start
    // together and a piece the last level put away stopped where it was. A piece put away is stopped: the compositor
    // can't play a motion with nothing to show, and the page would tick it every frame. A motion at its end is left
    // there, as playing it again would start it over.
    function settle() {
      const time = Math.max(...flights.map(({ animations }) => animations[0].currentTime));
      for (const { element, animations } of flights) for (const animation of animations) {
        if (!playing || element.hidden) {
          if (animation.playState === 'running') animation.pause();
        } else if (animation.playState === 'paused') {
          const last = animation.effect.getComputedTiming().endTime;
          animation.currentTime = Math.min(time, last);
          if (time < last) animation.play();
        }
      }
    }
    function build() {
      if (flights) return;
      // The team colours are set on the frame by season.js, in its own style, and read there they need nothing worked
      // out: asked of the page's style, they had the browser work out the whole chapter change early when the paper is
      // made on arrival (reaching this chapter in its first seconds). Any not there is read from the page's style,
      // before any paper is made: each motion made has the page's style worked out again for the next read.
      let styles = null;
      const colorOf = color => !color.startsWith('--') ? color : frame.style.getPropertyValue(color).trim() ||
        (styles ||= getComputedStyle(frame)).getPropertyValue(color).trim() || '#d7dce7';
      const colors = new Map(palette.map(color => [color, colorOf(color)]));
      const sprites = new Map(), box = paperBox();
      flights = pieces.map(piece => {
        const color = colors.get(piece.color);
        const size = piece.size < 10 ? 8 : 12;   // two sprite sizes keep the perspective close for small paper
        const key = color + '/' + size;
        if (!sprites.has(key)) sprites.set(key, confettiSprite(color, size));
        const sprite = sprites.get(key);
        const element = document.createElement('i'), paper = nested ? element.appendChild(document.createElement('i')) : element;
        element.style.cssText = `width:${sprite.width}px;height:${sprite.height}px;transform-origin:${sprite.x}px ${sprite.y}px`;
        paper.style.backgroundImage = `url(${sprite.url})`;
        // Each piece's motions run from its own start to the same end, where they hold
        const timing = { delay:piece.delay*1000, fill:'both' };
        const fall = element.animate(fallFrames(piece, sprite, box), { ...timing, duration:piece.fall*1000, iterations:(end-piece.delay)/piece.fall });
        const tumble = paper.animate(TUMBLE, { ...timing, duration:piece.tumble*1000, iterations:(end-piece.delay)/piece.tumble,
          direction:'alternate', easing:'ease-in-out' });
        fall.pause();
        tumble.pause();
        return { piece, sprite, element, animations:[fall, tumble] };
      });
      thin();
      confetti.append(...flights.map(flight => flight.element));
    }
    // The show plays while the chapter is up and the story is playing
    function run() {
      const going = shown && slide.classList.contains('active') && !document.hidden && !reduced.matches && !frame.classList.contains('paused');
      if (!flights || going === playing) return;
      playing = going;
      settle();
    }
    window.storyTheme.watchSceneVisibility(slide, visible => {
      if (visible && !shown && !reduced.matches) {   // arriving: the paper falls from the top again
        build();
        // Back to the start, stopped (a motion that had finished would otherwise set off again by itself)
        for (const { animations } of flights) for (const animation of animations) {
          animation.pause();
          animation.currentTime = 0;
        }
      }
      shown = visible;
      run();
    });
    document.addEventListener('visibilitychange', run);
    reduced.addEventListener('change', () => {
      if (shown && !reduced.matches) build();   // motion allowed again while the chapter is up: the paper falls from now
      run();
    });
    // The pieces are made while the chapter before this one is up, in a quiet moment, so arriving here doesn't wait for them
    frame.addEventListener('slideenter', function before({ detail }) {
      if (detail !== slide.previousElementSibling && detail !== slide) return;
      frame.removeEventListener('slideenter', before);
      if (detail !== slide && !reduced.matches) setTimeout(() => window.requestIdleCallback ? requestIdleCallback(build, { timeout:3000 }) : build(), 700);
    });
    const resized = new ResizeObserver(() => {
      laid = null;
      laid = paperBox();
      if (!flights) return;
      for (const { piece, sprite, animations } of flights) animations[0].effect.setKeyframes(fallFrames(piece, sprite, laid));
    });
    resized.observe(confetti);
    resized.observe(frame);
    perf.onChange(() => { if (flights) thin(); });
  }
})();
