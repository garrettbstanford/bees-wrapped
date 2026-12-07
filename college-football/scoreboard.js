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
    let panels, lines, mesh, grain, largeDots, smallDots, scale, layout;
    // Drawn once and reused each frame: the unlit board, and each line of lettering once fully lit.
    let base = null, litLines = [];
    // After the lighting: the finished board as projected, and the layer the sweep is drawn on
    let still = null, glare = null, glaring = false;
    let raf = 0, clock = 0, previous = 0, active = false, firstLight = 0, end = 0;
    // Going on, the board loses its picture as it leaves (glitch): offClock counts from the moment it's left. It's
    // drawn from finished projections, so a frame costs a few image copies and the screen's travel stays smooth: the
    // board with no picture at all (blank, made in setup), and the board as it was left, split into its red and its
    // green and blue (torn) so the two can slip apart. The unlit board (dark) still carries the emblem and name.
    let leaving = false, offClock = 0, dark = null, displayedDark = null, blank = null, torn = null, tearing = 0, glitchFrame = -1, board = null;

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
      const pattern = (lit?mask:ink).createPattern(tile,'repeat');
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
      for (let row = 0; row < r1-r0; row++) for (let col = 0; col < c1-c0; col++) {
        let covered = 0;
        for (let v = 0; v < S; v++) for (let u = 0; u < S; u++) covered += data[((row*S+v)*sample.width+col*S+u)*4+3];
        if (covered >= 255*S*S/2) cells.rect((c0+col)*pitch,(r0+row)*pitch,pitch,pitch);
      }
      sampler.setTransform(1,0,0,1,0,0);
      return cells;
    }

    // Cache how much light the glass and metal catch, using the same projected corners as the LEDs.
    let lastLightFrame = -1;
    function buildReflectors(project, rw, rh, fv, fh) {
      if (!material || !light) return;
      const ratio = Math.min(1, 480/rw, 900/rh);
      reflections.width = trim.width = Math.round(rw*ratio);
      reflections.height = trim.height = Math.round(rh*ratio);
      material.setTransform(trim.width/rw, 0, 0, trim.height/rh, 0, 0);
      material.lineJoin = 'round';
      const rail = (x, y, w, h, chassis) => {
        const path = new Path2D();
        const [tl,tr,br,bl] = [[x,y],[x+w,y],[x+w,y+h],[x,y+h]].map(([u,v])=>project(u/fv,v/fh));
        path.moveTo(...tl); path.lineTo(...tr); path.lineTo(...br); path.lineTo(...bl); path.closePath();
        material.fillStyle = chassis ? '#ffffff04' : '#ffffff1b';
        material.fill(path);
        material.strokeStyle = chassis ? '#ffffffc8' : '#ffffff82';
        material.lineWidth = chassis ? 2.6 : 1.3;
        material.shadowColor = 'white';
        material.shadowBlur = chassis ? 5 : 3;
        material.stroke(path);
        material.shadowBlur = 0;
        // The sky-facing lip takes the sharpest highlight; the lower rail stays softer.
        material.beginPath();
        material.moveTo(...tl); material.lineTo(...tr);
        material.strokeStyle = 'white';
        material.lineWidth = chassis ? 2.2 : 1.5;
        material.stroke();
      };
      rail(0,0,fv,fh,true);
      for (const {xy:[x,y],w,h} of panels) rail(x,y,w,h,false);
      soften(material, haloOf(trim, 8*trim.width/rw));   // soft at the screen's edge, as the board is
      metalwork = { project, rw, rh };
      buildMetal();
      lastLightFrame = -1;
    }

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
      const { project, rw, rh } = target;
      const w = trim.width, h = trim.height;
      // The screen's outline: its corners clockwise on screen, and each edge as a start and a step
      const quad = [[0,0],[1,0],[1,1],[0,1]].map(([u,v]) => project(u,v)).map(([x,y]) => [x*w/rw, y*h/rh]);
      const size = [w, h, ...quad.flat().map(v => v.toFixed(1))].join();
      if (size !== steelMap?.size) {
        const map = steelMap = {size};
        map.ready = readSteel(quad, w, h, map);
      }
      const steel = await steelMap.ready;
      if (!steel || metalwork !== target || target.hasSteel) return;
      target.hasSteel = true;
      material.save();
      material.setTransform(1,0,0,1,0,0);
      material.globalCompositeOperation = 'lighter';
      material.drawImage(steel, 0, 0);
      material.restore();
      lastLightFrame = -1;
    }
    async function readSteel(quad, w, h, map) {
      const steel = document.createElement('canvas');
      steel.width = w;
      steel.height = h;
      const read = steel.getContext('2d', { willReadFrequently:true });
      read.drawImage(photo, 0, 0, w, h);   // as the rig shows it: center/100% 100%
      const pixels = read.getImageData(0, 0, w, h), warm = read.createImageData(w, h);
      const edges = quad.map(([ax,ay],i) => {
        const [bx,by] = quad[(i+1)%4], dx = bx-ax, dy = by-ay;
        return { ax, ay, dx, dy, length:dx*dx+dy*dy };
      });
      const shadow = v => v < .76 ? 0 : v < .79 ? .45*(v-.76)/.03 : v < .86 ? .45+.35*(v-.79)/.07 : .8+.12*(v-.86)/.14;
      const near = .018*w, far = .06*w, soft = .008*w;
      const data = pixels.data, heat = warm.data;
      let deadline = performance.now() + 3;
      for (let y = 0; y < h; y++) {
        // A cold visit or a rotation can land here during the first shell. Yield between strips,
        // then publish both finished maps together if this is still the current layout.
        if (y % 8 === 0 && performance.now() >= deadline) {
          await new Promise(done => setTimeout(done, 0));
          if (map !== steelMap) return null;
          deadline = performance.now() + 3;
        }
        const lit = 1-shadow(y/h), py = y+.5;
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
          let metal = Math.min(1, Math.max(0, ((.2126*r+.7152*g+.0722*b)/255-.06)/.28))*grey*lit;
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
          heat[i] = 255; heat[i+1] = 178; heat[i+2] = 104;
          heat[i+3] = Math.round(255*metal*Math.min(1, .38*Math.exp(-d/near)+.05*Math.exp(-d/far)));   // a rim, not a wash
        }
      }
      read.putImageData(pixels, 0, 0);
      spill.width = w;
      spill.height = h;
      spill.getContext('2d').putImageData(warm, 0, 0);
      return steel;
    }

    // The sky supplies its own shell sprites and clock. Blend overlapping bursts before
    // applying the cached material, so independently colored reflections can coexist.
    window.storyTheme.drawScoreboardReflections = (clock, bursts, whiteGlow) => {
      const frame = Math.floor(clock*30);
      if (!light || !material || frame === lastLightFrame) return;
      lastLightFrame = frame;
      const w = reflections.width, h = reflections.height;
      light.clearRect(0,0,w,h);
      light.globalCompositeOperation = 'lighter';
      let lit = false;
      for (const burst of bursts) {
        const age = clock - burst.time;
        if (age < 0 || age >= burst.kind.life) continue;
        const reach = burst.size*Math.min(w,h*.6);
        const radius = h*.52 + reach*(1.4 + .45*(1-Math.exp(-3*age)));
        // A narrow specular footprint follows the shell across the glass; its spill reaches the rails below.
        const spread = .54*w + .42*reach;
        const x = w*burst.x-spread, y = h*burst.y-radius;
        // The steel flares as the shell breaks and is dark again within a second, well before the next one
        light.globalAlpha = .95*Math.exp(-2.6*age)*(1-age/burst.kind.life)**2;
        light.drawImage(burst.light,x,y,2*spread,2*radius);
        light.globalAlpha = .9*Math.exp(-age*9);
        light.drawImage(whiteGlow,x,y,2*spread,2*radius);
        lit = true;
      }
      light.globalAlpha = 1;
      if (lit) {
        light.globalCompositeOperation = 'destination-in';
        light.drawImage(trim,0,0);
      }
    };

    function setup() {
      const fv = face.clientWidth, fh = face.clientHeight;
      const rw = rig.clientWidth, rh = rig.clientHeight;
      if (!fv || !fh || !rw || !rh) return;
      scale = Math.min(devicePixelRatio || 1,2);
      const dimensions = `${fv}:${fh}:${rw}:${rh}:${scale}:${document.fonts.status}`;
      if (layout === dimensions) return;
      layout = dimensions;
      screen.width = Math.round(rw*scale);
      screen.height = Math.round(rh*scale);
      plate.width = letters.width = Math.round(fv*scale);
      plate.height = letters.height = Math.round(fh*scale);
      for (const ctx of [output,ink,mask]) ctx.setTransform(scale,0,0,scale,0,0);
      grain = diodePattern(2.05,false).pattern;
      largeDots = diodePattern(Math.max(2.4,rw*.009),true);
      smallDots = diodePattern(1.9,true);
      panels = [...face.children].map(el=>({ el, xy:position(el), w:el.offsetWidth, h:el.offsetHeight }));
      const mark = face.querySelector('.scoreboard-mark');
      const [logoX,logoY] = position(mark);
      const logo = { x:logoX, y:logoY, w:mark.offsetWidth, h:mark.offsetHeight };
      const brand = [...face.querySelectorAll('.scoreboard-team strong,.scoreboard-team span')].map(el=>word(el,el.textContent.trim().toUpperCase()));
      lines = [...face.querySelectorAll('.scoreboard-led')].map((line,index)=>{
        const style = getComputedStyle(line);
        const delay = parseFloat(style.getPropertyValue('--line-start'))*1000;
        const step = parseFloat(style.getPropertyValue('--glyph-step'))*1000;
        return [...line.querySelectorAll('.scoreboard-glyph')].map((el,i)=>{
          const glyph = word(el,el.textContent,delay+i*step);
          glyph.box = measure(glyph);
          glyph.order = (glyph.box[0]+glyph.box[2])/2/fv;   // where the sweep finds it, 0 to 1
          if (index===0) glyph.bulbs = bulbs(glyph,largeDots.pitch);
          return glyph;
        });
      });
      const starts = lines.flat().map(glyph=>glyph.start);
      firstLight = Math.min(...starts);
      end = Math.max(...starts)+FLASH;
      if (reduced.matches) clock = end;

      const [[x0,y0],[x1,y1],[x2,y2],[x3,y3]] = corners.map(([x,y])=>[x*rw/941,y*rh/1672]);
      const right = [x1-x2,y1-y2], bottom = [x3-x2,y3-y2], diagonal = [x0-x1+x2-x3,y0-y1+y2-y3];
      const cross = (a,b)=>a[0]*b[1]-a[1]*b[0];
      const px = cross(diagonal,bottom)/cross(right,bottom);
      const py = cross(right,diagonal)/cross(right,bottom);
      function project(x,y) {
        const w = 1+px*x+py*y;
        return [(x0+(x1-x0+px*x1)*x+(x3-x0+py*x3)*y)/w,(y0+(y1-y0+px*y1)*x+(y3-y0+py*y3)*y)/w];
      }
      edge = softEdge(project,fv,fh);
      buildReflectors(project,rw,rh,fv,fh);
      board = { project, fv, fh };
      const cols = 5, rows = 7;
      mesh = [];
      for(let row=0;row<rows;row++) for(let col=0;col<cols;col++) {
        const x=col/cols, y=row/rows, x2=(col+1)/cols, y2=(row+1)/rows;
        const tile = {x:x*fv, y:y*fh, w:fv/cols, h:fh/rows};
        const tl=project(x,y), tr=project(x2,y), bl=project(x,y2), br=project(x2,y2);
        tile.triangles = [mappedTriangle(tile,tl,tr,bl,false), mappedTriangle(tile,br,bl,tr,true)];
        mesh.push(tile);
      }
      draw.static = {logo,brand};
      base = null;
      litLines = [];
      still = null;
      torn = null;
      glare = layer();
      dark = darkBoard();
      blank = blankBoard();
      draw();
    }

    // One half of a mesh tile: the plate (or another plate-sized layer) mapped onto the board's quad, on the screen
    // or another screen-sized canvas. Each half is drawn a little oversize, so neighbours overlap and no antialias
    // seam shows between them; an added layer is drawn true to size instead, so the overlaps don't add up twice.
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
        target.drawImage(source,0,0,plate.width/scale,plate.height/scale);
        target.restore();
      }
    }

    // A plate-sized layer projected whole onto a screen-sized canvas of its own
    function projected(source) {
      const canvas = document.createElement('canvas');
      canvas.width = screen.width;
      canvas.height = screen.height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,0,0);
      for(const tile of mesh) {
        drawTile(tile,source,ctx);
      }
      return canvas;
    }

    // The screen's outer edge is as soft as the blurred photo round it, so the sharp board never cuts off hard
    // against the frame: over its last few pixels the board gives way to a blurred copy of itself (the halo),
    // which carries on a little past the edge. Sizes are CSS pixels on the screen. edge.mask is how much of the
    // sharp board shows; the halo is cut away further in (edge.cut), so the gaps between the panels still show
    // the photo. Made with each layout from the outline of the panels as projected, not the face, whose
    // margin round them is empty.
    const EDGE = { inset:5, sigma:2.5, halo:20 };
    let edge = null;
    function softEdge(project, fv, fh) {
      const left = Math.min(...panels.map(p=>p.xy[0])), top = Math.min(...panels.map(p=>p.xy[1]));
      const right = Math.max(...panels.map(p=>p.xy[0]+p.w)), bottom = Math.max(...panels.map(p=>p.xy[1]+p.h));
      const outline = [[left,top],[right,top],[right,bottom],[left,bottom]].map(([x,y])=>project(x/fv,y/fh).map(v=>v*scale));
      // The outline moved in by `by` along each edge's inward normal (it runs clockwise on screen), filled as
      // a blur of its own shape: drawn off the canvas, so only its shadow lands
      const mask = by => {
        const canvas = document.createElement('canvas');
        canvas.width = screen.width;
        canvas.height = screen.height;
        const ctx = canvas.getContext('2d');
        const lines = outline.map(([x,y],i) => {
          const [nx,ny] = outline[(i+1)%4], dx = nx-x, dy = ny-y, length = Math.hypot(dx,dy);
          return { x:x-dy/length*by*scale, y:y+dx/length*by*scale, dx, dy };
        });
        const away = canvas.width+canvas.height;
        ctx.shadowColor = '#fff';
        ctx.shadowBlur = 2*EDGE.sigma*scale;
        ctx.shadowOffsetX = away;
        ctx.beginPath();
        lines.forEach((b,i) => {
          const a = lines[(i+3)%4], t = ((b.x-a.x)*b.dy-(b.y-a.y)*b.dx)/(a.dx*b.dy-a.dy*b.dx);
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
      while (factor < across) {
        const half = document.createElement('canvas');
        half.width = Math.ceil(small.width/2);
        half.height = Math.ceil(small.height/2);
        half.getContext('2d').drawImage(small,0,0,small.width/2,small.height/2);
        small = half;
        factor *= 2;
      }
      const canvas = document.createElement('canvas');
      canvas.width = source.width;
      canvas.height = source.height;
      canvas.getContext('2d').drawImage(small,0,0,small.width*factor,small.height*factor);
      return canvas;
    }

    // A layer's halo: its blur, kept only round the outline
    function haloOf(canvas, across) {
      const halo = blurred(canvas, across), ctx = halo.getContext('2d');
      ctx.globalCompositeOperation = 'destination-out';
      ctx.drawImage(edge.cut,0,0,halo.width,halo.height);
      return halo;
    }

    // A sharp layer the shape of the screen (any size), cut back to the mask with its halo laid under it
    function soften(ctx, halo = edge?.halo) {
      if (!halo) return;
      const w = ctx.canvas.width, h = ctx.canvas.height;
      ctx.save();
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(edge.mask,0,0,w,h);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.drawImage(halo,0,0,w,h);
      ctx.restore();
    }

    // The unlit board as projected, with its edge softened; its blur is the halo for every frame
    function darkBoard() {
      const board = projected(unlit());
      edge.halo = haloOf(board, 8*scale);
      soften(board.getContext('2d'));
      return board;
    }
    // The board with no picture at all: only its panels, without the emblem and name it shows when it's on
    function blankBoard() {
      const [canvas,ctx] = layer();
      paintBase(ctx,false);
      const board = projected(canvas);
      soften(board.getContext('2d'));
      return board;
    }

    function layer() {
      const canvas = document.createElement('canvas');
      canvas.width = plate.width;
      canvas.height = plate.height;
      const ctx = canvas.getContext('2d');
      ctx.setTransform(scale,0,0,scale,0,0);
      return [canvas,ctx];
    }

    // A glyph's lit shape in the letters mask: the score's digits as whole bulbs, the rest as lettering
    function shape(glyph) {
      if (glyph.bulbs) mask.fill(glyph.bulbs);
      else {
        mask.font=glyph.font;
        mask.fillText(glyph.text,glyph.x,glyph.y);
      }
    }

    // The unlit board, painted once
    function unlit() {
      if (!base) {
        const [canvas,ctx] = layer();
        paintBase(ctx);
        base = canvas;
      }
      return base;
    }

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

    // One line of lit lettering with its glow, as far as the clock has lit it: each glyph's shape, then
    // the bulb grid laid into it.
    function paintLine(ink,index,glyphs) {
      mask.clearRect(0,0,letters.width/scale,letters.height/scale);
      mask.textBaseline='middle';
      mask.fillStyle='#fff';
      for(const glyph of glyphs) {
        const lit=shine(clock-glyph.start);
        if (!lit) continue;
        mask.globalAlpha=lit;
        shape(glyph);
      }
      mask.globalAlpha=1;
      mask.globalCompositeOperation='source-in';
      mask.fillStyle=(index===0?largeDots:smallDots).pattern;
      mask.fillRect(0,0,letters.width/scale,letters.height/scale);
      mask.globalCompositeOperation='source-over';
      ink.shadowColor='#ed732847';
      ink.shadowBlur=index===0?6:3;
      ink.drawImage(letters,0,0,letters.width/scale,letters.height/scale);
      ink.shadowBlur=0;
    }

    // Glyphs burning hotter than lit, each by its amount: their bulbs again, added over the board with
    // a wide glow. Gives the area it painted, glow included.
    function paintHot(target, hot) {
      const pw=plate.width/scale, ph=plate.height/scale;
      const area=[Infinity,Infinity,-Infinity,-Infinity];
      for(const index of new Set(hot.map(([,line])=>line))) {
        const glyphs=hot.filter(([,line])=>line===index);
        const glow=index===0?16:6, pad=glow/scale*2+4;
        const x0=Math.max(0,Math.floor(Math.min(...glyphs.map(([glyph])=>glyph.box[0]))-pad));
        const y0=Math.max(0,Math.floor(Math.min(...glyphs.map(([glyph])=>glyph.box[1]))-pad));
        const x1=Math.min(pw,Math.ceil(Math.max(...glyphs.map(([glyph])=>glyph.box[2]))+pad));
        const y1=Math.min(ph,Math.ceil(Math.max(...glyphs.map(([glyph])=>glyph.box[3]))+pad));
        if (x1<=x0 || y1<=y0) continue;
        mask.clearRect(x0,y0,x1-x0,y1-y0);
        mask.textBaseline='middle';
        mask.fillStyle='#fff';
        for(const [glyph,,amount] of glyphs) {
          mask.globalAlpha=Math.min(1,amount);
          shape(glyph);
        }
        mask.globalAlpha=1;
        mask.globalCompositeOperation='source-in';
        mask.fillStyle=(index===0?largeDots:smallDots).pattern;
        mask.fillRect(x0,y0,x1-x0,y1-y0);
        mask.globalCompositeOperation='source-over';
        target.globalCompositeOperation='lighter';
        target.shadowColor='#ffa04f99';
        target.shadowBlur=glow;
        target.drawImage(letters,x0*scale,y0*scale,(x1-x0)*scale,(y1-y0)*scale,x0,y0,x1-x0,y1-y0);
        target.shadowBlur=0;
        target.globalCompositeOperation='source-over';
        area[0]=Math.min(area[0],x0); area[1]=Math.min(area[1],y0);
        area[2]=Math.max(area[2],x1); area[3]=Math.max(area[3],y1);
      }
      return area;
    }

    function hotGlyphs(amount) {
      const hot=[];
      for(const [index,glyphs] of lines.entries()) for(const glyph of glyphs) {
        const heat=amount(glyph);
        if (heat>.01) hot.push([glyph,index,heat]);
      }
      return hot;
    }

    // Once the board is lit: the finished board as it stands, with the sweep added over just the
    // tiles it crosses. Between sweeps nothing is drawn.
    function idle() {
      const t=clock-end;
      const hot=hotGlyphs(glyph=>sweep(t,glyph));
      if (!hot.length && !glaring) return;
      output.clearRect(0,0,screen.width/scale,screen.height/scale);
      output.drawImage(still,0,0,screen.width/scale,screen.height/scale);
      glaring=hot.length>0;
      if (!glaring) return;
      const [canvas,ctx]=glare;
      ctx.clearRect(0,0,plate.width/scale,plate.height/scale);
      const [x0,y0,x1,y1]=paintHot(ctx,hot);
      output.globalCompositeOperation='lighter';
      for(const tile of mesh) {
        if (tile.x>x1 || tile.x+tile.w<x0 || tile.y>y1 || tile.y+tile.h<y0) continue;
        drawTile(tile,canvas,output,true);
      }
      output.globalCompositeOperation='source-over';
    }

    // Going out: the blank board, and over it the board as it was left, torn into bands along its rows. Each band
    // is its red, with its green and blue added, so where they line up it is the board as it was; slipped apart,
    // they fringe red and cyan, and black comes in at the side.
    function powerDown() {
      const index=Math.floor(offClock/GLITCH.step);
      if (index===glitchFrame) return;   // each frame of the glitch holds for its step
      glitchFrame=index;
      const w=screen.width/scale, h=screen.height/scale;
      output.clearRect(0,0,w,h);
      output.drawImage(blank,0,0,w,h);
      if (index>=GLITCH.frames || !torn) return;
      const {project}=board, t=index/(GLITCH.frames-1), last=index===GLITCH.frames-1;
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
          output.drawImage(torn.red,(slip+part)*ux,(slip+part)*uy,w,h);
          output.globalCompositeOperation='lighter';
          output.drawImage(torn.rest,(slip-part)*ux,(slip-part)*uy,w,h);
          if (Math.random()<.18+.3*t) {   // and it flares
            output.globalAlpha=.6;
            output.drawImage(torn.red,slip*ux,slip*uy,w,h);
            output.drawImage(torn.rest,slip*ux,slip*uy,w,h);
          }
          output.restore();
        }
        top=bottom;
      }
      output.restore();
    }
    // The board as it was left, once in red and once in green and blue
    function tear(from) {
      const part = color => {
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
      };
      return { red:part('#f00'), rest:part('#0ff') };
    }

    function draw() {
      if (!mesh) return;
      if (!leaving && clock <= firstLight && dark) {
        if (displayedDark !== dark) {
          output.clearRect(0,0,screen.width/scale,screen.height/scale);
          output.drawImage(dark,0,0,screen.width/scale,screen.height/scale);
          displayedDark = dark;
        }
        return;
      }
      displayedDark = null;
      if (leaving) { powerDown(); return; }
      if (clock>=end && still) { idle(); return; }
      const pw=plate.width/scale, ph=plate.height/scale;
      ink.clearRect(0,0,pw,ph);
      output.clearRect(0,0,screen.width/scale,screen.height/scale);
      ink.drawImage(unlit(),0,0,pw,ph);

      for(const [index,glyphs] of lines.entries()) {
        if (glyphs.every(glyph=>clock<=glyph.start)) continue;           // nothing lit yet
        if (glyphs.every(glyph=>clock>=glyph.start+LIT)) {               // fully lit: reuse it
          if (!litLines[index]) {
            const [canvas,ctx] = layer();
            paintLine(ctx,index,glyphs);
            litLines[index] = canvas;
          }
          ink.drawImage(litLines[index],0,0,pw,ph);
        } else paintLine(ink,index,glyphs);
      }
      const hot=hotGlyphs(glyph=>flash(clock-glyph.start));
      if (hot.length) paintHot(ink,hot);

      for(const tile of mesh) {
        drawTile(tile,plate,output);
      }
      soften(output);
      if (clock>=end) {   // lit and settled: keep the board as it stands for the sweep
        still??=document.createElement('canvas');
        still.width=screen.width;
        still.height=screen.height;
        still.getContext('2d').drawImage(screen,0,0);
        glaring=false;
        // Ready for leaving while the board is looked at, so going on costs the screen's travel nothing
        clearTimeout(tearing);
        tearing=setTimeout(()=>{ if (active && still && blank) torn={ ...tear(still), from:still }; },300);
      }
    }

    function tick(time) {
      raf=0;
      if(previous && time-previous<41) { raf=requestAnimationFrame(tick); return; }
      clock+=previous?Math.min(100,time-previous):0;
      previous=time;
      draw();
      if(clock<end || !reduced.matches) raf=requestAnimationFrame(tick);
    }

    // The power-down plays out whatever the story's pause, while the screen travels away
    function fade(time) {
      raf=0;
      offClock+=previous?Math.min(100,time-previous):0;
      previous=time;
      draw();
      if(offClock<offEnd) raf=requestAnimationFrame(fade);
      else torn=null;   // dark now, and the parts aren't needed again
    }

    function sync() {
      if(!slide.classList.contains('active')) {
        if(active && !frame.classList.contains('story-back') && !reduced.matches) {   // going on: the picture breaks up
          leaving=true;
          offClock=0;
          previous=0;
          glitchFrame=-1;
          let from=still;   // as it was left: lit and settled, or else as last drawn
          if (!from) {
            from=document.createElement('canvas');
            from.width=screen.width;
            from.height=screen.height;
            from.getContext('2d').drawImage(screen,0,0);
          }
          if (torn?.from!==from) torn=blank?tear(from):null;
          cancelAnimationFrame(raf);
          raf=requestAnimationFrame(fade);
        } else if(!leaving) {   // going back, the board stays lit as the camera pulls away
          cancelAnimationFrame(raf);
          raf=0;
          torn=null;
        }
        active=false;
        return;
      }
      if(!active) {
        active=true;
        leaving=false;
        torn=null;
        cancelAnimationFrame(raf);   // a power-down cut short by coming straight back
        raf=0;
        clock=reduced.matches?end:0;
        previous=0;
        still=null;
        draw();
      }
      if(frame.classList.contains('paused')||document.hidden) {
        cancelAnimationFrame(raf);
        raf=0;
        previous=0;
      } else if(!raf && (clock<end || !reduced.matches)) raf=requestAnimationFrame(tick);
    }
    new ResizeObserver(setup).observe(rig);
    const updates=new MutationObserver(sync);
    for(const element of [slide,frame]) updates.observe(element,{attributeFilter:['class']});
    document.addEventListener('visibilitychange',sync);
    document.fonts.ready.then(setup);
    emblem.addEventListener('load',()=>{ base=null; still=null; if (mesh) dark=darkBoard(); draw(); });
    if(art.openingEmblem||art.emblem) emblem.src=new URL(art.openingEmblem||art.emblem,document.currentScript.src).href;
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
  // linear-gradient(135deg,#fffc,color 32% 82%,#0005) inside the clipped corner shape, the colour
  // lifted a little toward white so the pieces read bright against the night. CSS blends colours
  // with their transparency multiplied in, so the two fades are built from short steps.
  function confettiSprite(piece) {
    const w = piece.size, h = piece.size*.68, pad = 2;
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w) + pad*2;
    canvas.height = Math.ceil(h) + pad*2;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = piece.color;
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
    return { canvas, x:-w/2-pad, y:-h/2-pad };
  }
  // Pieces share their tumble strip by color and size. The final transform preserves each
  // piece's actual dimensions; two source sizes keep the perspective close for small paper.
  const TILE = 24, POSES = 96;   // room for the largest piece at its widest pose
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
      const art = piece.art;
      if (!art.posed?.[pose]) confettiPose(art,pose);
      // Two steps, as the browser composited them: the tumble on a 1x tile, then the tile spun and moved into place.
      const size = scale*piece.size/art.size;
      ctx.setTransform(size*cosSpin,size*sinSpin,-size*sinSpin,size*cosSpin,scale*cx,scale*cy);
      ctx.globalAlpha = opacity;
      ctx.drawImage(art.strip.canvas,pose*TILE,0,TILE,TILE,-TILE/2,-TILE/2,TILE,TILE);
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
        size: +random(6, 13.5).toFixed(1),
        delay: .42 + +(i * .064 + random(0, .17)).toFixed(2),   // falling as the board arrives
        fall: +random(4.4, 6.4).toFixed(2),
        tumble: +random(.63, 1.57).toFixed(2),
        drift: +(side * random(9, 26)).toFixed(1),
        spin: +(side * random(155, 370)).toFixed(0),
      };
    });
    let width = 0, height = 0, cqw = 0, cqh = 0, dpr = 1, colored = false;

    function paint(clock) {
      if (!colored) {   // the team colours are set on the frame by season.js
        const styles = getComputedStyle(frame);
        const strips = new Map();
        for (const piece of pieces) {
          const color = piece.color.startsWith('--') ? styles.getPropertyValue(piece.color).trim() || '#d7dce7' : piece.color;
          const size = piece.size < 10 ? 8 : 12;
          const key = color + '/' + size;
          if (!strips.has(key)) strips.set(key,{color,size});
          piece.art = strips.get(key);
        }
        colored = true;
      }
      paper.clearRect(0, 0, width, height);
      paintConfetti(paper, pieces, clock, width, cqw, cqh, dpr);
    }
    function resize() {
      width = sheet.clientWidth;
      height = sheet.clientHeight;
      cqw = frame.clientWidth/100;
      cqh = frame.clientHeight/100;
      // The pieces are drawn from 1x tiles, so past 2x the full-screen sheet only adds pixels to clear and send every frame
      dpr = Math.min(devicePixelRatio || 1, 2);
      sheet.width = Math.round(width * dpr);
      sheet.height = Math.round(height * dpr);
      paper.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    confetti.append(sheet);
    resize();
    const end = Math.max(...pieces.map(piece => piece.delay + piece.fall));
    const repaint = window.storyTheme.animateScene(slide, paint, end);
    new ResizeObserver(() => { resize(); repaint(); }).observe(sheet);
  }
})();
