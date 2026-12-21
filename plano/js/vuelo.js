/* Vuelo entre dos fotos del dron.
   El relieve del terreno se pinta con las mismas fotos, proyectadas desde donde las tomó el dron; al mover la cámara de
   un punto a otro parece que se vuela. Al empezar y al terminar, el dibujo coincide con la foto real. */
(function () {
  'use strict';
  var D = window.VUELO, ANCHO = 4096, ALTO = 2304;

  var COMUN = [
    'const vec2 CE = vec2(2048., 1152.);',
    'vec2 lente(vec2 x, vec3 J) { float q = min(dot(x, x), 1.5); return J.x * x * (1. + J.y * q + J.z * q * q); }'
  ].join('\n');
  var PROY = [
    'uniform mat3 uR; uniform vec3 uC; uniform vec3 uJ; uniform vec3 uV; uniform vec2 uS;',
    'vec4 ubica(vec3 p) {',
    '  vec3 Y = uR * (p - uC); float q = min(dot(Y.xy, Y.xy) / max(Y.z * Y.z, 1e-3), 1.5);',
    '  vec2 u = uJ.x * Y.xy * (1. + uJ.y * q + uJ.z * q * q) + CE * Y.z;',
    '  vec2 c = (u * uV.x + uV.yz * Y.z) / uS * 2. - Y.z;',
    '  return vec4(c.x, -c.y, (Y.z * 40002. - 160000.) / 39998., Y.z); }'
  ].join('\n');
  // w: cuanto manda cada foto; el fondo (terreno desde arriba + entorno de 360 grados) cubre lo que ninguna de las dos ve bien
  var PINTA = [
    'uniform sampler2D uT[2]; uniform mat3 uRf[2]; uniform vec3 uCf[2]; uniform vec3 uJf[2]; uniform vec2 uW; uniform sampler2D uO; uniform sampler2D uE; uniform vec3 uP; uniform vec4 uB; uniform float uF;',
    'vec4 de(sampler2D T, mat3 R, vec3 C, vec3 J, vec3 p, vec3 n, float v, float w) {',
    '  if (w <= 0.) return vec4(0.);',
    '  vec3 d = C - p, Y = R * -d; if (Y.z < 1.) return vec4(0.);',
    '  vec2 x = Y.xy / Y.z; if (dot(x, x) > 1.45) return vec4(0.);',
    '  vec2 u = (lente(x, J) + CE) / vec2(4096., 2304.); vec2 b = min(u, 1. - u); float e = min(b.x * 1.78, b.y);',
    '  if (e < 0.) return vec4(0.);',
    '  float L = length(d), q = J.x * max(dot(n, d) / L, .02) / L, g = max(q * q / (q * q + 6.), smoothstep(500., 1100., L) * .35);',
    '  float k = w * g * (.003 + v * v) * smoothstep(0., .06, e) + w * 1e-5; return vec4(texture(T, u).rgb * k, k); }',
    'vec3 entorno(vec3 p) { vec3 q = p - uP; return textureLod(uE, vec2(atan(q.x, q.y) / 6.2831853 + .5, (14. - degrees(atan(q.z, length(q.xy)))) / 42.), 0.).rgb; }',
    'vec3 fondo(vec3 p) {',
    '  vec2 u = vec2((p.x - uB.x) / (uB.z - uB.x), (uB.w - p.y) / (uB.w - uB.y)), b = min(u, 1. - u); float k = smoothstep(0., .06, min(b.x, b.y));',
    '  vec3 c = texture(uO, u).rgb; return k > .999 ? c : mix(entorno(p), c, k); }',
    'vec3 mezcla(vec3 p, vec3 n, vec2 v, vec3 f) {',
    '  vec4 s = de(uT[0], uRf[0], uCf[0], uJf[0], p, n, v.x, uW.x) + de(uT[1], uRf[1], uCf[1], uJf[1], p, n, v.y, uW.y);',
    '  return (s.rgb + f * uF) / (s.a + uF); }'
  ].join('\n');
  var CAB = '#version 300 es\nprecision highp float;\n';

  function bytes(b) { var s = atob(b), a = new Uint8Array(s.length), i; for (i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; }

  function programa(gl, v, f) {
    var p = gl.createProgram();
    [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].forEach(function (q) {
      var s = gl.createShader(q[0]); gl.shaderSource(s, CAB + COMUN + '\n' + q[1]); gl.compileShader(s); gl.attachShader(p, s);
    });
    gl.linkProgram(p); return p; // si quedo bien se revisa en compila(), cuando la tarjeta termine
  }

  function Vuelo(lienzo, vistas) {
    var gl = lienzo.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('sin WebGL2');
    var orden = D.orden, nV = orden.length, nx = D.nx, ny = D.ny, z0 = D.z0;
    var H = new Uint16Array(bytes(D.H).buffer), HH = new Uint16Array(bytes(D.HH).buffer), vis = bytes(D.vis), L = D.lejos, m = L.length;
    var pos = [], ind = [], i, j, n0;
    for (i = 0; i < ny; i++) for (j = 0; j < nx; j++) pos.push(D.x0 + j * D.st, D.y0 - i * D.st, z0 + H[i * nx + j] / 20);
    for (i = 0; i < ny - 1; i++) for (j = 0; j < nx - 1; j++) { n0 = i * nx + j; ind.push(n0, n0 + nx, n0 + 1, n0 + 1, n0 + nx, n0 + nx + 1); }
    var cerca = nx * ny, normal = [];
    function alto(G, w, h, i, j, e) { return G[Math.max(0, Math.min(h - 1, i)) * w + Math.max(0, Math.min(w - 1, j))] / e; }
    function empuja(a, b) { var l = Math.sqrt(a * a + b * b + 1); normal.push(Math.round(-a / l * 127), Math.round(-b / l * 127), Math.round(127 / l), 0); }
    for (i = 0; i < ny; i++) for (j = 0; j < nx; j++) empuja((alto(H, nx, ny, i, j + 1, 20) - alto(H, nx, ny, i, j - 1, 20)) / (2 * D.st), (alto(H, nx, ny, i - 1, j, 20) - alto(H, nx, ny, i + 1, j, 20)) / (2 * D.st));
    for (i = 0; i < m; i++) for (j = 0; j < m; j++) empuja((alto(HH, m, m, i, j + 1, 10) - alto(HH, m, m, i, j - 1, 10)) / (L[Math.min(m - 1, j + 1)] - L[Math.max(0, j - 1)]), (alto(HH, m, m, i - 1, j, 10) - alto(HH, m, m, i + 1, j, 10)) / (L[Math.min(m - 1, i + 1)] - L[Math.max(0, i - 1)]));
    for (i = 0; i < m; i++) for (j = 0; j < m; j++) pos.push(L[j], -L[i], z0 + HH[i * m + j] / 10);
    for (i = 0; i < m - 1; i++) for (j = 0; j < m - 1; j++) { n0 = cerca + i * m + j; ind.push(n0, n0 + m, n0 + 1, n0 + 1, n0 + m, n0 + m + 1); }

    var pT = programa(gl, PROY + '\nlayout(location=0) in vec3 p; layout(location=1) in vec2 v; layout(location=2) in vec3 n; out vec3 vp; out vec3 vn; out vec2 vv; void main() { vp = p; vv = v; vn = n; gl_Position = ubica(p); }',
      PINTA + '\nin vec3 vp; in vec3 vn; in vec2 vv; out vec4 o; void main() { o = vec4(mezcla(vp, normalize(vn), vv, fondo(vp)), 1.); }');
    var pC = programa(gl, 'void main() { vec2 q = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.); gl_Position = vec4(q, .99999, 1.); }',
      'uniform mat3 uR; uniform vec3 uC; uniform vec3 uJ; uniform vec3 uV; uniform vec2 uS; uniform float uD;\n' + PINTA +
      '\nout vec4 o; void main() { vec2 px = vec2(gl_FragCoord.x, uS.y * uD - gl_FragCoord.y) / uD; vec2 d = ((px - uV.yz) / uV.x - CE) / uJ.x, x = d;' +
      ' for (int i = 0; i < 6; i++) { float q = min(dot(x, x), 1.5); x = d / (1. + uJ.y * q + uJ.z * q * q); }' +
      ' vec3 r = normalize(vec3(x, 1.)) * uR, p = uC + r * 30000.; o = vec4(mezcla(p, -r, vec2(1.), entorno(p)), 1.); }');
    var pL = programa(gl, PROY + '\nlayout(location=0) in vec3 a; layout(location=1) in vec3 b; layout(location=2) in float g; uniform float uG; out float lado; flat out float gr;' +
      ' void main() { vec4 A = ubica(a), B = ubica(b); vec2 e = normalize((B.xy / max(B.w, 1.) - A.xy / max(A.w, 1.)) * uS + 1e-5); vec4 P = (gl_VertexID & 1) == 0 ? A : B; lado = gl_VertexID < 2 ? -1. : 1.;' +
      ' gr = g; P.xy += vec2(-e.y, e.x) * lado * uG / uS * P.w; P.z -= .004 * P.w; gl_Position = (A.w < 2. || B.w < 2.) ? vec4(2., 2., 2., 1.) : P; }',
      'in float lado; flat in float gr; uniform float uA; out vec4 o; void main() { float k = 1. - smoothstep(.45, 1., abs(lado)); vec3 c = gr > .5 ? vec3(.90, .94, .86) : vec3(.78, .90, .31); o = vec4(mix(vec3(.07, .13, .09), c, k), uA * mix(.35, gr > .5 ? .7 : 1., k)); }');

    function buf(tipo, datos) { var b = gl.createBuffer(); gl.bindBuffer(tipo, b); gl.bufferData(tipo, datos, gl.STATIC_DRAW); return b; }
    var vaT = gl.createVertexArray(); gl.bindVertexArray(vaT);
    buf(gl.ARRAY_BUFFER, new Float32Array(pos)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    var bVis = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, bVis); gl.bufferData(gl.ARRAY_BUFFER, pos.length / 3 * 4, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.UNSIGNED_BYTE, true, 4, 0);
    buf(gl.ARRAY_BUFFER, new Int8Array(normal)); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 3, gl.BYTE, true, 4, 0);
    buf(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ind));
    var seg = [], vendido = {};
    (window.MIRADOR.lotes || []).forEach(function (l) { vendido[l.n] = l.estado !== 'Disponible'; });
    Object.keys(D.lineas).forEach(function (k) { var q = D.lineas[k], n = q.length / 3, a, b; for (a = 0; a < n; a++) { b = (a + 1) % n; seg.push(q[3 * a], q[3 * a + 1], q[3 * a + 2], q[3 * b], q[3 * b + 1], q[3 * b + 2], vendido[k] ? 1 : 0); } });
    var vaL = gl.createVertexArray(); gl.bindVertexArray(vaL); buf(gl.ARRAY_BUFFER, new Float32Array(seg));
    [[0, 3, 0], [1, 3, 12], [2, 1, 24]].forEach(function (q) { gl.enableVertexAttribArray(q[0]); gl.vertexAttribPointer(q[0], q[1], gl.FLOAT, false, 28, q[2]); gl.vertexAttribDivisor(q[0], 1); });
    var vaC = gl.createVertexArray(); gl.bindVertexArray(null);

    var tex = {}, pid = {}, casas = false;
    function clave(id) { return casas && cam[id] ? id + 'c' : id; } // con las casas puestas se vuela con las otras fotos
    function pide(id) {          // carga la textura de una foto (una sola vez)
      id = clave(id);
      if (pid[id]) return pid[id];
      pid[id] = new Promise(function (ok, mal) {
        function lista() {
          var im = new Image();
          im.onload = function () { // se descomprime aparte para que la pagina no de un tiron
            (window.createImageBitmap ? window.createImageBitmap(im).catch(function () { return im; }) : Promise.resolve(im)).then(sube).catch(mal);
          };
          function sube(im) {
            if (gl.isContextLost()) throw new Error('tarjeta reiniciada');
            var t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, gl.RGB, gl.UNSIGNED_BYTE, im); if (im.close) im.close(); if (id !== 'entorno') gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, id === 'entorno' ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, id === 'entorno' ? gl.REPEAT : gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
            tex[id] = t; delete window.TEX[id]; ok();
          }
          im.onerror = mal; im.src = window.TEX[id];
        }
        if (window.TEX && window.TEX[id]) return lista();
        var s = document.createElement('script'); s.src = (window.VISOR_BASE || '') + 'datos/tex-' + id + '.js'; s.onload = lista; s.onerror = mal; document.head.appendChild(s);
      });
      pid[id].catch(function () { delete pid[id]; });
      return pid[id];
    }
    var cam = {}; vistas.forEach(function (v) { cam[v.id] = v; });
    var U = {}; function un(p, k) { var c = (p.__u = p.__u || {}); return k in c ? c[k] : (c[k] = gl.getUniformLocation(p, k)); }
    var paralelo = gl.getExtension('KHR_parallel_shader_compile'), listos = null;
    function compila() {         // espera a los programas sin congelar la pagina
      return new Promise(function (ok, mal) {
        (function mira() {
          var tres = [pT, pC, pL];
          if (gl.isContextLost()) return mal(new Error('tarjeta reiniciada'));
          if (paralelo && !tres.every(function (p) { return gl.getProgramParameter(p, paralelo.COMPLETION_STATUS_KHR); })) return setTimeout(mira, 40);
          tres.forEach(function (p) { if (!gl.getProgramParameter(p, gl.LINK_STATUS)) mal(new Error(gl.getProgramInfoLog(p) || 'programa')); }); ok();
        })();
      });
    }
    function alista(id) {        // todo lo que necesita el primer vuelo, con un dibujo a escondidas para que no de tirones
      return listos || (listos = Promise.all([compila(), pide('terreno'), pide('entorno'), pide(id)]).then(function () {
        var v = cam[id], s; prepara([id, id]); pinta({ C: v.C, R: v.R, J: v.J, s: .4, x: 0, y: 0 }, .5, 1); antes = 0; s = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
        return new Promise(function (ok) { (function mira() { if (!gl.isContextLost() && gl.clientWaitSync(s, 0, 0) === gl.TIMEOUT_EXPIRED) setTimeout(mira, 40); else ok(); })(); });
      }));
    }
    var par = [], calidad = 1, antes = 0, muestras = [], primero = 0, fija = false;
    function ajusta(ms) {        // si el equipo va lento dibuja con menos puntos; si no mejora, el tope es de la pantalla y vuelve a la nitidez completa
      if (fija || muestras.push(ms) < 14) return;
      var r = muestras.sort(function (a, b) { return a - b; })[7]; muestras = [];
      if (calidad === 1) { if (r > 24) { primero = r; calidad = .66; } }
      else { if (r > primero * .85) calidad = 1; else if (r > 24) calidad = .5; fija = true; }
    }
    function prepara(ids) {      // las dos fotos de este vuelo
      par = ids.slice(0, 2); antes = 0;
      var a = new Uint8Array(pos.length / 3 * 4).fill(255), k, c, n = cerca;
      for (c = 0; c < 2; c++) { k = orden.indexOf(par[c]); for (i = 0; i < n; i++) a[4 * i + c] = vis[nV * i + k]; }
      gl.bindBuffer(gl.ARRAY_BUFFER, bVis); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a);
    }
    function pinta(c, t, alfa) { // c: {C, R, J, s, x, y}  t: 0 foto de salida, 1 foto de llegada
      var W = lienzo.clientWidth, A = lienzo.clientHeight, ya = performance.now(), d, w, h;
      if (antes) ajusta(ya - antes);
      antes = ya; d = Math.min(window.devicePixelRatio || 1, 1.5, 1500 / W) * calidad; w = Math.round(W * d); h = Math.round(A * d);
      if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
      gl.viewport(0, 0, w, h); gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
      function camara(p) { gl.useProgram(p); gl.uniformMatrix3fv(un(p, 'uR'), true, c.R); gl.uniform3fv(un(p, 'uC'), c.C); gl.uniform3fv(un(p, 'uJ'), c.J); gl.uniform3f(un(p, 'uV'), c.s, c.x, c.y); gl.uniform2f(un(p, 'uS'), W, A); }
      function fotos(p) {
        var R = [], C = [], J = [], T = [], k = Math.min(1, Math.max(0, (t - .1) / .8)), a = Math.sin(Math.PI * Math.min(1, Math.max(0, t)));
        par.forEach(function (id, n) { var v = cam[id]; R = R.concat(v.R); C = C.concat(v.C); J = J.concat(v.J); T.push(n); gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, tex[clave(id)]); });
        gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, tex.terreno); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tex.entorno);
        gl.uniformMatrix3fv(un(p, 'uRf'), true, R); gl.uniform3fv(un(p, 'uCf'), C); gl.uniform3fv(un(p, 'uJf'), J); gl.uniform1iv(un(p, 'uT'), T); gl.uniform1i(un(p, 'uO'), 2); gl.uniform1i(un(p, 'uE'), 3);
        gl.uniform3f(un(p, 'uP'), 130, -40, 892); gl.uniform4f(un(p, 'uB'), -330, -260, 330, 320); gl.uniform1f(un(p, 'uF'), 2e-5 + .22 * a * a);
        k = k * k * (3 - 2 * k); gl.uniform2f(un(p, 'uW'), 1 - k, k);
      }
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); camara(pT); fotos(pT); gl.bindVertexArray(vaT); gl.drawElements(gl.TRIANGLES, ind.length, gl.UNSIGNED_INT, 0);
      camara(pC); fotos(pC); gl.uniform1f(un(pC, 'uD'), d); gl.bindVertexArray(vaC); gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (alfa > 0) { gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); camara(pL); gl.uniform1f(un(pL, 'uA'), alfa); gl.uniform1f(un(pL, 'uG'), 3.2); gl.bindVertexArray(vaL); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, seg.length / 7); gl.depthMask(true); }
      gl.bindVertexArray(null);
    }
    function suelo(E, N) { var x = (E - D.x0) / D.st, y = (D.y0 - N) / D.st; if (x < 0 || y < 0 || x > nx - 1 || y > ny - 1) return -1e9; return z0 + H[Math.round(y) * nx + Math.round(x)] / 20; }
    this.pide = pide; this.alista = alista; this.calidad = function () { return [calidad, primero, fija]; }; this.lista = function (id) { return !!tex[clave(id)]; }; this.conCasas = function (si) { casas = si; }; this.prepara = prepara; this.pinta = pinta; this.suelo = suelo; this.gl = gl;
  }

  /* Giro de la cámara como rumbo, cabeceo y ladeo: así el horizonte no se tumba en el camino. */
  Vuelo.angulos = function (R) {
    var x = R.slice(0, 3), f = R.slice(6, 9), y = Math.atan2(f[0], f[1]), p = Math.asin(f[2]), x0 = [Math.cos(y), -Math.sin(y), 0], y0 = [f[1] * x0[2] - f[2] * x0[1], f[2] * x0[0] - f[0] * x0[2], f[0] * x0[1] - f[1] * x0[0]];
    return [y, p, Math.atan2(x[0] * y0[0] + x[1] * y0[1] + x[2] * y0[2], x[0] * x0[0] + x[1] * x0[1] + x[2] * x0[2])];
  };
  Vuelo.matriz = function (a) {
    var y = a[0], p = a[1], r = a[2], f = [Math.sin(y) * Math.cos(p), Math.cos(y) * Math.cos(p), Math.sin(p)], x0 = [Math.cos(y), -Math.sin(y), 0], y0 = [f[1] * x0[2] - f[2] * x0[1], f[2] * x0[0] - f[0] * x0[2], f[0] * x0[1] - f[1] * x0[0]], c = Math.cos(r), s = Math.sin(r);
    return [c * x0[0] + s * y0[0], c * x0[1] + s * y0[1], c * x0[2] + s * y0[2], c * y0[0] - s * x0[0], c * y0[1] - s * x0[1], c * y0[2] - s * x0[2], f[0], f[1], f[2]];
  };
  window.VueloDron = Vuelo;
})();
