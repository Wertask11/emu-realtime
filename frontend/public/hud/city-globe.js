/* 地球儀（2026-12-31 創業者の手書きの図の②。旧ホームページ world.html の地球儀と同じ NASA の地球の絵）。指・マウス・矢印キーで回せる。
   球は 1 枚の板の上で計算して描く（部品を足さない）。場所の印は HTML のボタンで、絵が出せない端末でも押せる */
window.SPGlobe = function (canvas, ball, pins, home) {
  'use strict';
  var lon = home[0] - 150, lat = 8, vLon = 0, vLat = 0, goal = null, held = null, moved = 0, dead = false, raf = 0, last = 0, stamp = 0, gl = null, prog = null, U = {}, D = Math.PI / 180, box = null, calm = matchMedia('(prefers-reduced-motion: reduce)').matches, t0 = performance.now(), dirty = true, tex = [0, 0], lose = false;
  if (calm) lon = home[0], lat = home[1]; else goal = { lon: home[0], lat: home[1], slow: true };
  var VS = '#version 300 es\nin vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
  var FS = '#version 300 es\nprecision highp float;out vec4 o;uniform vec2 c;uniform float r;uniform vec2 a;uniform vec2 on;uniform sampler2D day,night;' +
    'float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}' +
    'vec3 stars(vec2 q){vec3 s=vec3(0.);for(int i=0;i<2;i++){float z=i==0?.062:.03;vec2 g=q/z+float(i)*17.,k=floor(g),f=fract(g)-.5;float n=h(k);vec2 j=(vec2(h(k+3.1),h(k+7.7))-.5)*.7;float d=length(f-j);s+=step(.78,n)*smoothstep(i==0?.075:.09,0.,d)*mix(vec3(.65,.78,1.),vec3(1.,.93,.8),h(k+1.7))*(.35+.65*h(k+9.));}return s;}' +
    'void main(){vec2 q=(gl_FragCoord.xy-c)/r;float d=length(q);' +
    'vec3 sky=mix(vec3(.012,.03,.075),vec3(.03,.075,.16),smoothstep(3.4,.6,d));sky+=stars(q+vec2(a.x,-a.y)*.06)*.85;' +
    'float glow=exp(-max(d-1.,0.)*7.5)*.62+exp(-max(d-1.,0.)*28.)*.5;vec3 L=normalize(vec3(-.52,.42,.80));vec2 e=q/max(d,1e-4);float side=.35+.65*smoothstep(-.9,.9,dot(e,normalize(L.xy)));sky+=vec3(.22,.52,1.)*glow*side;' +
    'float w=fwidth(d);float m=1.-smoothstep(1.-w,1.+w,d);if(m<=0.){o=vec4(sky,1.);return;}' +
    'vec2 qq=q*min(1.,.9995/max(d,1e-4));vec3 n=vec3(qq,sqrt(max(0.,1.-dot(qq,qq))));float s0=sin(a.y),c0=cos(a.y);float sl=n.y*c0+n.z*s0;float lo=a.x+atan(n.x,n.z*c0-n.y*s0);vec2 uv=vec2(lo/6.2831853+.5,.5-asin(clamp(sl,-1.,1.))/3.14159265);' +
    'vec2 gx=dFdx(uv),gy=dFdy(uv);gx.x-=floor(gx.x+.5);gy.x-=floor(gy.x+.5);' +
    'vec3 t=on.x>.5?textureGrad(day,uv,gx,gy).rgb:vec3(.05,.2,.4);t=pow(t,vec3(.86))*1.12;float ocean=smoothstep(.02,.16,t.b-max(t.r,t.g)*.86);' +
    'float df=dot(n,L),lit=smoothstep(-.12,.42,df);vec3 col=t*(.07+1.12*lit);' +
    'vec3 hv=normalize(L+vec3(0.,0.,1.));col+=vec3(.75,.88,1.)*pow(max(dot(n,hv),0.),46.)*.42*ocean*lit;' +
    'if(on.y>.5){float g=textureGrad(night,uv,gx,gy).r;col+=vec3(1.,.72,.36)*pow(g,1.35)*1.5*(1.-smoothstep(-.05,.22,df));}' +
    'float rim=pow(1.-n.z,3.);col=mix(col,vec3(.36,.64,1.)*(.18+.95*lit),clamp(rim*.85,0.,.85));o=vec4(mix(sky,col,m),1.);}';
  function init() {
    gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power' }); if (!gl) { canvas.classList.add('is-flat'); return; }
    var sh = function (k, s) { var x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); return x; };
    try { prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog); } catch (e) { console.warn('GLOBE', e.message); gl = null; canvas.classList.add('is-flat'); return; }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); var p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    ['c', 'r', 'a', 'on', 'day', 'night'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); }); gl.uniform1i(U.day, 0); gl.uniform1i(U.night, 1);
    ['earth', 'night'].forEach(function (k, i) {
      var im = new Image(); im.onload = function () {
        if (dead || !gl) return; var max = gl.getParameter(gl.MAX_TEXTURE_SIZE), s = im; if (im.width > max) { s = document.createElement('canvas'); s.width = max; s.height = max / 2; s.getContext('2d').drawImage(im, 0, 0, s.width, s.height); }
        gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s); gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        var af = gl.getExtension('EXT_texture_filter_anisotropic'); if (af) gl.texParameterf(gl.TEXTURE_2D, af.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(af.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
        tex[i] = 1; dirty = true;
      }; im.src = '/hud/hub/' + k + '.webp';
    });
  }
  function size() {
    var c = canvas.getBoundingClientRect(), b = ball.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2);
    box = { w: canvas.clientWidth, h: canvas.clientHeight, x: b.left - c.left + b.width / 2, y: b.top - c.top + b.height / 2, r: Math.min(b.width, b.height) / 2, k: k };
    canvas.width = Math.round(box.w * k); canvas.height = Math.round(box.h * k); dirty = true;
  }
  function wrap(x) { return ((x + 180) % 360 + 360) % 360 - 180; }
  function put() {
    var s0 = Math.sin(lat * D), c0 = Math.cos(lat * D);
    pins.forEach(function (p) {
      var a = p.lat * D, b = (p.lon - lon) * D, x = Math.cos(a) * Math.sin(b), y = c0 * Math.sin(a) - s0 * Math.cos(a) * Math.cos(b), z = s0 * Math.sin(a) + c0 * Math.cos(a) * Math.cos(b), on = z > .1;
      p.el.style.transform = 'translate(' + (box.x + x * box.r).toFixed(1) + 'px,' + (box.y - y * box.r).toFixed(1) + 'px)'; p.el.style.opacity = Math.max(0, Math.min(1, (z - .06) * 6)).toFixed(2); p.el.style.pointerEvents = on ? '' : 'none'; p.el.classList.toggle('is-back', !on);
    });
  }
  function draw() {
    if (!gl || gl.isContextLost()) return; gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.c, box.x * box.k, canvas.height - box.y * box.k); gl.uniform1f(U.r, box.r * box.k); gl.uniform2f(U.a, lon * D, lat * D); gl.uniform2f(U.on, tex[0], tex[1]); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(t) {
    if (dead) return; raf = requestAnimationFrame(loop); var dt = Math.min(.05, (t - last) / 1000 || 0); last = t; if (document.hidden) return;
    if (goal) { var e = 1 - Math.exp(-dt * (goal.slow ? 2.6 : 5)), dx = goal.slow ? goal.lon - lon : wrap(goal.lon - lon); lon += dx * e; lat += (goal.lat - lat) * e; if (Math.abs(dx) < .05 && Math.abs(goal.lat - lat) < .05) goal = null; dirty = true; }
    else if (!held && (Math.abs(vLon) > .5 || Math.abs(vLat) > .5)) { lon += vLon * dt; lat += vLat * dt; vLon *= Math.exp(-dt * 2.4); vLat *= Math.exp(-dt * 3.5); dirty = true; }
    lat = Math.max(-70, Math.min(70, lat)); if (dirty && box) { dirty = false; put(); draw(); }
  }
  function down(e) { if (e.button || dead) return; var r = canvas.getBoundingClientRect(), x = e.clientX - r.left - box.x, y = e.clientY - r.top - box.y; if (Math.hypot(x, y) > box.r * 1.25) return; held = { x: e.clientX, y: e.clientY, id: e.pointerId, t: performance.now() }; moved = 0; goal = null; vLon = vLat = 0; }
  function move(e) {
    if (!held || held.id !== e.pointerId) return; var dx = e.clientX - held.x, dy = e.clientY - held.y, n = performance.now(), dt = Math.max(.008, (n - held.t) / 1000), k = 57.3 / box.r; moved += Math.abs(dx) + Math.abs(dy); if (moved < 6) return;
    if (!held.on) { held.on = true; try { canvas.setPointerCapture(e.pointerId); } catch (x) { } }
    lon -= dx * k; lat += dy * k; vLon = vLon * .6 - dx * k / dt * .4; vLat = vLat * .6 + dy * k / dt * .4; held.x = e.clientX; held.y = e.clientY; held.t = n; dirty = true;
  }
  function up(e) { if (!held || held.id !== e.pointerId) return; if (performance.now() - held.t > 90) vLon = vLat = 0; if (calm) vLon = vLat = 0; held = null; }
  var root = canvas.parentNode;
  root.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
  var ro = new ResizeObserver(size); ro.observe(canvas); ro.observe(ball); pins.forEach(function (p) { p.el.addEventListener('focus', function () { if (p.el.matches(':focus-visible')) api.to(p.lon, p.lat); }); });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); canvas.classList.add('is-flat'); });
  init(); size(); raf = requestAnimationFrame(loop);
  var api = {
    to: function (a, b) { goal = { lon: a, lat: Math.max(-40, Math.min(45, b)) }; vLon = vLat = 0; if (calm) { lon = a; lat = goal.lat; goal = null; dirty = true; } }, spin: function (a, b) { goal = { lon: lon + a, lat: Math.max(-60, Math.min(60, lat + b)), slow: true }; vLon = vLat = 0; },
    dragged: function () { return moved >= 6; }, at: function () { return [wrap(lon), lat]; },
    /* 街（3D）を開く前に、この絵の分のメモリを返す */
    end: function () { dead = true; cancelAnimationFrame(raf); ro.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); if (gl) { var x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); } }
  };
  return api;
};
