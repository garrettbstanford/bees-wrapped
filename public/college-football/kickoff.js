(() => {
  const frame = document.querySelector('.football');
  const slide = frame.querySelector('.kickoff');
  const canvas = slide.querySelector('.kickoff-scene');
  const artwork = window.footballSeason.artwork;
  // A team's own football picture is thrown in the drawn ball's place (.pigskin, football.css), so there is
  // nothing here to draw, and no scene to keep on the graphics card.
  if (artwork.football) return;
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return;
  const perf = window.storyPerf;

  const WAIST = .0676, SHOULDER = .34, REACH = 1.8858;
  const vertex = `
    attribute vec2 corner;
    void main() { gl_Position = vec4(corner, 0.0, 1.0); }
  `;

  const fragment = `
    precision highp float;
    uniform vec2 size;
    uniform float passProgress;
    uniform vec3 passCenter;
    uniform float away;   // 0 in play, 1 out of frame: see LEAVE below
    uniform float portrait;   // 1: a close-up of the landed ball, for the opening's team tag (paintStrip, below)
    uniform float roll;   // turns the ball further about its long axis, in radians: its slow roll once landed, and
                          // the close-up's spiral
    uniform float shadowOnly;   // 1: the part of the frame the ball is not in (draw, below)
    uniform sampler2D emblem;
    uniform sampler2D hideGrain;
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

    const vec3 WARM_BANK = vec3(1.0,.89,.78);
    const vec3 COOL_BANK = vec3(.78,.89,1.0);
    const vec3 LEFT_LIGHT = vec3(-.82,.42,.39);
    const vec3 RIGHT_LIGHT = vec3(.81,.46,.36);

    vec3 bankReflection(vec3 normal, vec3 ray) {
      vec2 diffuse = max(vec2(dot(normal,LEFT_LIGHT),dot(normal,RIGHT_LIGHT)),0.0);
      vec2 gloss = max(vec2(dot(normal,normalize(LEFT_LIGHT-ray)),
                            dot(normal,normalize(RIGHT_LIGHT-ray))),0.0);
      vec2 light = vec2(.64,.60)*(.34*diffuse + .58*pow(gloss,vec2(8.0)));
      return light.x*WARM_BANK + light.y*COOL_BANK;
    }

    vec4 ballShadow(vec3 ray, vec3 ball) {
      if (ray.y >= -.0001) return vec4(0.0);
      vec3 floorPoint = CAMERA - ray*(CAMERA.y/ray.y);
      vec2 under = (floorPoint.xz - ball.xz) / vec2(.61,.47);
      return vec4(.012,.023,.011,.48*exp(-dot(under,under)));
    }

    // The profile follows the lens of two intersecting spheres, but sqrt(x² + WAIST) stands in for |x|
    // so the waist rounds over instead of creasing where the spheres would meet. Stretched along the lace axis.
    const float WAIST = ${WAIST}, SHOULDER = ${SHOULDER}, REACH = ${REACH};

    vec2 sphere(vec3 origin, vec3 ray, float radius) {
      float a = dot(ray, ray), b = dot(origin, ray);
      float disc = b*b - a*(dot(origin,origin) - radius*radius);
      if (disc < 0.0) return vec2(1.0,-1.0);
      float root = sqrt(disc);
      return (-b + vec2(-root,root)) / a;
    }

    // The ball is convex, so Newton steps taken from outside walk onto its surface without overshooting.
    float surface(vec3 origin, vec3 ray, float t) {
      for (int i = 0; i < 8; i++) {
        vec3 p = origin + t*ray;
        float waist = sqrt(p.x*p.x + WAIST);
        float girth = waist + SHOULDER;
        float slope = dot(p.yz,ray.yz) + girth*p.x/waist*ray.x;
        if (slope >= 0.0) return 1e4;
        t -= .5*(dot(p.yz,p.yz) + girth*girth - REACH) / slope;
      }
      return t;
    }

    vec3 leather(vec3 hit, vec3 normal, vec3 axis, vec3 ray, float spin) {
      float angle = mod(atan(hit.y, hit.z) - spin + PI, 2.0*PI) - PI;
      float around = abs(angle);
      // The tile stores the close-up's leather relief (RG slopes, B height), with the
      // original lighting removed so the stadium lights can travel over it as it turns.
      vec3 grain = texture2D(hideGrain, vec2(hit.x*2.25,angle*(8.0/(2.0*PI)))).rgb;
      float wear = noise(vec2(hit.x*5.0, sin(angle)*3.0 + cos(angle)*1.7));
      float hide = .48 + .18*(wear-.5) + .34*(grain.b-.5);
      vec3 albedo = mix(vec3(.125,.047,.042),vec3(.39,.195,.169),hide);
      // Warm painted end bands follow the hide, including its grain and panel seams.
      float x = abs(hit.x);
      float paintEdge = x + .003*(wear-.5) + .002*(grain.b-.5);
      float band = smoothstep(.55,.567,paintEdge)*(1.0-smoothstep(.696,.708,paintEdge));
      albedo = mix(albedo,vec3(.74,.69,.60)*(.90+.10*grain.b),band);
      float seam = abs(sin(2.0*angle));
      albedo *= 1.0 - .56 * (1.0 - smoothstep(.004,.028,seam));
      albedo += vec3(.040,.021,.012) * exp(-abs(seam-.039)*85.0);

      // The emblem is printed twice, half a turn apart about the long axis. The ball only rolls about that
      // axis, so the second print is the first turned with it, and each reads upright as it rolls into view.
      float print = mod(angle - .79 + .5*PI, PI) - .5*PI;
      vec2 ink = vec2(.5 + hit.x/1.04, .5 + print/.96);
      float inkCoverage = 0.0;
      if (all(greaterThan(ink, vec2(0.0))) && all(lessThan(ink, vec2(1.0)))) {
        vec4 mark = texture2D(emblem, ink);
        inkCoverage = mark.a;
        albedo = mix(albedo, mark.rgb * (.97 + .035*(grain.b-.5)), mark.a);
      }

      // The lace panel is recessed at its seam; each cord bows over the ridge and vanishes into an eyelet.
      float panel = length(vec2(pow(x/.47,4.0), pow(around/.30,3.0)));
      albedo *= 1.0 - .45*exp(-abs(panel-1.0)*39.0);
      albedo += vec3(.037,.023,.013)*exp(-abs(panel-.943)*43.0);

      float laceX = (fract((hit.x + .016 + .028*angle + .41*angle*angle)*9.6) - .5) / 9.6;
      float laceLength = 1.0 - smoothstep(.38,.421,x);
      vec2 eye = vec2(laceX/.033, (around-.17)/.044);
      float eyelet = (1.0 - smoothstep(.47,1.16,length(eye))) * laceLength;
      // Eyelets and the narrow contact shadows sit in the hide underneath the raised cords.
      float contact = (1.0 - smoothstep(.44,1.50,length(vec2((laceX-.012)/.031,(angle+.028)/.22)))) * laceLength;
      albedo *= 1.0 - max(eyelet*.79,contact*.50);

      vec3 across = normalize(cross(normal,axis));
      vec3 along = cross(across,normal);
      // Ink fills the deepest pores and catches a smoother highlight than the bare panels.
      float relief = mix(.59,.12,inkCoverage);
      normal = normalize(normal - relief*((grain.r-.5)*along + (grain.g-.5)*across));
      vec3 key = normalize(vec3(-.38,.78,-.60));
      vec3 fill = normalize(vec3(.72,.36,-.51));
      float lit = max(dot(normal,key),0.0);
      float fillLight = max(dot(normal,fill),0.0);
      float gloss = max(dot(normal,normalize(key-ray)),0.0);
      float glossFill = max(dot(normal,normalize(fill-ray)),0.0);
      // Broad overhead reflections show the roundness; the creases stay matte.
      float sheen = (.19*pow(gloss,9.0) + .13*pow(gloss,38.0) + .12*pow(glossFill,11.0))*(.72+.56*grain.b);
      return albedo*(.24 + .10*inkCoverage + 1.12*lit + .36*fillLight) + vec3(.97,.90,.94)*sheen
           + bankReflection(normal,ray)*(.14 + .24*albedo);
    }

    // In lace space all three axes have the same physical scale. The eight cross stitches
    // arch over the long center cord, then turn down through the eyelets on either side.
    const float AXIAL = .385/.178;
    float crown(float x, float y) {
      float girth = sqrt(x*x/(AXIAL*AXIAL) + WAIST) + SHOULDER;
      return sqrt(max(.01, REACH - girth*girth - y*y));
    }
    float cordDistance(vec3 p) {
      float y = clamp(p.y,-.225,.225);
      float bend = .046*y + .59*y*y;
      float spacing = AXIAL/9.6;
      float row = clamp(floor((p.x + bend)/spacing + .154),-4.0,3.0);
      float x = (row + .5)*spacing - .016*AXIAL - bend;
      float arch = 1.0 - smoothstep(.045,.225,abs(y));
      vec3 crossCord = vec3(x,y,crown(x,y) + mix(-.031,.041,arch));
      float endX = clamp(p.x,-.433*AXIAL,.433*AXIAL);
      vec3 spine = vec3(endX,0.0,crown(endX,0.0) + .006);
      // Flat-faced leather lacing with rounded shoulders, pressed into the panel at the ends.
      vec3 strap = abs(p-crossCord) - vec3(.021,0.0,.004);
      vec3 rail = abs(p-spine) - vec3(0.0,.024,.004);
      return min(length(max(strap,0.0))-.022, length(max(rail,0.0))-.025);
    }

    vec4 laces(vec3 origin, vec3 dir, float skin, float pixel, mat3 toWorld) {
      // Only trace the small box above the lace panel, and stop at the leather on the far side.
      vec3 inv = (2.0*step(vec3(0.0),dir)-1.0) / max(abs(dir),vec3(.00001));
      vec3 a = (vec3(-1.0,-.28,.93)-origin)*inv;
      vec3 b = (vec3(1.0,.28,1.32)-origin)*inv;
      vec3 entry = min(a,b), exitAt = max(a,b);
      float t = max(0.0,max(entry.x,max(entry.y,entry.z)));
      float end = min(skin,min(exitAt.x,min(exitAt.y,exitAt.z)));
      if (t >= end) return vec4(0.0);
      float closest = 1e4;
      vec3 hit = vec3(0.0);
      for (int i = 0; i < 32; i++) {
        vec3 p = origin + t*dir;
        float d = cordDistance(p);
        if (d < closest) { closest = d; hit = p; }
        if (d < .0008) break;
        t += max(d*.78,pixel*.18);
        if (t > end) break;
      }
      float coverage = 1.0 - smoothstep(.0008,.001 + pixel*.65,closest);
      if (coverage <= 0.0) return vec4(0.0);
      // Integrate the cord normal over a pixel. A single point on a narrow bevel used
      // to alternate between full white and shadow as the stitch crossed a pixel.
      vec2 e = vec2(clamp(pixel*.55,.0015,.012),0.0);
      vec3 gradient = vec3(cordDistance(hit+e.xyy)-cordDistance(hit-e.xyy),
                           cordDistance(hit+e.yxy)-cordDistance(hit-e.yxy),
                           cordDistance(hit+e.yyx)-cordDistance(hit-e.yyx));
      vec3 n = toWorld * normalize(gradient + vec3(0.0,0.0,.15*e.x));
      vec3 ray = toWorld*dir;
      float braid = sin(hit.y*225.0 + hit.x*155.0 + hit.z*82.0);
      float thread = 1.0 + .03*braid*(1.0-smoothstep(.004,.014,pixel));
      float overhead = smoothstep(-.38,1.0,dot(n,normalize(vec3(-.38,.78,-.60))));
      float bounce = smoothstep(-.38,1.0,dot(n,normalize(vec3(.72,.36,-.51))));
      float height = hit.z - crown(hit.x,hit.y);
      float contact = mix(.70,1.0,smoothstep(-.006,.036,height));
      vec3 cord = vec3(.98,.95,.92)*thread*(.43 + .36*overhead + .14*bounce);
      return vec4(contact*(cord + .16*bankReflection(n,ray)),coverage);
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
      // The shader draws into a full-screen quad, so rasterizer MSAA cannot smooth the ball.
      // Measure coverage across one projected pixel on either side of the actual silhouette.
      float pixel = max(.001,ball.z) * mix(1.10,.62,portrait) / size.y;
      vec2 bounds = sphere(origin, direction, 1.32 + pixel/.178);
      if (bounds.y <= 0.0) return vec4(0.0);
      float tangent = .5*(bounds.x + bounds.y);
      for (int i = 0; i < 3; i++) {
        vec3 q = origin + tangent*direction;
        float waist = sqrt(q.x*q.x + WAIST);
        float slope = dot(q,direction) + SHOULDER*q.x*direction.x/waist;
        tangent -= slope/(dot(direction,direction) + SHOULDER*WAIST*direction.x*direction.x/(waist*waist*waist));
      }
      vec3 q = origin + tangent*direction;
      float waist = sqrt(q.x*q.x + WAIST);
      float profile = dot(q.yz,q.yz) + (waist+SHOULDER)*(waist+SHOULDER) - REACH;
      vec3 grad = vec3(q.x*(1.0+SHOULDER/waist),q.yz)/stretch;
      float edgeDistance = .5*profile/max(length(grad),.001);
      float alpha = 1.0-smoothstep(-.6*pixel,.6*pixel,edgeDistance);
      float distance = tangent;
      vec4 hide = vec4(0.0);
      float spin = 2.76 - settle * 4.0 * PI - 2.4*away - roll;
      if (alpha > 0.0) {
        if (profile < 0.0) distance = min(tangent,surface(origin,direction,max(bounds.x,0.0)));
        vec3 hit = origin + distance*direction;
        vec3 n = vec3(hit.x*(1.0+SHOULDER/sqrt(hit.x*hit.x+WAIST)),hit.yz)/stretch;
        hide = vec4(leather(hit,normalize(n.x*axis+n.y*up+n.z*side),axis,ray,spin),alpha);
      }
      vec3 laceUp = cos(spin)*up - sin(spin)*side;
      vec3 laceOut = sin(spin)*up + cos(spin)*side;
      mat3 toWorld = mat3(axis,laceUp,laceOut);
      vec4 cord = laces(relative*toWorld/.178,ray*toWorld,profile < 0.0 ? distance/.178 : 1e4,
                        pixel/.178,toWorld);
      vec4 color = over(cord,hide);
      color.a *= 1.0-.65*smoothstep(2.2,6.0,distance);
      return color;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / size * 2.0 - 1.0;
      if (portrait > .5) {   // the landed ball, straight ahead and filling the frame, on its own
        gl_FragColor = passBall(normalize(vec3(uv.x * size.x/size.y * .31, uv.y*.31, 1.0)), CAMERA + vec3(0.0,0.0,1.0), 1.0);
        return;
      }
      vec3 ray = normalize(vec3(uv.x * size.x/size.y * .55, uv.y*.55 + .047, 1.0));
      vec4 color = ballShadow(ray,passCenter);
      if (shadowOnly < .5) color = over(passBall(ray, passCenter, passProgress), color);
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
  const progress = gl.getUniformLocation(program, 'passProgress');
  const away = gl.getUniformLocation(program, 'away');
  const passCenter = gl.getUniformLocation(program, 'passCenter');
  const portrait = gl.getUniformLocation(program, 'portrait');
  const roll = gl.getUniformLocation(program, 'roll');
  const shadowOnly = gl.getUniformLocation(program, 'shadowOnly');

  const emblem = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, emblem);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(gl.getUniformLocation(program, 'emblem'), 0);

  const grainTexture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, grainTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([128,128,128,255]));
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.uniform1i(gl.getUniformLocation(program, 'hideGrain'), 1);
  gl.activeTexture(gl.TEXTURE0);

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  // As the story moves on, the pass carries on out of frame, and coming back to the kickoff it comes back the
  // way it went. out is how far along that path the ball is, from 0 (in play) to 1 (out of frame, about .7 on).
  // Advance the flight and the outgoing slide fade together, including when the next chapter takes a long frame.
  const LEAVE = 450, RETURN = 600, LANDED = 1350;   // LANDED: when the pass lands, on the shader's clock
  const MAX_FLIGHT_STEP = 40;
  let elapsed = 0, last = null, out = 0, heading = 0, wasActive = false;   // heading: 1 out, -1 back
  let rolled = 0;   // ms the landed ball has spent rolling
  let impactClock = null, departureFade = null;
  let numbersPass = false, visibleOnLeave = false;
  let ballX = 0, ballZ = 0, passProgress = 0;
  let boxWidth = 0, boxHeight = 0, close = false;   // the canvas on the page, and whether the ball fills most of it
  const ready = () => (slide.classList.contains('active') || heading > 0) && !frame.matches('.paused,.is-picking') && !document.hidden;
  // Landed and in play, with nothing moving the ball but its own slow roll
  const resting = () => !heading && !out && !impactClock && elapsed >= LANDED;
  // The pass and the flight out are drawn at the screen's pace, held to 30 frames a second on the slowest phones.
  // The landed ball's roll moves its leather under a pixel a frame, which 30 a second shows just as smoothly
  // for half the drawing, on a screen the viewer may leave up for as long as they like. The page is asked only for
  // the frames the ball is drawn on (perf.js, loop).
  const frames = perf.loop(() => resting() ? 30 : 'action');
  function measure() {
    boxWidth = canvas.clientWidth;
    boxHeight = canvas.clientHeight;
  }

  // The shader's camera (main, above): where a point at x, y, z from it lands on the screen, from -1 to 1 each way.
  const CAMERA_HEIGHT = .31, LENS = .55, TILT = .047;
  // The part of the screen the ball can show in: the ellipsoid the shader looks for it inside (passBall), nose to
  // tail along its axis, as the two pairs of planes through the camera that touch it. Left, bottom, right, top,
  // or null when the ball is at the camera and may be anywhere.
  function ballBounds(x, y, z, aspect) {
    const settle = passProgress * (2 - passProgress);
    const yaw = .79 - .46 * settle, pitch = -.20 + .36 * settle;
    const axis = [Math.cos(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.sin(yaw) * Math.cos(pitch)];
    const reach = 1.32 + Math.max(.001, z) * 2.2 / boxHeight / .178;   // with the widest pixel of soft edge it is given
    const short = (reach * .178) ** 2, stretch = (reach * .385) ** 2 - short;
    const spread = i => short + stretch * axis[i] * axis[i];
    const clear = z * z - spread(2);
    if (clear < 1e-4) return null;
    const span = (center, i) => {
      const middle = center * z - stretch * axis[i] * axis[2];
      const half = Math.sqrt(Math.max(0, middle * middle - clear * (center * center - spread(i))));
      return [(middle - half) / clear, (middle + half) / clear];
    };
    const [left, right] = span(x, 0), [bottom, top] = span(y, 1);
    return [left / (LENS * aspect), (bottom - TILT) / LENS, right / (LENS * aspect), (top - TILT) / LENS];
  }
  // And the part its shadow on the turf can show in (ballShadow): out to where it has faded to less than half of
  // the faintest step a screen can show.
  function shadowBounds(x, z, aspect) {
    const wide = .61 * 2.4, deep = .47 * 2.4;
    const top = (-CAMERA_HEIGHT / (z + deep) - TILT) / LENS;
    const bottom = z - deep > .05 ? (-CAMERA_HEIGHT / (z - deep) - TILT) / LENS : -1;
    const clear = z * z - deep * deep;
    if (clear < 1e-4) return [-1, bottom, 1, top];
    const half = Math.sqrt(Math.max(0, x * x * z * z - clear * (x * x - wide * wide)));
    return [(x * z - half) / clear / (LENS * aspect), bottom, (x * z + half) / clear / (LENS * aspect), top];
  }
  // Those bounds in the canvas's pixels, a couple to spare, as gl.scissor takes them: null when none are on screen.
  function pixelBox(bounds, width, height) {
    if (!bounds) return [0, 0, width, height];
    const x = Math.max(0, Math.floor((bounds[0] + 1) / 2 * width) - 2), y = Math.max(0, Math.floor((bounds[1] + 1) / 2 * height) - 2);
    const right = Math.min(width, Math.ceil((bounds[2] + 1) / 2 * width) + 2), top = Math.min(height, Math.ceil((bounds[3] + 1) / 2 * height) + 2);
    return right > x && top > y ? [x, y, right - x, top - y] : null;
  }
  function paint(box, onlyShadow) {
    gl.scissor(...box);
    gl.uniform1f(shadowOnly, onlyShadow ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // The pass enters from the left. Test the last painted silhouette against that edge,
  // including when just its nose is in view. The shadow can arrive before the ball.
  function ballHasEntered() {
    if (ballZ <= 0) return out > 0;
    const slope = .55 * canvas.width / canvas.height;
    const distance = ballX + slope * ballZ;
    if (distance >= 0) return true;
    const settle = passProgress * (2 - passProgress);
    const yaw = .79 - .46 * settle, pitch = -.20 + .36 * settle;
    const axis = Math.cos(pitch) * (Math.cos(yaw) - slope * Math.sin(yaw));
    const across = Math.sqrt(Math.max(0, 1 + slope * slope - axis * axis));
    const tip = Math.sqrt((Math.sqrt(REACH) - SHOULDER) ** 2 - WAIST);
    for (let ring = 0; ring <= 32; ring++) {
      const x = tip * Math.sin(ring * Math.PI / 64);
      const radius = Math.sqrt(Math.max(0, REACH - (Math.sqrt(x * x + WAIST) + SHOULDER) ** 2));
      if (distance + .385 * x * Math.abs(axis) + .178 * radius * across >= 0) return true;
    }
    return false;
  }
  function sampleDeparture({ detail }) {
    if (detail === slide) visibleOnLeave = Number(getComputedStyle(slide).opacity) > 0 && ballHasEntered();
  }

  function draw() {
    if (!boxWidth) measure();
    // 2x: below it the emblem and laces turn jagged on 3x phones; 3x costs over twice as much for little more.
    // Slower phones draw fewer pixels (perf.js), and half as many again each way while the ball is flying past
    // the camera: there it fills the screen, every pixel of it leather, too close and too quick to look soft.
    const scale = perf.ratio(2) * (close && !perf.high ? .5 : 1);
    const width = Math.max(1, Math.round(boxWidth * scale));
    const height = Math.max(1, Math.round(boxHeight * scale));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    gl.viewport(0, 0, width, height);
    gl.uniform2f(size, width, height);
    // While breaking through the title, sample its CSS clock so even a late first frame meets the letters.
    if (impactClock && impactClock.currentTime != null) {
      elapsed = impactClock.currentTime;
      if (elapsed >= LANDED) impactClock = null;
    }
    const seconds = reduce.matches ? 3.1 : elapsed / 1000;
    const aspect = width / height, travel = out * out;
    const depth = 1.90 / Math.max(.76, Math.min(1.85, aspect / .49));
    // The throw starts at .05s and lands at 1.35s, in step with the title and the CSS pass.
    passProgress = Math.min(1, Math.max(0, (seconds - .05) / 1.3));
    // Finish any remaining approach as the pass flies past the camera, even on an early scroll.
    const remaining = (1 - passProgress) ** 2.65 * (1 - travel);
    const centerY = .31 + depth * .232;
    const launchZ = numbersPass ? depth * 2.3 : 5.4;
    ballZ = depth + remaining * (launchZ - depth);
    // The title throw starts at (-21%, 80%) in screen space. An ordinary pass starts in world space.
    const launchX = numbersPass ? -1.42 * .55 * aspect * ballZ : -2.04;
    const y = numbersPass ? .31 + ballZ * (.232 - remaining * .515) : centerY + remaining * (.51 - centerY);
    ballX = launchX * remaining;
    ballX += travel * .6 * 2.04;
    ballZ += travel * .6 * (depth - 5.4);
    const ballY = y + travel * .6 * (centerY - .51);
    gl.uniform3f(passCenter, ballX, ballY, ballZ);
    gl.uniform1f(progress, passProgress);
    // Landed, the ball rolls on slowly, easing into it over its first quarter second.
    const idle = reduce.matches ? 0 : rolled / 1000;
    gl.uniform1f(roll, .27 * (idle - .24 * (1 - Math.exp(-idle / .24))));
    gl.uniform1f(away, travel);
    // The ball and its shadow take up a part of the screen, and the rest of the picture is clear. Only those
    // parts are worked out, and under the shadow alone the shader skips its search for the ball: the same
    // picture for a fraction of the drawing. The whole canvas is cleared first, since a pass followed by hand
    // can be drawn twice before the screen shows it.
    const ball = ballBounds(ballX, ballY - CAMERA_HEIGHT, ballZ, aspect);
    const leather = pixelBox(ball, width, height), shadow = pixelBox(shadowBounds(ballX, ballZ, aspect), width, height);
    close = !ball || (leather ? leather[2] * leather[3] / (width * height) : 0) > (close ? .4 : .5);
    gl.disable(gl.SCISSOR_TEST);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.SCISSOR_TEST);
    const apart = leather && shadow && (leather[1] >= shadow[1] + shadow[3] || shadow[1] >= leather[1] + leather[3] ||
      leather[0] >= shadow[0] + shadow[2] || shadow[0] >= leather[0] + leather[2]);
    if (leather && shadow && !apart) {
      const x = Math.min(leather[0], shadow[0]), bottom = Math.min(leather[1], shadow[1]);
      paint([x, bottom, Math.max(leather[0] + leather[2], shadow[0] + shadow[2]) - x,
        Math.max(leather[1] + leather[3], shadow[1] + shadow[3]) - bottom], false);
    } else {
      if (leather) paint(leather, false);
      if (shadow) paint(shadow, true);
    }
  }

  function animate(time) {
    if (!ready() || reduce.matches) return;
    if (impactClock === undefined) {
      impactClock = slide.querySelector('.numbers-break')?.getAnimations().find(a => a.animationName === 'numbers-pass-clock') ?? null;
      numbersPass = !!impactClock;
    }
    const delta = last === null ? 0 : Math.max(0, time - last);
    const step = heading ? Math.min(delta, MAX_FLIGHT_STEP) : delta;
    elapsed += step;
    // The slowest phones leave the landed ball where it came to rest.
    if (!perf.low) rolled += Math.max(0, Math.min(step, elapsed - LANDED));
    out = Math.min(Math.max(out + heading * step / (heading > 0 ? LEAVE : RETURN), 0), 1);
    if (departureFade) departureFade.currentTime += step;
    last = time;
    draw();
    if (heading < 0 && out === 0) heading = 0;
    if (heading > 0 && out === 1) {
      departureFade?.play();
      departureFade = null;
      heading = 0;
      last = null;
      return;
    }
    // A ball left where it landed is a still picture: drawn once, until something moves it again.
    if (perf.low && resting()) {
      last = null;
      return;
    }
    frames.next(animate);
  }

  function update() {
    const active = slide.classList.contains('active');
    if (active && !wasActive) {
      // Reverse an interrupted flight from its current pose. After a full exit, return to the landed pose.
      if ((heading > 0 || out > 0) && frame.classList.contains('story-back') && !reduce.matches) {
        heading = -1;
        if (out === 1) elapsed = Math.max(elapsed, LANDED);
      } else {
        // Thrown through the opening's numbers (transitions.css), the pass keeps time with their clock. The clock is
        // found on the first frame (undefined until then): asked for here, in the middle of the chapter change, it had
        // the browser lay the page out early, and again once the change was done.
        numbersPass = !reduce.matches && slide.classList.contains('breaking-numbers') && !!slide.querySelector('.numbers-break');
        impactClock = numbersPass ? undefined : null;
        out = heading = elapsed = rolled = 0;
        close = false;
      }
    } else if (!active && wasActive) {
      impactClock = null;
      heading = visibleOnLeave && slide.classList.contains('is-exiting') && !reduce.matches ? 1 : 0;
      last = null;
      // Only the move on to the attendance fades the kickoff out with an animation of its own (transitions.css).
      // Looking for it on any other move had the browser lay out the chapter coming in, in the middle of the change.
      if (heading && frame.classList.contains('attendance-handoff')) {
        departureFade = slide.getAnimations().find(a => a.animationName === 'kickoff-fade-out');
        if (departureFade) {
          departureFade.pause();
          departureFade.currentTime = 0;
        }
      }
    }
    if (frame.classList.contains('is-picking')) out = heading = 0;   // a story started over throws a new pass
    else if (!active && heading > 0 && (reduce.matches || !slide.classList.contains('is-exiting'))) {
      out = 1;
      heading = 0;
    }
    if (departureFade && heading !== 1) {
      if (slide.getAnimations().includes(departureFade)) departureFade.play();
      departureFade = null;
    }
    wasActive = active;
    if (!ready() || reduce.matches) {
      frames.stop();
      last = null;
      if (active && !document.hidden && !frame.classList.contains('is-picking') && (reduce.matches || impactClock !== null)) draw();
    } else {
      if (!frames.pending) draw();
      frames.next(animate);   // and a ball leaving its slow roll moves on the next refresh, not the roll's next
    }
  }

  const markPath = artwork.openingEmblem || artwork.emblem;

  // The opening's team tag throws this same ball (football.css, the tag's swap): a strip of close-ups of it landed,
  // turned a twelfth of the way round its long axis each, which opening-lightning.js plays as a spiral. Drawn once,
  // with the emblem on, in a corner of this canvas while nothing else is using it, and copied out before the frame
  // is shown.
  const STILL = { frames:12, width:192, height:120 };
  function paintStrip() {
    if (gl.isContextLost() || !window.storyTheme) return;
    const strip = document.createElement('canvas');
    strip.width = STILL.width * STILL.frames;
    strip.height = STILL.height;
    const copy = strip.getContext('2d');
    if (!copy) return;
    if (canvas.width < STILL.width || canvas.height < STILL.height) {
      canvas.width = Math.max(canvas.width, STILL.width);
      canvas.height = Math.max(canvas.height, STILL.height);
    }
    gl.disable(gl.SCISSOR_TEST);
    gl.viewport(0, 0, STILL.width, STILL.height);
    gl.uniform2f(size, STILL.width, STILL.height);
    gl.uniform1f(portrait, 1);
    gl.uniform1f(shadowOnly, 0);
    gl.uniform1f(away, 0);
    for (let turn = 0; turn < STILL.frames; turn++) {
      gl.uniform1f(roll, turn / STILL.frames * 2 * Math.PI);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      copy.drawImage(canvas, 0, canvas.height - STILL.height, STILL.width, STILL.height, turn * STILL.width, 0, STILL.width, STILL.height);
    }
    gl.uniform1f(portrait, 0);
    window.storyTheme.ballStrip = { image:strip, ...STILL };
  }

  const base = document.currentScript.src;
  async function loadSurface(path, unit) {
    const image = new Image();
    image.src = new URL(path, base).href;
    await image.decode();
    if (gl.isContextLost()) return;
    gl.activeTexture(unit);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    if (unit === gl.TEXTURE1) {
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    }
  }
  const surfaces = [loadSurface('art/football-leather.webp', gl.TEXTURE1)];
  if (markPath) surfaces.push(loadSurface(markPath, gl.TEXTURE0));
  Promise.allSettled(surfaces).then(() => {
    paintStrip();
    // The leather and the emblem are on: a ball already up is drawn again with them, moving or not.
    if (slide.matches('.active,.is-exiting') && !gl.isContextLost()) draw();
  });

  // A move on that is being followed (the sweep, below) places the ball on its way out: off as soon as the move starts,
  // gathering speed less than it does on its own, so it leaves the frame about when the words have faded. Moving on,
  // it carries on from there.
  slide.addEventListener('kickoffsweep', ({ detail: progress }) => {
    if (heading || !slide.classList.contains('active') || (!out && !ballHasEntered())) return;
    out = progress ** .75;
    if (frames.pending) return frames.next(animate);   // off its slow roll, on the next refresh
    draw();
    if (ready() && !reduce.matches) frames.next(animate);   // a ball that was left at rest
  });

  // Out of sight at the end of its travel away (app.js), the kickoff takes a pass still flying out of it to where it
  // was going, and stops drawing it: on a slow phone the flight can outlast the travel. A quick return ends the
  // travel too, before the kickoff is back up (by the time this looks): that turns the pass around instead (update).
  function travelled() {
    queueMicrotask(() => {
      if (heading <= 0 || slide.classList.contains('active')) return;
      out = 1;
      heading = 0;
      update();
    });
  }

  const observer = new MutationObserver(update);
  const resize = new ResizeObserver(() => {
    measure();
    if (slide.classList.contains('active') || heading > 0) draw();
  });
  observer.observe(frame, { attributes: true, attributeFilter: ['class'] });
  observer.observe(slide, { attributes: true, attributeFilter: ['class'] });
  frame.addEventListener('slideleave', sampleDeparture);
  slide.addEventListener('slidehidden', travelled);
  resize.observe(canvas);
  reduce.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    frames.stop();
    departureFade?.play();
    observer.disconnect();
    resize.disconnect();
    frame.removeEventListener('slideleave', sampleDeparture);
    slide.removeEventListener('slidehidden', travelled);
    reduce.removeEventListener('change', update);
    document.removeEventListener('visibilitychange', update);
    slide.classList.remove('has-kickoff-scene');
  }, { once: true });
  // Warm the graphics pipeline behind the cover, before the pass has to hit a moving letter.
  gl.viewport(0, 0, 1, 1);
  gl.uniform2f(size, 1, 1);
  gl.uniform3f(passCenter, -2.04, .51, 5.4);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  gl.flush();
  slide.classList.add('has-kickoff-scene');
  update();
})();

// Carry the fitted title into the stadium and throw its letters out along the pass.
(() => {
  const frame = document.querySelector('.football');
  const kickoff = frame.querySelector('.kickoff');
  window.storyTheme.prepareOpeningHandoff = (card, next) => {
    if (next !== kickoff || !card.matches('.opening-card-numbers')) return;
    kickoff.querySelector('.numbers-break')?.remove();
    const field = frame.getBoundingClientRect();
    const text = card.querySelector('.opening-card-text');
    const copy = text.cloneNode(true);
    const pieces = copy.querySelectorAll('.opening-letter');
    text.querySelectorAll('.opening-letter').forEach((letter, i) => {
      const box = letter.getBoundingClientRect();
      // Measure from the contact point in frame coordinates so the nearest letters lift first.
      const x = (box.left + box.width / 2 - field.left) / field.width - .23;
      const y = (box.top + box.height / 2 - field.top) / field.height - .56;
      const distance = Math.hypot(x * field.width / field.height, y);
      const angle = Math.atan2(y * field.height, x * field.width) + .24 * Math.sin(i * 3.7);
      const tumble = Math.sin(i * 2.4 + .6);
      const piece = pieces[i];
      const style = piece.style;
      piece.dataset.glyph = letter.textContent;
      // Under the letter go two more copies of its glyph that show only a shadow: the glow it stands in and the
      // plain shadow it flies off with (transitions.css). One fades into the other, so no shadow is drawn again
      // while the letter is in the air.
      const glow = document.createElement('span'), cast = document.createElement('span');
      glow.className = 'letter-glow';
      cast.className = 'letter-cast';
      glow.textContent = cast.textContent = letter.textContent;
      piece.append(glow, cast);
      style.setProperty('--hit-at', (.24 + distance * .50 + Math.max(x, 0) * .12) + 's');
      style.setProperty('--throw-x', (Math.cos(angle) * 41 + 6) + 'cqw');
      style.setProperty('--throw-y', (Math.sin(angle) * 33 + tumble * 6) + 'cqh');
      style.setProperty('--throw-z', (480 - Math.min(distance, .8) * 130 + 22 * tumble) + 'px');
      style.setProperty('--twist', (tumble * 94) + 'deg');
      style.setProperty('--pitch', (-Math.sin(angle) * 140 + tumble * 42) + 'deg');
      style.setProperty('--turn', (Math.cos(angle) * 160) + 'deg');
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
    const layer = kickoff.querySelector('.numbers-break');
    if (!layer) return;
    // On an early swipe the letters and stadium mask are still moving. Let their clock
    // finish under the kickoff fade. A return visit can start a new pass in the meantime.
    const clock = layer.getAnimations().find(a => a.animationName === 'numbers-pass-clock');
    const cleanup = () => {
      if (!layer.isConnected || kickoff.classList.contains('active')) return;
      layer.remove();
      kickoff.classList.remove('breaking-numbers');
    };
    (clock?.finished || Promise.resolve()).then(cleanup, cleanup);
  });
  frame.addEventListener('slideenter', ({ detail }) => {
    if (detail !== kickoff || frame.classList.contains('film-handoff')) return;
    kickoff.querySelector('.numbers-break')?.remove();
    kickoff.classList.remove('breaking-numbers');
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
  const HINT_AFTER = 7000;
  let movedOn = false, hinted = false, hintTimer = 0, ready = false, wasActive = false;
  const update = () => {
    const active = slide.classList.contains('active');
    if (wasActive && !active && !/\bintro-film\b/.test(frame.dataset.activeSlide || '')) movedOn = true;
    wasActive = active;
    if (active && movedOn && slide.classList.contains('is-hinting')) slide.classList.remove('is-hinting');
    frame.classList.toggle('awaiting-swipe', !movedOn && active && !frame.classList.contains('shared'));
    const nowReady = !movedOn && active && !['intro', 'is-picking', 'paused'].some(name => frame.classList.contains(name));
    if (nowReady === ready) return;
    ready = nowReady;
    clearTimeout(hintTimer);
    if (!ready) {
      // On exit the hand keeps its current pose and motion as its overlay fades.
      if (active) slide.classList.remove('is-hinting');
      else if (slide.classList.contains('is-hinting')) hintTimer = setTimeout(() => slide.classList.remove('is-hinting'), 320);
    }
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
// short of that, it all settles back. During the entrance only the ball follows the gesture, so late title cues
// keep their own timing. The player owns the navigation threshold for both gestures.
(() => {
  const frame = document.querySelector('.football');
  const slide = frame?.querySelector('.kickoff');
  if (!slide) return;
  const pigskin = slide.querySelector('.pigskin');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const SETTLE = 70;            // ms: how quickly a scroll is caught up with, and a move let go settles back
  const distance = () => frame.clientHeight * .42;   // a move this long takes everything all the way out
  const entering = () => [...slide.querySelectorAll('.fx')].some(piece => piece.getAnimations().some(a => a.playState === 'running'));
  const canSweep = () => slide.classList.contains('active') && !reduce.matches && !frame.matches('.shared,.paused,.intro,.is-picking');

  function fallbackHasEntered() {
    const rect = pigskin.getBoundingClientRect(), edge = slide.getBoundingClientRect().left;
    if (rect.right <= edge) return false;
    if (rect.left >= edge || frame.classList.contains('has-football')) return true;
    // The CSS football is a rotated ellipse inside a transparent box (football.css).
    const style = getComputedStyle(pigskin);
    const angle = (parseFloat(style.rotate) || 0) * Math.PI / 180;
    const reach = Math.hypot(parseFloat(style.width) * .45 * Math.cos(angle), parseFloat(style.height) * .36 * Math.sin(angle));
    return (rect.left + rect.right) / 2 + reach * (parseFloat(style.scale) || 1) > edge;
  }
  frame.addEventListener('slideleave', ({ detail }) => {
    if (detail === slide && pigskin.offsetWidth && !fallbackHasEntered()) pigskin.hidden = true;
  });
  slide.addEventListener('slidehidden', () => { pigskin.hidden = false; });

  let quiet = 0, sweeping = false, ballOnly = false, exits = [], span = 0, shown = 0, target = 0, raf = 0, last = null;
  function begin() {
    sweeping = true;
    ballOnly = entering();
    exits = [];
    span = 0;
    if (ballOnly) return;
    slide.classList.add('is-sweeping', 'is-swept');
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
    if (ballOnly && pigskin.offsetWidth) {
      // The fallback's entrance already owns translate, scale and rotate. Move its
      // anchor with the drag and keep that offset through a committed exit.
      if (pigskin.style.left || fallbackHasEntered()) {
        pigskin.style.left = (50 + progress * 128) + '%';
      }
    }
    for (const exit of exits) exit.currentTime = progress * span;
    slide.dispatchEvent(new CustomEvent('kickoffsweep', { detail: progress }));
  }
  function end() {   // settled back: the pieces stand as they were
    sweeping = false;
    pigskin.style.removeProperty('left');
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
    if (active) {
      shown = target = 0;
      pigskin.style.removeProperty('left');
      slide.classList.remove('is-swept');
    } else if (sweeping) {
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

  // Follow the same wheel gesture the player uses to advance every chapter.
  window.storyTheme.followKickoffScroll = pixels => {
    if (pixels <= 0 || pointer !== null || !(sweeping || canSweep())) return;
    if (!sweeping) begin();
    settle(Math.min(pixels / distance(), 1));
    clearTimeout(quiet);
    quiet = setTimeout(() => settle(0), 90);
  };
})();
