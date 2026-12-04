(() => {
  const frame = document.querySelector('.football');
  const slide = frame.querySelector('.kickoff');
  const canvas = slide.querySelector('.kickoff-scene');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return;

  const vertex = `
    attribute vec2 corner;
    void main() { gl_Position = vec4(corner, 0.0, 1.0); }
  `;

  const fragment = `
    precision highp float;
    uniform vec2 size;
    uniform float time;
    uniform float drawBall;
    uniform float breakPass;
    uniform float motion;
    uniform float away;   // 0 in play, 1 out of frame: see LEAVE below
    uniform sampler2D emblem;
    const float PI = 3.14159265;
    const vec3 CAMERA = vec3(0.0, .31, 0.0);

    float hash(vec2 p) {
      vec3 q = fract(vec3(p.xyx) * .1031);
      q += dot(q, q.yzx + 33.33);
      return fract((q.x + q.y) * q.z);
    }

    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f*f*(3.0 - 2.0*f);
      return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
                 mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
    }

    vec4 over(vec4 front, vec4 back) {
      float alpha = front.a + back.a*(1.0-front.a);
      vec3 rgb = (front.rgb*front.a + back.rgb*back.a*(1.0-front.a)) / max(alpha,.0001);
      return vec4(rgb,alpha);
    }

    vec4 ballShadow(vec3 ray, vec3 ball) {
      if (ray.y >= -.0001) return vec4(0.0);
      vec3 floorPoint = CAMERA - ray*(CAMERA.y/ray.y);
      vec2 under = (floorPoint.xz - ball.xz) / vec2(.61,.47);
      return vec4(.012,.023,.011,.48*drawBall*exp(-dot(under,under)));
    }

    // The profile follows the lens of two intersecting spheres, but sqrt(x² + WAIST) stands in for |x|
    // so the waist rounds over instead of creasing where the spheres would meet. Stretched along the lace axis.
    const float WAIST = .0676, SHOULDER = .34, REACH = 1.8858;

    vec2 sphere(vec3 origin, vec3 ray, float radius) {
      float a = dot(ray, ray), b = dot(origin, ray);
      float disc = b*b - a*(dot(origin,origin) - radius*radius);
      if (disc < 0.0) return vec2(1.0,-1.0);
      float root = sqrt(disc);
      return (-b + vec2(-root,root)) / a;
    }

    // The ball is convex, so Newton steps taken from outside walk onto its surface without overshooting.
    // side is 1 walking in from the near side, -1 walking back from the far side.
    float surface(vec3 origin, vec3 ray, float t, float side) {
      for (int i = 0; i < 8; i++) {
        vec3 p = origin + t*ray;
        float waist = sqrt(p.x*p.x + WAIST);
        float girth = waist + SHOULDER;
        float slope = dot(p.yz,ray.yz) + girth*p.x/waist*ray.x;
        if (slope*side >= 0.0) return side*1e4;
        t -= .5*(dot(p.yz,p.yz) + girth*girth - REACH) / slope;
      }
      return t;
    }

    vec3 leather(vec3 hit, vec3 normal, vec3 axis, vec3 ray, float spin) {
      float angle = mod(atan(hit.y, hit.z) - spin + PI, 2.0*PI) - PI;
      float around = abs(angle);
      vec2 grain = vec2(hit.x * 94.0, angle * 37.0);
      grain.x += .5 * mod(floor(grain.y), 2.0);
      vec2 patch = floor(grain);
      float seed = hash(patch);
      vec2 offset = vec2(seed, hash(patch + 17.1)) - .5;
      vec2 cell = fract(grain) - .5 - .48*offset;
      float cellRadius = length(cell);
      float pebble = 1.0 - smoothstep(.075, .46, cellRadius);
      float wear = .66*noise(vec2(hit.x*9.0,angle*6.1)) + .34*noise(grain*.41);
      float hide = .18 + .27*pebble + .17*seed + .38*wear;
      vec3 albedo = mix(vec3(.13,.049,.034), vec3(.47,.233,.155), hide);
      float x = abs(hit.x);
      float paintEdge = x + .004*(wear-.5) + .003*(seed-.5);
      float stripe = smoothstep(.55,.567,paintEdge) * (1.0 - smoothstep(.696,.708,paintEdge));
      albedo = mix(albedo, vec3(.74,.69,.60) * (.82 + .10*seed + .08*pebble), stripe);
      float seam = abs(sin(2.0*angle));
      albedo *= 1.0 - .56 * (1.0 - smoothstep(.004,.028,seam));
      albedo += vec3(.040,.021,.012) * exp(-abs(seam-.039)*85.0);

      // The emblem is printed twice, half a turn apart about the long axis. The ball only rolls about that
      // axis, so the second print is the first turned with it, and each reads upright as it rolls into view.
      float print = mod(angle - .64 + .5*PI, PI) - .5*PI;
      vec2 ink = vec2(.5 + hit.x/.69, .5 + print/.66);
      if (all(greaterThan(ink, vec2(0.0))) && all(lessThan(ink, vec2(1.0)))) {
        vec4 mark = texture2D(emblem, ink);
        albedo = mix(albedo, mark.rgb * (.65 + .14*pebble + .13*wear), mark.a);
      }

      // The lace panel is recessed at its seam; each cord bows over the ridge and vanishes into an eyelet.
      float panel = length(vec2(pow(x/.371,3.0), pow(around/.29,2.0)));
      albedo *= 1.0 - .45*exp(-abs(panel-1.0)*39.0);
      albedo += vec3(.037,.023,.013)*exp(-abs(panel-.943)*43.0);

      float laceX = (fract((hit.x + .016 + .028*angle + .41*angle*angle)*13.0) - .5) / 13.0;
      float laceLength = 1.0 - smoothstep(.248,.28,x);
      vec2 eye = vec2(laceX/.019, (around-.184)/.042);
      float eyelet = (1.0 - smoothstep(.47,1.16,length(eye))) * laceLength;
      float laceEdge = length(vec2(laceX/.012, pow(around/.19, 3.0)));
      float stitch = (1.0 - smoothstep(.80,1.08,laceEdge)) * laceLength;
      float spine = (1.0 - smoothstep(.023,.053,around)) * (1.0 - smoothstep(.277,.317,x));
      float contact = (1.0 - smoothstep(.44,1.50,length(vec2((laceX-.008)/.016,(angle+.028)/.22)))) * laceLength;
      albedo *= 1.0 - max(eyelet*.79,contact*.50);
      float weave = .5 + .5*sin(hit.x*510.0 + abs(fract(angle*32.0)-.5)*5.8);
      float fibres = .81 + .10*noise(vec2(hit.x*320.0,angle*130.0)) + .09*weave;
      float laceLight = .56 + .44 * (1.0 - smoothstep(.07,1.0,length(vec2((laceX+.004)/.016, pow(around/.215,3.0)))));
      vec3 cotton = vec3(.94,.88,.77) * fibres;
      albedo = mix(albedo, cotton * (.84 + .12*sin(angle*59.0)), spine);
      albedo = mix(albedo, cotton * laceLight, stitch);

      vec3 across = normalize(cross(normal,axis));
      vec3 along = cross(across,normal);
      float slope = smoothstep(.09,.23,cellRadius) * (1.0 - smoothstep(.24,.51,cellRadius));
      normal = normalize(normal + (cell.x*along + cell.y*across) * slope*.83);
      normal = normalize(normal + along*clamp(laceX/.014,-1.0,1.0)*stitch*.72);
      vec3 key = normalize(vec3(-.69,.63,-.27));
      vec3 fill = normalize(vec3(.72,.57,-.18));
      float lit = max(dot(normal,key),0.0);
      float view = max(dot(normal,-ray),0.0);
      float fillLight = max(dot(normal,fill),0.0);
      float edge = (lit+fillLight) * pow(1.0 - view, 2.6);
      float gloss = max(dot(normal,normalize(key-ray)),0.0);
      float glossFill = max(dot(normal,normalize(fill-ray)),0.0);
      float reflection = .16*pow(gloss,15.0) + .10*pow(gloss,64.0) + .12*pow(glossFill,32.0);
      float bounce = max(dot(normal,normalize(vec3(.3,-.5,-.7))),0.0);
      return albedo * (vec3(.15) + bounce*vec3(.07,.14,.064) + 1.17*lit + .36*fillLight)
           + vec3(.79,.87,1.0) * (.19*edge + reflection*(.27+.73*pebble)) * (1.0 - .76*max(stitch,spine));
    }

    vec4 passBall(vec3 ray, vec3 ball, float p) {
      float settle = p*(2.0-p);
      float yaw = mix(.79,.33,settle);
      float pitch = mix(-.20,.16,settle);
      float c = cos(yaw), s = sin(yaw), cp = cos(pitch), sp = sin(pitch);
      vec3 axis = vec3(c*cp, sp, -s*cp);
      vec3 up = vec3(-c*sp, cp, s*sp);
      vec3 side = vec3(s, 0.0, c);
      vec3 stretch = vec3(.385, .178, .178);
      vec3 relative = CAMERA - ball;
      vec3 origin = vec3(dot(relative,axis), dot(relative,up), dot(relative,side)) / stretch;
      vec3 direction = vec3(dot(ray,axis), dot(ray,up), dot(ray,side)) / stretch;
      vec2 bounds = sphere(origin, direction, 1.24);
      if (bounds.y <= 0.0) return vec4(0.0);
      float distance = surface(origin, direction, max(bounds.x, 0.0), 1.0);
      float thickness = surface(origin, direction, bounds.y, -1.0) - distance;
      if (distance <= 0.0 || thickness <= 0.0) return vec4(0.0);
      vec3 hit = origin + distance * direction;
      vec3 n = vec3(hit.x*(1.0 + SHOULDER/sqrt(hit.x*hit.x + WAIST)), hit.y, hit.z) / stretch;
      vec3 normal = normalize(n.x*axis + n.y*up + n.z*side);
      float idle = max(time-1.35,0.0);
      float spin = 2.76 - settle * 4.0 * PI - .27*motion*(idle - .24*(1.0-exp(-idle/.24))) - 2.4*away;
      float alpha = smoothstep(0.0,.048,thickness) * (1.0 - .65*smoothstep(2.2,6.0,distance));
      return vec4(leather(hit,normal,axis,ray,spin),alpha);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / size * 2.0 - 1.0;
      vec3 ray = normalize(vec3(uv.x * size.x/size.y * .55, uv.y*.55 + .047, 1.0));
      // The pass is thrown at 0.05s and lands at 1.35s: keep the title cues in index.html and .pigskin's --sd in step.
      float p = clamp((time - .05) / 1.3, 0.0, 1.0);
      float approach = 1.0 - pow(1.0-p, 2.65);
      float depth = 1.90 / clamp(size.x/size.y/.49, .76, 1.85);
      vec3 center = vec3(0.0, CAMERA.y + depth * .232, depth);
      // Leaving, the pass carries on the way it came in, to the right and forward past the camera, spinning
      // up again, and coming back it retraces that. Its shadow slides along the grass under it.
      vec3 thrown = vec3(-2.04,.51,5.4);
      vec3 ball = mix(thrown, center, approach);
      if (breakPass > .5) {
        // Project the throw from the lower left through the title, ending at the regular kickoff pose.
        vec2 screen = mix(vec2(-.21,.80), vec2(.5,.5-(.232-.047)/1.1), approach);
        ball.z = mix(depth * 2.3, depth, approach);
        ball.xy = CAMERA.xy + vec2((2.0*screen.x-1.0)*size.x/size.y*.55, (.5-screen.y)*1.1+.047)*ball.z;
      }
      ball += away * .6 * (center - thrown);
      vec4 color = ballShadow(ray, ball);
      if (drawBall > 0.0) color = over(passBall(ray, ball, p), color);
      gl_FragColor = color;
    }
  `;

  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return;
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;

  gl.useProgram(program);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const size = gl.getUniformLocation(program, 'size');
  const clock = gl.getUniformLocation(program, 'time');
  const motion = gl.getUniformLocation(program, 'motion');
  const away = gl.getUniformLocation(program, 'away');
  const breakPass = gl.getUniformLocation(program, 'breakPass');
  gl.uniform1f(gl.getUniformLocation(program, 'drawBall'), window.footballSeason.artwork.football ? 0 : 1);

  const emblem = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, emblem);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'emblem'), 0);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // As the story moves on, the pass carries on out of frame, and coming back to the kickoff it comes back the
  // way it went. out is how far along that path the ball is, from 0 (in play) to 1 (out of frame, about .7 on).
  // Going out takes LEAVE ms, which transitions.css keeps the canvas up for; coming back takes RETURN ms.
  const LEAVE = 450, RETURN = 600, LANDED = 1350;   // LANDED: when the pass lands, on the shader's clock
  let raf = 0, elapsed = 0, last = null, out = 0, heading = 0, wasActive = false;   // heading: 1 out, -1 back
  let impactClock = null;
  const ready = () => (slide.classList.contains('active') || heading > 0) && !frame.matches('.paused,.is-picking') && !document.hidden;

  function draw() {
    const scale = Math.min(devicePixelRatio || 1, 1.4);
    const width = Math.max(1, Math.round(canvas.clientWidth * scale));
    const height = Math.max(1, Math.round(canvas.clientHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(size, width, height);
    gl.uniform1f(motion, reduce.matches ? 0 : 1);
    // While breaking through the title, sample its CSS clock so even a late first frame meets the letters.
    if (impactClock && impactClock.currentTime != null) {
      elapsed = impactClock.currentTime;
      if (elapsed >= LANDED) impactClock = null;
    }
    gl.uniform1f(clock, reduce.matches ? 3.1 : elapsed / 1000);
    gl.uniform1f(away, out * out);   // gathering speed on the way out, settling on the way back
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function animate(time) {
    raf = 0;
    if (!ready() || reduce.matches) return;
    if (last !== null) {
      elapsed += time - last;
      out = Math.min(Math.max(out + heading * (time - last) / (heading > 0 ? LEAVE : RETURN), 0), 1);
    }
    last = time;
    if (heading < 0 && out === 0) heading = 0;
    if (heading > 0 && out === 1) {   // out of frame: nothing left to draw
      heading = 0;
      last = null;
      return;
    }
    draw();
    raf = requestAnimationFrame(animate);
  }

  function update() {
    const active = slide.classList.contains('active');
    if (frame.classList.contains('is-picking')) out = heading = 0;   // a story started over throws a new pass
    if (active && !wasActive) {
      impactClock = slide.querySelector('.numbers-break')?.getAnimations().find(a => a.animationName === 'numbers-pass-clock');
      gl.uniform1f(breakPass, impactClock ? 1 : 0);
      // Back from further on, a ball that went out of frame comes back the way it went, landed.
      // Otherwise a new pass is thrown.
      if (out > 0 && frame.classList.contains('story-back') && !reduce.matches) {
        heading = -1;
        elapsed = Math.max(elapsed, LANDED);
      } else {
        out = heading = elapsed = 0;
      }
    } else if (!active && wasActive) {
      impactClock = null;
      // Only a ball that is in play carries on out of frame
      heading = raf ? 1 : 0;
      if (!raf) out = elapsed = 0;
    }
    wasActive = active;
    if (!ready() || reduce.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = null;
      if (active && !document.hidden && !frame.classList.contains('is-picking') && (reduce.matches || impactClock)) draw();
    } else if (!raf) {
      draw();
      raf = requestAnimationFrame(animate);
    }
  }

  const artwork = window.footballSeason.artwork;
  const markPath = artwork.openingEmblem || artwork.emblem;
  if (markPath && !artwork.football) {
    const mark = new Image();
    mark.addEventListener('load', () => {
      if (gl.isContextLost()) return;
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mark);
      if (slide.classList.contains('active')) draw();
    }, { once: true });
    mark.src = new URL(markPath, document.currentScript.src).href;
  }

  // A move on that is being followed (the sweep, below) places the ball on its way out: off as soon as the move starts,
  // gathering speed less than it does on its own, so it leaves the frame about when the words have faded. Moving on,
  // it carries on from there.
  slide.addEventListener('kickoffsweep', ({ detail: progress }) => {
    if (heading || !slide.classList.contains('active')) return;
    out = progress ** .75;
    if (!raf) draw();
  });

  const observer = new MutationObserver(update);
  const resize = new ResizeObserver(() => {
    if (slide.classList.contains('active')) draw();
  });
  observer.observe(frame, { attributes: true, attributeFilter: ['class'] });
  observer.observe(slide, { attributes: true, attributeFilter: ['class'] });
  resize.observe(canvas);
  reduce.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(raf);
    observer.disconnect();
    resize.disconnect();
    reduce.removeEventListener('change', update);
    document.removeEventListener('visibilitychange', update);
    slide.classList.remove('has-kickoff-scene');
  }, { once: true });
  // Warm the graphics pipeline behind the cover, before the pass has to hit a moving letter.
  gl.viewport(0, 0, 1, 1);
  gl.uniform2f(size, 1, 1);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.flush();
  slide.classList.add('has-kickoff-scene');
  update();
})();

// Carry the fitted title into the stadium, behind the same ball that lands on the kickoff page.
(() => {
  const frame = document.querySelector('.football');
  const kickoff = frame.querySelector('.kickoff');
  window.storyTheme.prepareOpeningHandoff = (card, next) => {
    if (next !== kickoff || !card.matches('.opening-card-numbers')) return;
    const field = frame.getBoundingClientRect();
    const text = card.querySelector('.opening-card-text');
    const copy = text.cloneNode(true);
    const pieces = copy.querySelectorAll('.opening-letter');
    text.querySelectorAll('.opening-letter').forEach((letter, i) => {
      const box = letter.getBoundingClientRect();
      // The tip reaches the BEHIND line first. Measure in frame coordinates to keep the wave on the pass.
      const x = (box.left + box.width / 2 - field.left) / field.width - .23;
      const y = (box.top + box.height / 2 - field.top) / field.height - .56;
      const distance = Math.hypot(x * field.width / field.height, y);
      const angle = Math.atan2(y * field.height, x * field.width) + .24 * Math.sin(i * 3.7);
      const tumble = Math.sin(i * 2.4 + .6);
      const style = pieces[i].style;
      style.setProperty('--hit-at', (.24 + distance * .50 + Math.max(x, 0) * .12) + 's');
      style.setProperty('--throw-x', (Math.cos(angle) * 78 + 10) + 'cqw');
      style.setProperty('--throw-y', (Math.sin(angle) * 58 + tumble * 8) + 'cqh');
      style.setProperty('--twist', (tumble * 115) + 'deg');
      style.setProperty('--turn', (Math.cos(i * 2.1) * 135) + 'deg');
    });
    const layer = document.createElement('div');
    layer.className = 'numbers-break opening-card-numbers';
    layer.setAttribute('aria-hidden', 'true');
    layer.append(copy);
    kickoff.prepend(layer);
    kickoff.classList.add('breaking-numbers');
  };
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail !== kickoff) return;
    kickoff.classList.remove('breaking-numbers');
    kickoff.querySelector('.numbers-break')?.remove();
  });
})();

// The cue to move on, and the hint and controls around it. A tap on the kickoff (which waits for a swipe), or a swipe
// or scroll any way but on (app.js "storyprompt"), pokes the cue: it squeezes, pops back with a glow, and a scrawl
// runs through its letters (football.css). Apart from the scene above, which needs WebGL.
(() => {
  const slide = document.querySelector('.football .kickoff');
  const cue = slide?.querySelector('.kickoff-cue-text');
  if (!cue) return;
  for (const label of cue.querySelectorAll('.touch-cue, .mouse-cue')) {
    const readable = document.createElement('span');
    readable.className = 'wheel-sr';   // read whole, not letter by letter
    readable.textContent = label.textContent;
    const shown = document.createElement('span');
    shown.setAttribute('aria-hidden', 'true');
    let index = 0;
    shown.append(...Array.from(label.textContent, character => {
      if (character === ' ') return ' ';
      const letter = document.createElement('span');
      letter.className = 'cue-char';
      letter.style.setProperty('--char-index', index++);
      letter.textContent = character;
      return letter;
    }));
    label.replaceChildren(readable, shown);
  }
  const frame = slide.closest('.frame');
  const glow = frame.querySelector('.edge-glow');
  const replay = (element, className) => {
    element.classList.remove(className);
    void element.offsetWidth;   // so a quick second tap starts it over
    element.classList.add(className);
  };
  let settled = 0, lastTurn = -Infinity;
  slide.addEventListener('storyprompt', event => {
    // A sideways scroll arrives as a stream of wheel turns: it counts once, at its start (a stream has no gaps longer
    // than a few frames). A tap always starts it over. The edges of the screen glow, and the cue is poked.
    if (event.detail !== 'tap') {
      const midStream = performance.now() - lastTurn < 400;
      lastTurn = performance.now();
      if (midStream) return;
    }
    if (glow) replay(glow, 'is-glowing');
    replay(cue, 'is-poked');
    clearTimeout(settled);
    settled = setTimeout(() => {   // after the last letter is back, and the glow has gone
      cue.classList.remove('is-poked');
      glow?.classList.remove('is-glowing');
    }, 1500);
  });

  // Sound sits alone in the corner until the viewer moves on from kickoff. The remaining controls and chapter
  // dots come in with that first move (.awaiting-swipe in football.css). If a while goes by
  // first (counted once the opening film has handed over, and not while paused or at the opening screen), the
  // screen dims and a hand shows the swipe (.is-hinting). The hand stays until the viewer moves on, and after that
  // it never comes again. Leaving the kickoff for anything but the opening film is moving on.
  const HINT_AFTER = 5500;
  let movedOn = false, hinted = false, hintTimer = 0, ready = false, wasActive = false;
  const update = () => {
    const active = slide.classList.contains('active');
    if (wasActive && !active && !/\bintro-film\b/.test(frame.dataset.activeSlide || '')) movedOn = true;
    wasActive = active;
    frame.classList.toggle('awaiting-swipe', !movedOn && active && !frame.classList.contains('shared'));
    const nowReady = !movedOn && active && !['intro', 'is-picking', 'paused'].some(name => frame.classList.contains(name));
    if (nowReady === ready) return;
    ready = nowReady;
    clearTimeout(hintTimer);
    if (!ready) slide.classList.remove('is-hinting');
    else if (hinted) slide.classList.add('is-hinting');   // it came before: back as it was
    else hintTimer = setTimeout(function show() {
      if (document.hidden) hintTimer = setTimeout(show, 1000);   // for when someone can see it
      else { hinted = true; slide.classList.add('is-hinting'); }
    }, HINT_AFTER);
  };
  const watch = new MutationObserver(update);
  for (const target of [slide, frame]) watch.observe(target, { attributes: true, attributeFilter: ['class'] });
  update();
})();

// The first move on from the kickoff follows the move that does it. While a finger drags up the screen, or a scroll
// runs down it, the kickoff's pieces take their exits at the move's pace and the ball goes with them (the scene above,
// "kickoffsweep"): each exit is added over its piece and held, and the move sets how far along it is (.is-sweeping,
// transitions.css). Let go far enough and the story moves on, every exit carrying on from where the move had it;
// short of that, it all settles back. A swipe goes when app.js takes it (more than 40px); a scroll, which this
// takes from app.js, goes once it has run 40px and stopped, or as soon as it has run all the way. Not for reduced
// motion, a shared link, before the kickoff has played in, or once the viewer has moved on from it (.awaiting-swipe,
// above): coming back to the kickoff, it leaves as every page does. A key or the next-chapter button never sweeps.
(() => {
  const frame = document.querySelector('.football');
  const slide = frame?.querySelector('.kickoff');
  if (!slide) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const ENOUGH = 40;            // px of scroll that moves on
  const SETTLE = 70;            // ms: how quickly a scroll is caught up with, and a move let go settles back
  const distance = () => frame.clientHeight * .42;   // a move this long takes everything all the way out
  const entering = () => [...slide.querySelectorAll('.fx')].some(piece => piece.getAnimations().some(a => a.playState === 'running'));
  const canSweep = () => frame.classList.contains('awaiting-swipe') && !reduce.matches &&
    !frame.matches('.paused,.intro,.is-picking') && !entering();

  let sweeping = false, exits = [], span = 0, shown = 0, target = 0, raf = 0, last = null;
  function begin() {
    sweeping = true;
    slide.classList.add('is-sweeping', 'is-swept');
    exits = [];
    span = 0;
    for (const piece of slide.querySelectorAll('.fx')) {
      const name = getComputedStyle(piece).getPropertyValue('--despawn').trim();
      const exit = piece.getAnimations().find(a => a.animationName === name);
      if (!exit) continue;
      const { delay, activeDuration } = exit.effect.getComputedTiming();
      span = Math.max(span, delay + activeDuration);
      exits.push(exit);
    }
  }
  function show(progress) {
    shown = progress;
    for (const exit of exits) exit.currentTime = progress * span;
    slide.dispatchEvent(new CustomEvent('kickoffsweep', { detail: progress }));
  }
  function end() {   // settled back: the pieces stand as they were
    sweeping = false;
    exits = [];
    slide.classList.remove('is-sweeping', 'is-swept');
  }
  // Eases what's shown toward the target: a scroll comes in steps, and a move let go settles back.
  function follow(now) {
    raf = 0;
    const step = last === null ? 16 : now - last;
    last = now;
    const next = target + (shown - target) * Math.exp(-step / SETTLE);
    show(Math.abs(next - target) < .002 ? target : next);
    if (shown !== target) raf = requestAnimationFrame(follow);
    else {
      last = null;
      if (!target && pointer === null) end();
    }
  }
  const settle = to => {
    target = to;
    if (!raf) raf = requestAnimationFrame(follow);
  };
  const hold = () => {
    cancelAnimationFrame(raf);
    raf = 0;
    last = null;
  };

  // Moved on: the exits run on from where the move had them, at its even pace (.is-swept stays until the kickoff is
  // back), and the ball carries on out (the scene above). Coming back, the kickoff plays in as before.
  let wasActive = slide.classList.contains('active');
  new MutationObserver(() => {
    const active = slide.classList.contains('active');
    if (active === wasActive) return;
    wasActive = active;
    if (active) slide.classList.remove('is-swept');
    else if (sweeping) {
      hold();
      clearTimeout(quiet);
      sweeping = false;
      for (const exit of exits) exit.play();   // set by script, they no longer take their play state from the CSS
      exits = [];
      slide.classList.remove('is-sweeping');
    }
  }).observe(slide, { attributes: true, attributeFilter: ['class'] });

  // A finger (or a mouse dragging): followed once it is clearly going up, back down as far as it comes back. When it
  // lifts, app.js has had the swipe first (this listens on the window, after the frame), so a kickoff still up means
  // the swipe didn't move on.
  let pointer = null, startX = 0, startY = 0, from = 0;
  frame.addEventListener('pointerdown', event => {
    if (!event.isPrimary || pointer !== null || event.target.closest('input') || !(sweeping || canSweep())) return;
    pointer = event.pointerId;
    startX = event.clientX;
    startY = event.clientY;
    from = shown;   // a move settling back is caught where it is
  }, true);
  addEventListener('pointermove', event => {
    if (event.pointerId !== pointer) return;
    const up = startY - event.clientY, across = Math.abs(event.clientX - startX);
    if (!sweeping) {
      if (up < 8 || across > up || !canSweep()) return;
      begin();
    }
    hold();
    target = Math.min(Math.max(from + (across > Math.abs(up) ? 0 : up) / distance(), 0), 1);
    show(target);
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, event => {
    if (event.pointerId !== pointer) return;
    pointer = null;
    if (sweeping && slide.classList.contains('active')) settle(0);
  });

  // A scroll down, taken from app.js. All of that scroll stays taken, its coast included, the rest of it spent once
  // the story has moved on: app.js moves one slide a scroll. Its gaps are measured between the events, as app.js does.
  const pixels = event => event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? frame.clientHeight : 1);
  let scrolling = false, scrollLast = -Infinity, scrolled = 0, quiet = 0;
  const moveOn = () => {
    clearTimeout(quiet);
    hold();
    window.storyTheme.moveOn?.();
    if (slide.classList.contains('active')) settle(0);   // the story didn't move
  };
  frame.addEventListener('wheel', event => {
    const delta = pixels(event);
    if (!scrolling || event.timeStamp - scrollLast >= 240) {
      scrolling = false;
      if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || delta <= 0 || pointer !== null || !(sweeping || canSweep())) return;
      scrolling = true;
      scrolled = shown * distance();   // a move settling back is caught where it is
    }
    event.preventDefault();
    scrollLast = event.timeStamp;
    if (!sweeping) {
      if (delta <= 0 || !canSweep()) return;
      begin();
      scrolled = 0;
    }
    clearTimeout(quiet);
    scrolled = Math.max(scrolled + delta, 0);
    if (scrolled >= distance()) return moveOn();
    settle(scrolled / distance());
    quiet = setTimeout(() => scrolled >= ENOUGH ? moveOn() : settle(0), 160);
  }, { capture: true, passive: false });
})();
