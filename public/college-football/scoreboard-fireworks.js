// Fireworks on two slides, each on one canvas: a show over the scoreboard and a loop over the rivalry's
// stadium. Each draws only while its slide is up and the story is playing.
(() => {
  // When each shell breaks, where (fractions of the scene) and how big (fractions of its width, capped
  // on wide frames). Colours index the team's fireworks colours; a pistil is a smaller inner sphere.
  // The scoreboard's shells break above the board, the rivalry's high in the night sky around the title,
  // climbing from behind the highlight. The rivalry's show repeats every 7.5s.
  // The scoreboard's first shell climbs as the board arrives and breaks as its score lights.
  const SCOREBOARD_SHOW = [
    { time:1.13, x:.34, y:.14, size:.56, kind:'peony', color:0, pistil:2 },
    { time:2.27, x:.64, y:.12, size:.48, kind:'chrysanthemum', color:1, finish:'crackle' },
    { time:2.8, x:.13, y:.1, size:.3, kind:'peony', color:3 },
    { time:3.63, x:.44, y:.15, size:.62, kind:'willow' },
    { time:4.94, x:.68, y:.13, size:.5, kind:'peony', color:0, pistil:1, finish:'crackle' },
    { time:5.88, x:.28, y:.12, size:.56, kind:'chrysanthemum', color:2, pistil:0, finish:'strobe' },
  ];
  const RIVALRY_SHOW = [
    { time:1.55, x:.2, y:.12, size:.44, kind:'peony', color:1, pistil:0 },
    { time:2.6, x:.8, y:.1, size:.4, kind:'chrysanthemum', color:2, finish:'crackle' },
    { time:3.76, x:.56, y:.15, size:.34, kind:'peony', color:3 },
    { time:4.74, x:.34, y:.13, size:.5, kind:'willow' },
    { time:5.95, x:.82, y:.14, size:.42, kind:'peony', color:1, pistil:2, finish:'crackle' },
    { time:7.04, x:.16, y:.1, size:.44, kind:'chrysanthemum', color:2, pistil:0, finish:'strobe' },
  ];

  function shells(canvas, show, repeat, reflect) {
    const rivalry = canvas.classList.contains('rivalry-fireworks');
    const scene = window.createStadiumFireworks(canvas, show, {
      colors:window.footballSeason.colors.fireworks, repeat, reflect,
      distant:rivalry,
    });
    if (!scene) return;
    reflect?.ahead?.(scene.bursts, scene.whiteGlow);
    const playCue = ({effect, pan, strength}) => window.sound?.effect(effect, canvas, {pan, strength});
    const chapter = canvas.closest('.slide');
    const adaptSky = devicePixelRatio > 1 && matchMedia('(pointer: coarse)').matches;
    // Spend the phone's drawing budget on moving the sparks every frame. The photo and type stay full resolution.
    let pixelRatio = rivalry && adaptSky ? window.storyPerf.pick(1.25, 1) : 1.5;
    let frames = 0, late = 0;
    const repaint = window.storyTheme.animateScene(chapter, (clock, before) => {
      // Several missed frames in a short stretch indicate that the phone needs a smaller
      // transparent surface to blend. Keep every particle and draw on the same clock.
      if (adaptSky && pixelRatio > 1 && !window.storyPerf.low) {
        if (clock === 0) { frames = 0; late = 0; }
        if (clock > before) {
          frames++;
          if (clock - before > .024) late++;
          if (frames === 12) {
            if (late >= 5) {
              pixelRatio = 1;
              scene.resize(pixelRatio);
            }
            frames = 0;
            late = 0;
          }
        }
      }
      scene.paint(clock, before, playCue);
    }, scene.end);
    const resize = new ResizeObserver(fit);
    function fit() {
      if (!chapter.classList.contains('active')) return;
      scene.resize(pixelRatio);
      repaint();
    }
    chapter.closest('.frame').addEventListener('slideenter', ({detail}) => {
      if (detail !== chapter) return;
      resize.observe(canvas);
      fit();
    });
    chapter.addEventListener('slidehidden', () => {
      if (chapter.classList.contains('active')) return;
      resize.disconnect();
      canvas.width = canvas.height = 0;
    });
    scene.ready.then(fit);
  }

  const scoreboard = document.querySelector('.scoreboard-fireworks');
  if (scoreboard) shells(scoreboard, SCOREBOARD_SHOW, 0, window.storyTheme.drawScoreboardReflections);

  // The rivalry's photo, for the light built below and for the picture season.js bakes of the scene: read and decoded
  // once for both, into a bitmap, off the page's thread where the browser can. An <img> drawn to a canvas is decoded
  // on the page's thread as it draws (its decode() does not carry over), and a photo this size held up the chapter
  // before for as long as that takes.
  const urlOf = css => css.match(/url\(["']?(.*?)["']?\)/)?.[1];
  const photos = new Map();
  function photoOf(url) {
    if (photos.has(url)) return photos.get(url);
    // The <img> comes first, onto the copy the page already holds: once the file is fetched the browser forgets that
    // copy, and a picture asked for after it goes back to the site, which a dropped connection never answers
    const image = new Image();
    image.src = url;
    // The file is asked for once the <img> has it, so the two never download side by side, and comes from the
    // browser's cache where the site lets it keep one, with no trip to ask if it is current
    const bitmap = window.createImageBitmap ? new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
    }).then(() => fetch(url, { cache:'force-cache' }))
      .then(response => response.ok ? response.blob() : Promise.reject(new Error(response.statusText)))
      .then(file => createImageBitmap(file)) : Promise.reject(new Error('No bitmaps'));
    // Read ahead, it can fail before anything waits for it, and then fails quietly
    bitmap.catch(() => {});
    const photo = { bitmap, picture:() => image.decode().then(() => image) };
    photos.set(url, photo);
    return photo;
  }
  // The decoded photo is held only around the rivalry chapter: let go as it is hidden (below), with its light.
  function forgetPhotos() {
    for (const photo of photos.values()) photo.bitmap.then(bitmap => bitmap.close(), () => {});
    photos.clear();
  }
  // The bitmap, or, where it fails or is slow to come (a slow or dropped connection), the <img> as before, decoded on
  // the page's thread as it is drawn: the light and the baked scene wait no more than a second, from the first ask
  window.rivalryPhoto = url => {
    if (!url) return Promise.reject(new Error('No picture'));
    const photo = photoOf(url);
    photo.late ??= new Promise((resolve, reject) => setTimeout(reject, 1000));
    return Promise.race([photo.bitmap, photo.late]).catch(photo.picture);
  };

  // Build the light each shell casts once. The field scatters it, the curved helmet
  // edges catch it sharply, and the foreground lettering picks up a softer rim.
  function rivalryReflections(canvas, repeat) {
    const light = canvas?.getContext('2d');
    if (!light) return;
    const scene = canvas.parentElement;
    const ground = scene.querySelector('.rivalry-shadows').getContext('2d');
    const layout = scene.parentElement.querySelector('.rivalry-layout');
    const layer = (height = canvas.height) => {
      const image = document.createElement('canvas');
      image.width = canvas.width;
      image.height = height;
      return image.getContext('2d');
    };
    // The helmet masks stay pictures, unlike the photo: a bitmap shrunk this much is sampled a little differently
    // along their sharp rims
    function loadImage(css) {
      const url = urlOf(css);
      if (!url) return Promise.resolve(null);
      const image = new Image();
      image.src = url;
      return image.decode().then(() => image, () => null);
    }
    const shells = [...scene.querySelectorAll('.rivalry-shell')];
    // The light falls only on the field, from FIELD of the scene's height down, and on the helmets: this canvas and
    // the light built for each shell cover just that band. full is the scene's height and top the band's, in the
    // light's pixels.
    const FIELD = .46;
    let photo, masks = [], boxes = [], field, full = 0, top = 0, lastFrame = -1;
    // The part of a helmet's mask that shows anything, a little generous, in the light's pixels, with a scratch
    // layer that size for working out its light: the helmets fill a small part of the scene
    function box(mask, w, h) {
      const probe = document.createElement('canvas').getContext('2d', { willReadFrequently:true });
      probe.canvas.width = 48;
      probe.canvas.height = 72;
      probe.drawImage(mask,0,0,48,72);
      const alpha = probe.getImageData(0,0,48,72).data;
      let left = 48, upper = 72, right = -1, lower = -1;
      for (let i=0; i<48*72; i++) {
        if (!alpha[i*4+3]) continue;
        const x = i%48, y = Math.floor(i/48);
        left = Math.min(left,x); right = Math.max(right,x); upper = Math.min(upper,y); lower = Math.max(lower,y);
      }
      if (right < 0) return null;
      const x = Math.floor(Math.max(0,left-2)/48*w), y = Math.floor(Math.max(0,upper-2)/72*h);
      const width = Math.ceil(Math.min(48,right+3)/48*w)-x, height = Math.ceil(Math.min(72,lower+3)/72*h)-y;
      const scratch = document.createElement('canvas').getContext('2d');
      scratch.canvas.width = width;
      scratch.canvas.height = height;
      return { x, y, width, height, scratch };
    }
    const maps = new Map();
    function fit() {
      if (!scene.clientWidth || !scene.clientHeight) return;
      const w = canvas.width = Math.min(window.storyPerf.pick(384,256),scene.clientWidth);
      full = Math.round(w * scene.clientHeight / scene.clientWidth);
      boxes = masks.map(mask => mask && box(mask,w,full));
      top = Math.min(Math.floor(full*FIELD),...boxes.map(b => b ? b.y : full));
      const h = canvas.height = full-top;
      canvas.style.height = h/full*100+'%';
      if (ground) {
        ground.canvas.width = w;
        ground.canvas.height = Math.round(full*.25);
      }
      field = layer();
      // Shrunk this far, a bitmap is sampled the way the <img> was only at 'medium', which leaves an <img> as it was
      field.imageSmoothingQuality = 'medium';
      // The stadium lights, yard stripe and grass blades return more light than the
      // shadows between them. Sample the plate only when the scene size changes.
      if (photo) field.drawImage(photo,0,-top,w,full);
      const pixels = field.getImageData(0,0,w,h);
      for (let i=0; i<pixels.data.length; i+=4) {
        const y = (Math.floor(i/4/w)+top)/full;
        const luminance = (.21*pixels.data[i]+.72*pixels.data[i+1]+.07*pixels.data[i+2])/255;
        const surface = Math.min(1,Math.max(0,(y-FIELD)/.09));
        pixels.data[i+3] = 255*surface*(.09+.75*Math.sqrt(luminance));
      }
      field.putImageData(pixels,0,0);
      field.globalCompositeOperation = 'destination-out';
      for (const mask of masks) if (mask) field.drawImage(mask,0,-top,w,full);
      maps.clear();
      building = null;
      lastFrame = -1;
      bakeAhead();
    }
    // The field's pixel map is only used in the rivalry chapter. Preparing it while the
    // scoreboard opens competes with the first shells, especially on a direct chapter link.
    // The slowest phones leave the light out (goDark) and never come back up a level: they skip it all.
    // The pictures are looked up once the chapter change has been drawn: asked for during it, their styles had the
    // browser work out the whole story's style and layout there and then.
    const chapter = scene.closest('.slide'), frame = chapter.closest('.frame');
    const resize = new ResizeObserver(fit);
    let generation = 0;
    function prepare({detail}) {
      if (detail !== chapter || window.storyPerf.low) return;
      const version = ++generation;
      requestAnimationFrame(() => {
        if (version !== generation || !chapter.classList.contains('active')) return;
        Promise.all([window.rivalryPhoto(urlOf(getComputedStyle(scene).backgroundImage)).catch(() => null),
          ...shells.map(el => loadImage(getComputedStyle(el).maskImage))]).then(images => {
          if (version !== generation || !chapter.classList.contains('active')) return;
          [photo,...masks] = images;
          resize.observe(scene);
        });
      });
    }
    frame.addEventListener('slideenter', prepare);
    chapter.addEventListener('slidehidden', () => {
      if (chapter.classList.contains('active')) return;
      generation++;
      resize.disconnect();
      if (window.cancelIdleCallback) cancelIdleCallback(baking);
      else clearTimeout(baking);
      baking = 0;
      for (const map of maps.values()) {
        for (const plate of [map.flash, map.tint, map.shadow]) plate.width = plate.height = 0;
      }
      for (const plate of [canvas, ground?.canvas, field?.canvas, ...boxes.map(box => box?.scratch.canvas)]) {
        if (plate) plate.width = plate.height = 0;
      }
      maps.clear();
      building = field = photo = null;
      masks = boxes = [];
      lastFrame = -1;
      // The photo's bitmap goes too (season.js is done with it as well): it is read ahead again on the way back.
      forgetPhotos();
      frame.addEventListener('slideenter', readPhoto);
    });
    // The photo is read a chapter earlier still, at every level (season.js bakes the scene at each), so that its
    // bitmap is ready when the chapter builds the light and the scene, however soon the viewer moves on: it is made
    // off the page's thread, but each of its steps waits its turn behind the busy entrance of the chapter before.
    const ahead = [chapter, chapter.previousElementSibling, chapter.previousElementSibling?.previousElementSibling];
    function readPhoto({detail}) {
      if (!detail || !ahead.includes(detail)) return;
      frame.removeEventListener('slideenter', readPhoto);
      requestAnimationFrame(() => setTimeout(() => {
        const url = urlOf(getComputedStyle(scene).backgroundImage);
        if (url) photoOf(url);
      }));
    }
    frame.addEventListener('slideenter', readPhoto);
    readPhoto({detail:frame.querySelector('.slide.active')});

    // A shell's light, in steps, so that built while the phone is idle none holds up a frame for long. The last
    // step leaves it in maps.
    function bake(burst, glow) {
      const w=canvas.width, h=full, map=layer();
      const shadow=layer(Math.round(h*.25));
      const groundTop=h-shadow.canvas.height, contact=.774*h;
      return [() => {
        // Long pool from the stands toward the viewer. The material mask keeps the
        // stripe, stands, and individual blades visible through the colored spill.
        const spread=(.55+burst.size*.48)*w;
        map.drawImage(glow,burst.x*w-spread,-.02*h-top,spread*2,1.55*h);
        map.globalCompositeOperation='destination-in';
        map.drawImage(field.canvas,0,0);
        map.globalCompositeOperation='lighter';
      }, ...masks.map((mask,i) => () => {
        const part=boxes[i];
        if (!mask || !part) return;
        const cx=i===0?.195:.804;
        // The fireworks are beyond the far stands. Their screen bearing dominates
        // the direction; the two nearby domes add a small amount of parallax.
        const bearing=(burst.x-.5)-(cx-.5)*.2;
        const length=Math.hypot(bearing,.32-burst.y);
        const nx=bearing/length, ny=(burst.y-.32)/length;
        const near=1/(1+((burst.x-cx)/.55)**2);
        // Project the shell silhouette from its contact with the turf, away from
        // the burst and toward the camera. A higher light makes a shorter shadow.
        const shear=.93*nx*w/h, depth=.39+.19*ny;
        const cast=[1,0,shear,-depth,-shear*contact,contact-groundTop+depth*contact];
        shadow.globalAlpha=.55+.45*near;
        if ('filter' in shadow) {
          shadow.setTransform(...cast);
          shadow.filter='blur('+Math.max(1.5,w*.009)+'px)';
          shadow.drawImage(mask,0,0,w,h);
        } else {
          // Safari before 18 has no canvas filters: the shadow is cast a quarter the size each way and stretched
          // back, which softens it about as much
          const soft=document.createElement('canvas').getContext('2d');
          soft.canvas.width=Math.ceil(w/4);
          soft.canvas.height=Math.ceil(shadow.canvas.height/4);
          soft.scale(.25,.25);
          soft.transform(...cast);
          soft.drawImage(mask,0,0,w,h);
          shadow.resetTransform();
          shadow.drawImage(soft.canvas,0,0,w,shadow.canvas.height);
        }
        // The helmet's edge facing the burst, then the glint on its crown, each worked out on the helmet's own scratch
        const {x:left,y:upper,width,height,scratch}=part;
        scratch.globalCompositeOperation='source-over';
        scratch.clearRect(0,0,width,height);
        scratch.drawImage(mask,-left,-upper,w,h);
        scratch.globalCompositeOperation='destination-out';
        scratch.drawImage(mask,-left-nx*.018*w,-upper-ny*.018*w,w,h);
        map.globalAlpha=.7*near;
        map.drawImage(scratch.canvas,left,upper-top);
        const x=(cx+.147*nx)*w, y=(.655+.107*ny)*h;
        scratch.globalCompositeOperation='source-over';
        scratch.clearRect(0,0,width,height);
        scratch.drawImage(glow,x-.12*w-left,y-.066*h-upper,.24*w,.132*h);
        scratch.globalCompositeOperation='destination-in';
        scratch.drawImage(mask,-left,-upper,w,h);
        map.globalAlpha=near;
        map.drawImage(scratch.canvas,left,upper-top);
      }), () => {
        shadow.resetTransform();
        shadow.filter='none';
        shadow.globalAlpha=1;
        const fade=shadow.createLinearGradient(0,contact-groundTop,0,contact-groundTop+.105*h);
        fade.addColorStop(0,'#111824');
        fade.addColorStop(.55,'#111824be');
        fade.addColorStop(1,'#11182400');
        shadow.globalCompositeOperation='source-in';
        shadow.fillStyle=fade;
        shadow.fillRect(0,0,w,shadow.canvas.height);
        map.globalAlpha=1;
        map.globalCompositeOperation='destination-out';
        map.drawImage(shadow.canvas,0,groundTop-top);
        map.globalCompositeOperation='source-in';
        map.fillStyle='rgb(255,246,232)';
        map.fillRect(0,0,w,map.canvas.height);
        const tint=layer();
        tint.drawImage(map.canvas,0,0);
        tint.globalCompositeOperation='source-in';
        tint.fillStyle='rgb('+burst.layers[0].color+')';
        tint.fillRect(0,0,w,tint.canvas.height);
        maps.set(burst,{flash:map.canvas,tint:tint.canvas,shadow:shadow.canvas,rgb:burst.layers[0].color.split(',').map(Number)});
      }];
    }

    // Each shell's light is built ahead, a step at a time when the phone is idle, as soon as the field is ready (on
    // the chapter before), rather than as the shell breaks. Without motion there are no shells to light it.
    let baking=0, show=null, building=null;
    // Read on every frame the light draws, so kept for those reads alone: a query read that often can take in a change
    // before the browser's own check, and a listener on it then never hears of it.
    const motion=matchMedia('(prefers-reduced-motion: no-preference)');
    function bakeAhead() {
      if (!chapter.classList.contains('active') || baking || !show || !field || dark || !motion.matches || maps.size===show.bursts.length) return;
      const work=deadline => {
        baking=0;
        if (!chapter.classList.contains('active') || !field || dark || !motion.matches) return;
        const start=performance.now();
        do {
          if (!building) {
            const next=show.bursts.find(burst => !maps.has(burst));
            if (!next) return;
            building={ burst:next, steps:bake(next,show.whiteGlow) };
          }
          building.steps.shift()();
          if (!building.steps.length) building=null;
        } while (performance.now()-start < 3 && deadline?.timeRemaining() > 4);
        bakeAhead();
      };
      baking=window.requestIdleCallback ? requestIdleCallback(work,{timeout:80}) : setTimeout(work,20);
    }
    // The rim on the lettering is set only when it changes: each change restyles everything under the layout.
    // Below the top level football.css leaves the rim off, and it is left transparent here.
    const rims=['',''];
    let lastRimFrame=-1;
    function rim(i, color) {
      if (rims[i]===color) return;
      rims[i]=color;
      layout.style.setProperty(i===0?'--burst-left':'--burst-right',color);
    }
    // The slowest phones leave the field, the helmets and the lettering unlit: the glints are decoration
    let dark=false;
    function goDark(on) {
      if (on===dark) return;
      dark=on;
      for (const surface of [canvas,ground?.canvas]) if (surface) surface.style.visibility=on ? 'hidden' : '';
      if (!on) return;
      light.clearRect(0,0,canvas.width,canvas.height);
      if (ground) ground.clearRect(0,0,ground.canvas.width,ground.canvas.height);
      rim(0,'transparent');
      rim(1,'transparent');
      lastFrame=-1;
    }

    function reflect(clock, bursts) {
      goDark(window.storyPerf.low);
      const frame=Math.floor(clock*30);
      if (!field || dark || frame===lastFrame) return;
      lastFrame=frame;
      bakeAhead();
      light.clearRect(0,0,canvas.width,canvas.height);
      if (ground) ground.clearRect(0,0,ground.canvas.width,ground.canvas.height);
      light.globalCompositeOperation='lighter';
      // The very soft rim on the lettering can change less often than the ground light or the sparks.
      const rimFrame=Math.floor(clock*15);
      const sides=window.storyPerf.high && rimFrame!==lastRimFrame ? [[0,0,0,0],[0,0,0,0]] : null;
      lastRimFrame=rimFrame;
      if (!window.storyPerf.high) {
        rim(0,'transparent');
        rim(1,'transparent');
      }
      for (const burst of bursts) {
        const elapsed=clock-burst.time;
        const age=elapsed<0 ? elapsed : elapsed%repeat;
        if (age<0 || age>=burst.kind.life) continue;
        const map=maps.get(burst);
        if (!map) continue;
        const {flash,tint,shadow,rgb}=map;
        const embers=(1-age/burst.kind.life)**2, ignition=Math.exp(-age*9);
        const color=.19*embers, white=.08*ignition;
        if (ground) {
          ground.globalAlpha=.24*embers+.17*ignition;
          ground.drawImage(shadow,0,0);
        }
        light.globalAlpha=color;
        light.drawImage(tint,0,0);
        light.globalAlpha=white;
        light.drawImage(flash,0,0);
        if (!sides) continue;
        for (const [side,mix] of sides.entries()) {
          const falloff=1/(1+((side-burst.x)/.4)**2);
          for (let c=0;c<3;c++) mix[c]+=falloff*(color*rgb[c]+white*255);
          mix[3]+=falloff*(color+white);
        }
      }
      light.globalAlpha=1;
      sides?.forEach(([r,g,b,power],i) => {
        rim(i,power ? 'rgba('+[r,g,b].map(v=>Math.round(v/power)).join(',')+','+Math.min(.95,power).toFixed(2)+')' : 'transparent');
      });
    }
    // The show's shells, from the start, so their light can be built before the chapter
    reflect.ahead=(bursts, whiteGlow) => {
      show={ bursts, whiteGlow };
      bakeAhead();
    };
    return reflect;
  }

  const RIVALRY_REPEAT = 7.5;
  const rivalry = document.querySelector('.rivalry-fireworks');
  if (rivalry) shells(rivalry, RIVALRY_SHOW, RIVALRY_REPEAT, rivalryReflections(document.querySelector('.rivalry-glints'), RIVALRY_REPEAT));
})();
