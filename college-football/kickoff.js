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
    uniform float motion;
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

      vec2 ink = vec2(.5 + hit.x/.69, .5 + (angle-.64)/.66);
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
      float distance = surface(origin, direction, bounds.x, 1.0);
      float thickness = surface(origin, direction, bounds.y, -1.0) - distance;
      if (distance <= 0.0 || thickness <= 0.0) return vec4(0.0);
      vec3 hit = origin + distance * direction;
      vec3 n = vec3(hit.x*(1.0 + SHOULDER/sqrt(hit.x*hit.x + WAIST)), hit.y, hit.z) / stretch;
      vec3 normal = normalize(n.x*axis + n.y*up + n.z*side);
      float idle = max(time-2.27,0.0);
      float spin = 2.76 - settle * 4.0 * PI - .27*motion*(idle - .24*(1.0-exp(-idle/.24)));
      float alpha = smoothstep(0.0,.048,thickness) * (1.0 - .65*smoothstep(2.2,6.0,distance));
      return vec4(leather(hit,normal,axis,ray,spin),alpha);
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / size * 2.0 - 1.0;
      vec3 ray = normalize(vec3(uv.x * size.x/size.y * .55, uv.y*.55 + .047, 1.0));
      float p = clamp((time - .13) / 2.14, 0.0, 1.0);
      float approach = 1.0 - pow(1.0-p, 2.65);
      float depth = 1.90 / clamp(size.x/size.y/.49, .76, 1.85);
      vec3 center = vec3(0.0, CAMERA.y + depth * .232, depth);
      vec3 ball = mix(vec3(-2.04,.51,5.4), center, approach);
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
  gl.uniform1f(gl.getUniformLocation(program, 'drawBall'), window.footballSeason.artwork.football ? 0 : 1);

  const emblem = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, emblem);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'emblem'), 0);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let raf = 0, elapsed = 0, last = null;
  const ready = () => slide.classList.contains('active') && !frame.matches('.paused,.is-picking') && !document.hidden;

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
    gl.uniform1f(clock, reduce.matches ? 3.1 : elapsed / 1000);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  function animate(time) {
    raf = 0;
    if (!ready() || reduce.matches) return;
    if (last !== null) elapsed += time - last;
    last = time;
    draw();
    raf = requestAnimationFrame(animate);
  }

  function update() {
    if (!slide.classList.contains('active')) elapsed = 0;
    if (!ready() || reduce.matches) {
      cancelAnimationFrame(raf);
      raf = 0;
      last = null;
      if (slide.classList.contains('active') && reduce.matches) draw();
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
  slide.classList.add('has-kickoff-scene');
  update();
})();
