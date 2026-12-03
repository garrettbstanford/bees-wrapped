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

    function draw() {
      if (!mesh) return;
      ink.clearRect(0,0,plate.width/scale,plate.height/scale);
      output.clearRect(0,0,screen.width/scale,screen.height/scale);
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

      for(const [index,glyphs] of lines.entries()) {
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
    emblem.addEventListener('load',draw);
    if(art.openingEmblem||art.emblem) emblem.src=new URL(art.openingEmblem||art.emblem,document.currentScript.src).href;
    setup();
    sync();
  }

  const random = (min, max) => min + (max - min) * Math.random();
  const palette = ['var(--team-red)', 'var(--team-accent)', 'var(--team-paper)', '#d7dce7'];
  const pieces = document.createDocumentFragment();
  for (let i = 0; i < 44; i += 1) {
    const piece = document.createElement('i');
    const side = i % 2 ? -1 : 1;
    piece.style.left = `${random(0, 100).toFixed(1)}%`;
    piece.style.setProperty('--confetti-color', palette[i % palette.length]);
    piece.style.setProperty('--confetti-size', `${random(4, 9).toFixed(1)}px`);
    piece.style.setProperty('--launch-delay', `${(i * .064 + random(0, .17)).toFixed(2)}s`);
    piece.style.setProperty('--fall-time', `${random(4.4, 6.4).toFixed(2)}s`);
    piece.style.setProperty('--tumble-time', `${random(.63, 1.57).toFixed(2)}s`);
    piece.style.setProperty('--drift', `${(side * random(9, 26)).toFixed(1)}cqw`);
    piece.style.setProperty('--spin', `${(side * random(155, 370)).toFixed(0)}deg`);
    pieces.append(piece);
  }
  confetti.append(pieces);
})();
