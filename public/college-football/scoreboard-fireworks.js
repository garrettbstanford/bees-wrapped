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
    const scene = window.createStadiumFireworks(canvas, show, {
      colors:window.footballSeason.colors.fireworks, repeat, reflect,
      distant:canvas.classList.contains('rivalry-fireworks'),
    });
    if (!scene) return;
    const playCue = ({effect, pan, strength}) => window.sound?.effect(effect, canvas, {pan, strength});
    const chapter = canvas.closest('.slide');
    scene.resize();
    const repaint = window.storyTheme.animateScene(chapter, (clock, before) => {
      scene.paint(clock, before, playCue);
    }, scene.end);
    new ResizeObserver(() => { scene.resize(); repaint(); }).observe(canvas);
    scene.ready.then(repaint);
    const motion = matchMedia('(prefers-reduced-motion: no-preference)');
    chapter.closest('.frame').addEventListener('slideenter', function warmBeforeEntry({detail}) {
      if (detail !== chapter.previousElementSibling || !motion.matches) return;
      scene.ready.then(() => {
        const warm = () => {
          if (!detail.classList.contains('active') || document.hidden || !motion.matches) return;
          scene.warm();
          chapter.closest('.frame').removeEventListener('slideenter', warmBeforeEntry);
        };
        setTimeout(() => {
          if (window.requestIdleCallback) window.requestIdleCallback(warm, { timeout:250 });
          else requestAnimationFrame(warm);
        }, 650);
      });
    });
  }

  const scoreboard = document.querySelector('.scoreboard-fireworks');
  if (scoreboard) shells(scoreboard, SCOREBOARD_SHOW, 0, window.storyTheme.drawScoreboardReflections);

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
    function loadImage(css) {
      const url = css.match(/url\(["']?(.*?)["']?\)/)?.[1];
      if (!url) return Promise.resolve(null);
      const image = new Image();
      image.src = url;
      return image.decode().then(() => image, () => null);
    }
    const shells = [...scene.querySelectorAll('.rivalry-shell')];
    let photo, masks = [], field, lastFrame = -1;
    const maps = new Map();
    function fit() {
      if (!scene.clientWidth || !scene.clientHeight) return;
      canvas.width = Math.min(384,scene.clientWidth);
      canvas.height = Math.round(canvas.width * scene.clientHeight / scene.clientWidth);
      const w = canvas.width, h = canvas.height;
      if (ground) {
        ground.canvas.width = w;
        ground.canvas.height = Math.round(h*.25);
      }
      field = layer();
      // The stadium lights, yard stripe and grass blades return more light than the
      // shadows between them. Sample the plate only when the scene size changes.
      if (photo) field.drawImage(photo,0,0,w,h);
      const pixels = field.getImageData(0,0,w,h);
      for (let i=0; i<pixels.data.length; i+=4) {
        const y = Math.floor(i/4/w)/h;
        const luminance = (.21*pixels.data[i]+.72*pixels.data[i+1]+.07*pixels.data[i+2])/255;
        const surface = Math.min(1,Math.max(0,(y-.46)/.09));
        pixels.data[i+3] = 255*surface*(.09+.75*Math.sqrt(luminance));
      }
      field.putImageData(pixels,0,0);
      field.globalCompositeOperation = 'destination-out';
      for (const mask of masks) if (mask) field.drawImage(mask,0,0,w,h);
      maps.clear();
      lastFrame = -1;
    }
    // The field's pixel map is only used in the rivalry chapter. Preparing it while the
    // scoreboard opens competes with the first shells, especially on a direct chapter link.
    const chapter = scene.closest('.slide'), frame = chapter.closest('.frame');
    function prepare({detail}) {
      if (detail !== chapter && detail !== chapter.previousElementSibling) return;
      frame.removeEventListener('slideenter', prepare);
      Promise.all([loadImage(getComputedStyle(scene).backgroundImage),
        ...shells.map(el => loadImage(getComputedStyle(el).maskImage))]).then(images => {
        [photo,...masks] = images;
        new ResizeObserver(fit).observe(scene);
      });
    }
    frame.addEventListener('slideenter', prepare);
    prepare({detail:frame.querySelector('.slide.active')});

    function bake(burst, glow) {
      const w=canvas.width, h=canvas.height, map=layer();
      const shadow=layer(Math.round(h*.25));
      const groundTop=h-shadow.canvas.height, contact=.774*h;
      // Long pool from the stands toward the viewer. The material mask keeps the
      // stripe, stands, and individual blades visible through the colored spill.
      const spread=(.55+burst.size*.48)*w;
      map.drawImage(glow,burst.x*w-spread,-.02*h,spread*2,1.55*h);
      map.globalCompositeOperation='destination-in';
      map.drawImage(field.canvas,0,0);
      map.globalCompositeOperation='lighter';
      masks.forEach((mask,i) => {
        if (!mask) return;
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
        const rim=layer();
        rim.drawImage(mask,0,0,w,h);
        rim.globalCompositeOperation='destination-out';
        rim.drawImage(mask,-nx*.018*w,-ny*.018*w,w,h);
        const glint=layer();
        const x=(cx+.147*nx)*w, y=(.655+.107*ny)*h;
        glint.drawImage(glow,x-.12*w,y-.066*h,.24*w,.132*h);
        glint.globalCompositeOperation='destination-in';
        glint.drawImage(mask,0,0,w,h);
        map.globalAlpha=.7*near;
        map.drawImage(rim.canvas,0,0);
        map.globalAlpha=near;
        map.drawImage(glint.canvas,0,0);
      });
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
      map.drawImage(shadow.canvas,0,groundTop);
      map.globalCompositeOperation='source-in';
      map.fillStyle='rgb(255,246,232)';
      map.fillRect(0,0,w,h);
      const tint=layer();
      tint.drawImage(map.canvas,0,0);
      tint.globalCompositeOperation='source-in';
      tint.fillStyle='rgb('+burst.layers[0].color+')';
      tint.fillRect(0,0,w,h);
      return {flash:map.canvas,tint:tint.canvas,shadow:shadow.canvas,rgb:burst.layers[0].color.split(',').map(Number)};
    }

    // Each shell's light is built ahead, one at a time when the phone is idle, rather than as the shell breaks
    let baking=0;
    function bakeAhead(bursts, whiteGlow) {
      const next=bursts.find(burst => !maps.has(burst));
      if (baking || !next) return;
      const work=() => {
        baking=0;
        if (field && !maps.has(next)) maps.set(next,bake(next,whiteGlow));
        bakeAhead(bursts,whiteGlow);
      };
      baking=window.requestIdleCallback ? requestIdleCallback(work,{timeout:2000}) : setTimeout(work,100);
    }
    // The rim on the lettering is set only when it changes: each change restyles everything under the layout
    const rims=['',''];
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

    return (clock, bursts, whiteGlow) => {
      goDark(window.storyPerf.low);
      const frame=Math.floor(clock*30);
      if (!field || dark || frame===lastFrame) return;
      lastFrame=frame;
      bakeAhead(bursts,whiteGlow);
      light.clearRect(0,0,canvas.width,canvas.height);
      if (ground) ground.clearRect(0,0,ground.canvas.width,ground.canvas.height);
      light.globalCompositeOperation='lighter';
      const sides=[[0,0,0,0],[0,0,0,0]];
      for (const burst of bursts) {
        const elapsed=clock-burst.time;
        const age=elapsed<0 ? elapsed : elapsed%repeat;
        if (age<0 || age>=burst.kind.life) continue;
        if (!maps.has(burst)) maps.set(burst,bake(burst,whiteGlow));
        const {flash,tint,shadow,rgb}=maps.get(burst);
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
        for (const [side,mix] of sides.entries()) {
          const falloff=1/(1+((side-burst.x)/.4)**2);
          for (let c=0;c<3;c++) mix[c]+=falloff*(color*rgb[c]+white*255);
          mix[3]+=falloff*(color+white);
        }
      }
      light.globalAlpha=1;
      sides.forEach(([r,g,b,power],i) => {
        rim(i,power ? 'rgba('+[r,g,b].map(v=>Math.round(v/power)).join(',')+','+Math.min(.95,power).toFixed(2)+')' : 'transparent');
      });
    };
  }

  const RIVALRY_REPEAT = 7.5;
  const rivalry = document.querySelector('.rivalry-fireworks');
  if (rivalry) shells(rivalry, RIVALRY_SHOW, RIVALRY_REPEAT, rivalryReflections(document.querySelector('.rivalry-glints'), RIVALRY_REPEAT));
})();
