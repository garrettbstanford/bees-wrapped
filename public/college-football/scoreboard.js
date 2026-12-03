(() => {
  const rig = document.querySelector('.scoreboard-rig');
  const face = rig.querySelector('.scoreboard-face');
  const slide = rig.closest('.scoreboard');
  const frame = slide.closest('.football');
  const confetti = rig.parentElement.querySelector('.scoreboard-confetti');
  const screen = document.createElement('canvas');
  const plate = document.createElement('canvas');
  const letters = document.createElement('canvas');
  const output = screen.getContext('2d');
  const ink = plate.getContext('2d');
  const mask = letters.getContext('2d');
  const corners = [[94, 307], [863, 591], [894, 1335], [91, 1245]];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  if (output && ink && mask) {
    screen.className = 'scoreboard-screen';
    screen.setAttribute('aria-hidden','true');
    face.after(screen);
    face.classList.add('is-projected');

    const art = window.footballSeason.artwork;
    const emblem = new Image();
    let panels, lines, mesh, grain, largeDots, smallDots, scale;
    // Drawn once and reused each frame: the unlit board, and each line of lettering once fully lit.
    let base = null, litLines = [];
    let raf = 0, clock = 0, previous = 0, active = false, end = 0;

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
      const pattern = (lit?mask:ink).createPattern(tile,'repeat');
      pattern.setTransform(new DOMMatrix().scale(1/scale));
      return pattern;
    }

    function setup() {
      const fv = face.clientWidth, fh = face.clientHeight;
      const rw = rig.clientWidth, rh = rig.clientHeight;
      if (!fv || !fh || !rw || !rh) return;
      scale = Math.min(devicePixelRatio || 1,2);
      screen.width = Math.round(rw*scale);
      screen.height = Math.round(rh*scale);
      plate.width = letters.width = Math.round(fv*scale);
      plate.height = letters.height = Math.round(fh*scale);
      for (const ctx of [output,ink,mask]) ctx.setTransform(scale,0,0,scale,0,0);
      grain = diodePattern(2.05,false);
      largeDots = diodePattern(Math.max(2.4,rw*.009),true);
      smallDots = diodePattern(1.9,true);
      panels = [...face.children].map(el=>({ el, xy:position(el), w:el.offsetWidth, h:el.offsetHeight }));
      const mark = face.querySelector('.scoreboard-mark');
      const [logoX,logoY] = position(mark);
      const logo = { x:logoX, y:logoY, w:mark.offsetWidth, h:mark.offsetHeight };
      const brand = [...face.querySelectorAll('.scoreboard-team strong,.scoreboard-team span')].map(el=>word(el,el.textContent.trim().toUpperCase()));
      lines = [...face.querySelectorAll('.scoreboard-led')].map(line=>{
        const style = getComputedStyle(line);
        const delay = parseFloat(style.getPropertyValue('--line-start'))*1000;
        const step = parseFloat(style.getPropertyValue('--glyph-step'))*1000;
        return [...line.querySelectorAll('.scoreboard-glyph')].map((el,index)=>word(el,el.textContent,delay+index*step));
      });
      end = Math.max(...lines.flat().map(glyph=>glyph.start))+350;

      const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = corners.map(([x,y])=>[x*rw/941,y*rh/1672]);
      const right = [x1-x2,y1-y2], bottom = [x3-x2,y3-y2], diagonal = [x0-x1+x2-x3,y0-y1+y2-y3];
      const cross = (a,b)=>a[0]*b[1]-a[1]*b[0];
      const px = cross(diagonal,bottom)/cross(right,bottom);
      const py = cross(right,diagonal)/cross(right,bottom);
      function project(x,y) {
        const w = 1+px*x+py*y;
        return [(x0+(x1-x0+px*x1)*x+(x3-x0+py*x3)*y)/w,(y0+(y1-y0+px*y1)*x+(y3-y0+py*y3)*y)/w];
      }
      const cols = 5, rows = 7;
      mesh = [];
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const x=col/cols, y=row/rows, x2=(col+1)/cols, y2=(row+1)/rows;
        mesh.push({x:x*fv,y:y*fh,w:fv/cols,h:fh/rows,tl:project(x,y),tr:project(x2,y),bl:project(x,y2),br:project(x2,y2)});
      }
      draw.static = {logo,brand};
      base = null;
      litLines = [];
      draw();
    }

    function triangle(tile, origin, horizontal, vertical, reverse) {
      const {x,y,w,h} = tile;
      const sign = reverse?-1:1;
      const a=(horizontal[0]-origin[0])/w*sign, b=(horizontal[1]-origin[1])/w*sign;
      const c=(vertical[0]-origin[0])/h*sign, d=(vertical[1]-origin[1])/h*sign;
      const sourceX=x+(reverse?w:0), sourceY=y+(reverse?h:0);
      const mx=(origin[0]+horizontal[0]+vertical[0])/3, my=(origin[1]+horizontal[1]+vertical[1])/3;
      output.save();
      output.beginPath();
      // The small overlap avoids fine antialias seams where the triangles meet.
      for(const [u,v] of [origin,horizontal,vertical]) output.lineTo(mx+(u-mx)*1.018,my+(v-my)*1.018);
      output.closePath();
      output.clip();
      output.transform(a,b,c,d,origin[0]-a*sourceX-c*sourceY,origin[1]-b*sourceX-d*sourceY);
      output.drawImage(plate,0,0,plate.width/scale,plate.height/scale);
      output.restore();
    }

    function layer() {
      const canvas = document.createElement('canvas');
      canvas.width = plate.width;
      canvas.height = plate.height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,0,0);
      return [canvas,ctx];
    }

    // The unlit board: panels, emblem and team name.
    function paintBase(ink) {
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

      const {logo,brand}=draw.static;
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

    // One line of lit lettering with its glow, as far as the clock has lit it.
    function paintLine(ink,index,glyphs) {
      mask.clearRect(0,0,letters.width/scale,letters.height/scale);
      mask.textBaseline='middle';
      mask.fillStyle='#fff';
      for(const glyph of glyphs) {
        const progress=Math.max(0,Math.min(1,(clock-glyph.start)/280));
        if (!progress) continue;
        mask.globalAlpha=progress<.45?progress*(2-progress):progress;
        mask.font=glyph.font;
        mask.fillText(glyph.text,glyph.x,glyph.y);
      }
      mask.globalAlpha=1;
      mask.globalCompositeOperation='source-in';
      mask.fillStyle=index===0?largeDots:smallDots;
      mask.fillRect(0,0,letters.width/scale,letters.height/scale);
      mask.globalCompositeOperation='source-over';
      ink.shadowColor='#ed732847';
      ink.shadowBlur=index===0?6:3;
      ink.drawImage(letters,0,0,letters.width/scale,letters.height/scale);
      ink.shadowBlur=0;
    }

    function draw() {
      if (!mesh) return;
      const pw=plate.width/scale, ph=plate.height/scale;
      ink.clearRect(0,0,pw,ph);
      output.clearRect(0,0,screen.width/scale,screen.height/scale);
      if (!base) {
        const [canvas,ctx] = layer();
        paintBase(ctx);
        base = canvas;
      }
      ink.drawImage(base,0,0,pw,ph);

      for(const [index,glyphs] of lines.entries()) {
        if (glyphs.every(glyph=>clock<=glyph.start)) continue;           // nothing lit yet
        if (glyphs.every(glyph=>clock>=glyph.start+280)) {               // fully lit: reuse it
          if (!litLines[index]) {
            const [canvas,ctx] = layer();
            paintLine(ctx,index,glyphs);
            litLines[index] = canvas;
          }
          ink.drawImage(litLines[index],0,0,pw,ph);
        } else paintLine(ink,index,glyphs);
      }

      for(const tile of mesh) {
        triangle(tile,tile.tl,tile.tr,tile.bl,false);
        triangle(tile,tile.br,tile.bl,tile.tr,true);
      }
    }

    function tick(time) {
      raf=0;
      if(previous && time-previous<41) { raf=requestAnimationFrame(tick); return; }
      clock+=previous?Math.min(100,time-previous):0;
      previous=time;
      draw();
      if(clock<end) raf=requestAnimationFrame(tick);
    }

    function sync() {
      if(!slide.classList.contains('active')) {
        active=false;
        cancelAnimationFrame(raf);
        raf=0;
        return;
      }
      if(!active) {
        active=true;
        clock=reduced.matches?end:0;
        previous=0;
        draw();
      }
      if(frame.classList.contains('paused')||document.hidden) {
        cancelAnimationFrame(raf);
        raf=0;
        previous=0;
      } else if(!raf && clock<end) raf=requestAnimationFrame(tick);
    }
    new ResizeObserver(setup).observe(rig);
    const updates=new MutationObserver(sync);
    for(const element of [slide,frame]) updates.observe(element,{attributeFilter:['class']});
    document.addEventListener('visibilitychange',sync);
    document.fonts.ready.then(setup);
    emblem.addEventListener('load',()=>{ base=null; draw(); });
    if(art.openingEmblem||art.emblem) emblem.src=new URL(art.openingEmblem||art.emblem,document.currentScript.src).href;
    setup();
    sync();
  }

  // Confetti, drawn on one canvas. It used to be 44 elements with two CSS animations each, which
  // the browser re-styled on every frame the fireworks drew. The motion below is those animations'
  // maths, value for value: a fall along five waypoints with a fade at each end, and a 3D tumble.
  // Each piece is drawn once at 1x and then projected into place, which is how the browser drew
  // the elements and what gives the pieces their soft edges.
  // confetti-paint:start
  const FALL = [[0,0,0,0],[.27,.55,26,.31],[.54,.20,55,.62],[.78,.98,83,.83],[1,.77,111,1]];   // progress, drift, cqh, spin
  const RAD = Math.PI/180;
  function easeInOut(x) {   // cubic-bezier(.42,0,.58,1)
    let t = x;
    for (let i = 0; i < 8; i += 1) {
      const u = 1-t;
      const slope = 3*u*u*.42 + 6*u*t*.16 + 3*t*t*.42;
      if (slope < 1e-6) break;
      t = Math.max(0,Math.min(1,t - (3*u*u*t*.42 + 3*u*t*t*.58 + t*t*t - x)/slope));
    }
    return 3*(1-t)*t*t + t*t*t;
  }
  // linear-gradient(135deg,#fffc,color 32% 78%,#0008) inside the clipped corner shape. CSS blends
  // colours with their transparency multiplied in, so the two fades are built from short steps.
  function confettiSprite(piece) {
    const w = piece.size, h = piece.size*.68, pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w) + pad*2;
    canvas.height = Math.ceil(h) + pad*2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = piece.color;
    const [r,g,b] = ctx.fillStyle.match(/[\da-f]{2}/gi).map(part => parseInt(part,16));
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
    fade(.78,1,0,8/15);
    ctx.fillStyle = paint;
    ctx.beginPath();
    for (const [x,y] of [[0,.11],[.95,0],[1,.95],[.09,1]]) ctx.lineTo(pad+x*w,pad+y*h);
    ctx.closePath();
    ctx.fill();
    return { canvas, x:-w/2-pad, y:-h/2-pad };
  }
  // The tumble swings back and forth through the same poses, so each pose is drawn once per piece
  // onto a strip of 1x tiles and reused. Neighbouring poses differ by under a fifth of a pixel.
  const TILE = 18, POSES = 96;
  function confettiPose(piece, pose) {
    const strip = piece.strip ||= Object.assign(document.createElement('canvas'),{ width:TILE*POSES, height:TILE }).getContext('2d');
    const eased = pose/(POSES-1);
    const tiltX = (-49 + 103*eased)*RAD, tiltY = (-38 + 186*eased)*RAD;
    const sinX = Math.sin(tiltX), cosX = Math.cos(tiltX), sinY = Math.sin(tiltY), cosY = Math.cos(tiltY);
    const left = pose*TILE;
    // perspective(40px) rotateX() rotateY() about the piece's centre.
    const point = (x, y) => {
      const x1 = x*cosY, z1 = -x*sinY;
      const depth = 1/(1 - (y*sinX + z1*cosX)/40);
      return [left + TILE/2 + x1*depth, TILE/2 + (y*cosX - z1*sinX)*depth];
    };
    const sprite = piece.sprite ||= confettiSprite(piece);
    const { canvas, x, y } = sprite, sw = canvas.width, sh = canvas.height;
    const tl = point(x,y), tr = point(x+sw,y), bl = point(x,y+sh), br = point(x+sw,y+sh);
    strip.save();
    strip.beginPath();
    strip.rect(left,0,TILE,TILE);
    strip.clip();
    // A canvas can't draw an image in perspective, so the piece goes on as two triangles.
    for (const [origin, across, down, sx, sy, sign] of [[tl,tr,bl,0,0,1],[br,bl,tr,sw,sh,-1]]) {
      const a = (across[0]-origin[0])/sw*sign, b = (across[1]-origin[1])/sw*sign;
      const c = (down[0]-origin[0])/sh*sign, d = (down[1]-origin[1])/sh*sign;
      const mx = (origin[0]+across[0]+down[0])/3, my = (origin[1]+across[1]+down[1])/3;
      strip.save();
      strip.beginPath();
      // The small overlap avoids a fine seam where the triangles meet.
      for (const [u,v] of [origin,across,down]) strip.lineTo(mx+(u-mx)*1.03,my+(v-my)*1.03);
      strip.closePath();
      strip.clip();
      strip.transform(a,b,c,d,origin[0]-a*sx-c*sy,origin[1]-b*sx-d*sy);
      strip.drawImage(canvas,0,0);
      strip.restore();
    }
    strip.restore();
    (piece.posed ||= new Uint8Array(POSES))[pose] = 1;
  }
  function paintConfetti(ctx, pieces, clock, width, cqw, cqh, scale) {
    for (const piece of pieces) {
      const time = clock - piece.delay;
      if (time < 0) continue;
      const progress = time % piece.fall / piece.fall;
      const opacity = progress < .08 ? progress/.08 : progress <= .88 ? 1 : (1-progress)/.12;
      if (opacity <= 0) continue;
      let stop = 1;
      while (progress > FALL[stop][0]) stop += 1;
      const from = FALL[stop-1], to = FALL[stop], mix = (progress-from[0])/(to[0]-from[0]);
      const at = index => from[index] + (to[index]-from[index])*mix;
      const cx = piece.left*width + piece.size/2 + piece.drift*cqw*at(1), cy = -2*cqh + piece.size*.34 + cqh*at(2);
      const spin = piece.spin*at(3)*RAD, sinSpin = Math.sin(spin), cosSpin = Math.cos(spin);
      const turns = time/piece.tumble, turn = Math.floor(turns), part = turns-turn;
      const pose = Math.round(easeInOut(turn % 2 ? 1-part : part)*(POSES-1));
      if (!piece.posed?.[pose]) confettiPose(piece,pose);
      // Two steps, as the browser composited them: the tumble on a 1x tile, then the tile spun and moved into place.
      ctx.setTransform(scale*cosSpin,scale*sinSpin,-scale*sinSpin,scale*cosSpin,scale*cx,scale*cy);
      ctx.globalAlpha = opacity;
      ctx.drawImage(piece.strip.canvas,pose*TILE,0,TILE,TILE,-TILE/2,-TILE/2,TILE,TILE);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(scale,0,0,scale,0,0);
  }
  // confetti-paint:end

  const sheet = document.createElement('canvas');
  const paper = sheet.getContext('2d');
  if (paper) {
    const random = (min, max) => min + (max - min) * Math.random();
    const palette = ['--team-red', '--team-accent', '--team-paper', '#d7dce7'];
    const pieces = Array.from({ length: 44 }, (_, i) => {
      const side = i % 2 ? -1 : 1;
      return {
        left: +random(0, 100).toFixed(1) / 100,
        color: palette[i % palette.length],
        size: +random(4, 9).toFixed(1),
        delay: 1.16 + +(i * .064 + random(0, .17)).toFixed(2),
        fall: +random(4.4, 6.4).toFixed(2),
        tumble: +random(.63, 1.57).toFixed(2),
        drift: +(side * random(9, 26)).toFixed(1),
        spin: +(side * random(155, 370)).toFixed(0),
      };
    });
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, dpr = 1, raf = 0, previous = null, clock = 0, shown = false, colored = false;
    const playing = () => slide.classList.contains('active') && !frame.classList.contains('paused') && !document.hidden && !reduce.matches;

    function paint() {
      if (!colored) {   // the team colours are set on the frame by season.js
        const styles = getComputedStyle(frame);
        for (const piece of pieces) if (piece.color.startsWith('--')) piece.color = styles.getPropertyValue(piece.color).trim() || '#d7dce7';
        colored = true;
      }
      paper.clearRect(0, 0, width, height);
      paintConfetti(paper, pieces, clock, width, frame.clientWidth/100, frame.clientHeight/100, dpr);
    }
    function resize() {
      width = sheet.clientWidth;
      height = sheet.clientHeight;
      dpr = Math.min(devicePixelRatio || 1, 3);
      sheet.width = Math.round(width * dpr);
      sheet.height = Math.round(height * dpr);
      paper.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (shown && width) paint();
    }
    function tick(now) {
      raf = 0;
      if (!playing()) return;
      if (previous !== null) clock += (now - previous) / 1000;
      previous = now;
      paint();
      raf = requestAnimationFrame(tick);
    }
    // Like the animations it replaces: it starts over each time the slide comes up, freezes while
    // the story is paused, and holds its last frame while the slide fades out.
    function sync() {
      const active = slide.classList.contains('active');
      if (active && !shown) { clock = 0; previous = null; paper.clearRect(0, 0, width, height); }
      shown = active;
      if (!playing()) {
        cancelAnimationFrame(raf);
        raf = 0;
        previous = null;
      } else if (!raf) raf = requestAnimationFrame(tick);
    }
    confetti.append(sheet);
    const observer = new MutationObserver(sync);
    for (const element of [slide, frame]) observer.observe(element, { attributeFilter: ['class'] });
    new ResizeObserver(resize).observe(sheet);
    reduce.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
    resize();
    sync();
  }
})();
