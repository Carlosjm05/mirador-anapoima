/* Visor de lotes desde el aire · Condominio Mirador de Anapoima
   Lee los mismos datos del sitio (window.MIRADOR) y las vistas calculadas (window.VISTAS). */
(function () {
  'use strict';
  var M = window.MIRADOR, CFG = M.cfg || {}, VISTAS = window.VISTAS, WA = CFG.wa || '573183334706', PCT = CFG.inicialPct || 0.2, CI_MIN = CFG.inicialMin || 44000000, PAGOS = CFG.pagos || '../../rediseno/sitio/index.html', AN = 4096, AL = 2304, NS = 'http://www.w3.org/2000/svg';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var q = new URLSearchParams(location.search), quieto = matchMedia('(prefers-reduced-motion: reduce)'), chico = matchMedia('(max-width: 860px)');
  var visor = $('#visor'), cFoto = $('#cuadro-foto'), foto = $('#foto'), sale = $('#foto-sale'), lado = $('#foto-lado'), trazos = $('#trazos'), gL = $('#trazos-lotes'), gZ = $('#trazos-zonas'), rot = $('#rotulos'), ave = $('#ave'), lienzo = $('#vuelo'), rayas = $('#rayas'), marcador = $('#marcador'), gC = $('#trazos-casas'), modo = $('#modo');
  var lotes = {}, vistas = {}, actual = null, elegido = null, filtro = 'todos', area = null, V = { s: 1, x: 0, y: 0 };
  var volando = false, destino = null, pendiente = null, motor = null, anima = 0, cargadas = {}, rotulos = [], grupos = {}, espera = 0, encima = null, estorbos = null, cambioTam = false;
  var CASAS = window.CASAS || {}, casas = false, porPoner = null, evita = null, mismaFoto = false; // «Con casas»: la misma foto con una casa dibujada en cada lote
  var ENFOQUE = { '0407': 0.47 }; // en pantallas angostas esta foto se centra en la porteria (0 izquierda, 1 derecha)

  M.lotes.forEach(function (l) { lotes[l.n] = l; });
  VISTAS.forEach(function (v, i) { v.i = i; vistas[v.id] = v; });

  function valor(l) { return l.precio || l.area * M.precioM2; }
  function m2(n) { return n.toLocaleString('es-CO') + ' m²'; }
  function wa(t) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent('Hola 👋 Vengo del sitio web del Condominio Mirador de Anapoima. ' + t); }
  function libre(l) { return l.estado === 'Disponible'; }
  function pesos(n) { return '$' + Math.round(n).toLocaleString('es-CO'); }
  function entre(min, v, max) { return Math.max(min, Math.min(max, v)); }
  function suave(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function el(n, at, p) { var e = document.createElementNS(NS, n), k; for (k in at) e.setAttribute(k, at[k]); if (p) p.appendChild(e); return e; }

  /* ---------- encuadre ---------- */
  function caja() { return { w: cFoto.clientWidth, h: cFoto.clientHeight }; }
  function enGrande() { return visor.dataset.grande !== 'plano'; }
  function util() { // la parte de la foto que no tapan el panel ni las barras
    var c = caja();
    if (!enGrande()) return { x: 0, y: 0, w: c.w, h: c.h };
    var a = modo.hidden ? 0 : modo.offsetTop + $('.modo__botones').offsetHeight; // debajo del boton «Hoy / Con casas»
    if (chico.matches) return visor.classList.contains('abierto') ? { x: 0, y: a, w: c.w, h: Math.max(110, c.h - a - $('#panel').offsetHeight) } : { x: 0, y: a + 10, w: c.w, h: c.h - a - 185 };
    var p = orilla(); return { x: p, y: 20, w: c.w - p - (elegido ? $('#cuadro-plano').offsetWidth * 0.45 : 0), h: c.h - 120 }; // con un lote elegido deja libre el lado del plano pequeno
  }
  function minimo() { var c = caja(); return Math.max(c.w / AN, (c.h - tapado()) / AL); }
  function maximo() { return Math.max(minimo() * 1.6, (vistas[actual] && vistas[actual].ene) ? 0.95 : 1.5); }
  function sujetaS(s) { return Math.max(minimo(), Math.min(maximo(), s)); }
  function tapado() { return chico.matches && enGrande() && visor.classList.contains('abierto') ? Math.max(0, $('#panel').offsetHeight - (elegido ? 0 : 26)) : 0; } // en el celular la ficha cubre la parte de abajo: la foto puede subir hasta ahi
  function orilla() { return !chico.matches && enGrande() && visor.classList.contains('abierto') ? $('#panel').offsetWidth + 2 * $('#panel').offsetLeft : 0; } // en computador la foto puede correrse hasta el borde del panel, para ver lo que el tapa
  function sujeta(v) { var c = caja(); c.h -= tapado(); v.s = sujetaS(v.s); v.x = Math.min(orilla(), Math.max(c.w - AN * v.s, v.x)); v.y = Math.min(techo(), Math.max(c.h - AL * v.s, v.y)); return v; }
  function techo() { return chico.matches && enGrande() && elegido && visor.classList.contains('abierto') && !modo.hidden ? modo.offsetTop + $('.modo__botones').offsetHeight + 6 : 0; } // en el celular, con un lote elegido, la foto puede bajar hasta debajo de los botones de arriba si el lote queda pegado al borde

  function centro(id, s, u) { // la ventana que muestra mas lotes con su numero, para que en el celular no quede solo monte
    var v = vistas[id], c = caja(), a = 0, x = 0, y = 0, L = [], mejor = -1, r, i, j, px, py, X0 = c.w - AN * s, Y0 = c.h - tapado() - AL * s;
    Object.keys(v.lotes).forEach(function (k) { var l = v.lotes[k], p = Math.sqrt(l.a); if (k[0] === 'z') return; a += p; x += l.c[0] * p; y += l.c[1] * p; if (l.r * s > 7) L.push([l.c[0] * s, l.c[1] * s, Math.sqrt(Math.min(l.r * s, 36))]); });
    if (!a) return [AN / 2, AL / 2];
    x = u.x + u.w / 2 - x / a * s; y = u.y + u.h / 2 - y / a * s; r = [x, y];
    if (ENFOQUE[id] && X0 < -40) r = [u.x + u.w / 2 - ENFOQUE[id] * AN * s, y];
    else for (i = 0; i <= 24; i++) for (j = 0; j <= 8; j++) {
      px = X0 * i / 24; py = Y0 * j / 8; a = 0;
      L.forEach(function (l) { if (l[0] + px > u.x + 14 && l[0] + px < u.x + u.w - 14 && l[1] + py > u.y + 14 && l[1] + py < u.y + u.h - 14) a += l[2]; });
      a -= (Math.abs(px - entre(X0, x, 0)) + Math.abs(py - entre(Y0, y, 0))) * 0.012; if (a > mejor) { mejor = a; r = [px, py]; }
    }
    return [(u.x + u.w / 2 - r[0]) / s, (u.y + u.h / 2 - r[1]) / s];
  }
  function marcoDe(d) { // rectangulo que ocupa el lote en la foto, para que al elegirlo quepa completo
    if (!d.q) { var k = d.p.match(/-?[\d.]+/g).map(Number), x = k.filter(function (_, i) { return i % 2 === 0; }), y = k.filter(function (_, i) { return i % 2; }); d.q = [entre(0, Math.min.apply(0, x), AN), entre(0, Math.min.apply(0, y), AL), entre(0, Math.max.apply(0, x), AN), entre(0, Math.max.apply(0, y), AL)]; }
    return d.q;
  }
  function encuadre(id, n) { // como se ve la foto al llegar; si hay lote, acercada a el
    var previo = actual, u = util(), v = vistas[id], s, p, r;
    actual = id;
    if (n && v.lotes[n]) { r = marcoDe(v.lotes[n]); p = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2]; s = Math.min(u.w * (chico.matches ? 0.88 : 0.6) / (r[2] - r[0] || 1), u.h * (chico.matches ? 0.66 : 0.56) / (r[3] - r[1] || 1), v.ene ? 0.62 : 0.8); } else { s = minimo(); p = centro(id, s, u); }
    s = sujetaS(s); r = sujeta({ s: s, x: u.x + u.w / 2 - p[0] * s, y: u.y + u.h / 2 - p[1] * s });
    actual = previo; return r;
  }
  function pon() {
    var c = caja();
    foto.style.transform = 'translate(' + V.x + 'px,' + V.y + 'px) scale(' + V.s + ')';
    lado.hidden = V.x <= 0; // detras del panel la foto sigue como en un espejo, para que no se vea un hueco
    if (V.x > 0) { if (lado.src !== foto.src) lado.src = foto.src; lado.style.transform = 'translate(' + (V.x + 1) + 'px,' + V.y + 'px) scale(' + -V.s + ',' + V.s + ')'; }
    if (mismaFoto) sale.style.transform = foto.style.transform;
    trazos.setAttribute('viewBox', (-V.x / V.s) + ' ' + (-V.y / V.s) + ' ' + (c.w / V.s) + ' ' + (c.h / V.s));
    rayas.setAttribute('patternTransform', 'scale(' + (1 / V.s) + ') rotate(45)');
    ponRotulos(); ponAve(); nitidez();
  }
  function tapan() { // lo que hay encima de la foto: ahi no va ningun numero
    if (estorbos) return estorbos;
    estorbos = [];
    if (enGrande()) ['#panel', '.miradas__barra', '#tira', '#cuadro-plano', '.lupa', '#abre-lotes', '.modo__botones', '#modo-nota'].forEach(function (s) {
      var e = $(s), x = 0, y = 0, o = e, ab = visor.classList.contains('abierto');
      if (!e.offsetWidth || (s === '#panel' && !ab) || (s === '#abre-lotes' && ab)) return;
      while (o && o !== visor) { x += o.offsetLeft; y += o.offsetTop; o = o.offsetParent; }
      estorbos.push([x, y, x + e.offsetWidth, y + e.offsetHeight]);
    });
    return estorbos;
  }
  function remide() { estorbos = null; ponRotulos(); ponAve(); }
  function puntos(o, fino) { // sitios posibles para el numero dentro del lote: [x, y, distancia al lindero]
    if (o.p && !fino) return o.p;
    var an = o.an || (o.an = o.d.p.split('M').slice(1).map(function (t) { var n = t.match(/-?[\d.]+/g).map(Number), g = [], i; for (i = 0; i < n.length; i += 2) g.push([n[i], n[i + 1]]); return g; })), m = fino || marcoDe(o.d), i, j, L = [];
    for (i = 0; i < 15; i++) for (j = 0; j < 15; j++) {
      var x = m[0] + (m[2] - m[0]) * (i + 0.5) / 15, y = m[1] + (m[3] - m[1]) * (j + 0.5) / 15, d = 1e9, si = false;
      an.forEach(function (g) {
        for (var a = 0, b = g.length - 1; a < g.length; b = a++) {
          var p = g[a], q = g[b], ux = q[0] - p[0], uy = q[1] - p[1], t = entre(0, ((x - p[0]) * ux + (y - p[1]) * uy) / (ux * ux + uy * uy || 1), 1);
          if ((p[1] > y) !== (q[1] > y) && x < ux * (y - p[1]) / uy + p[0]) si = !si;
          d = Math.min(d, Math.hypot(x - p[0] - ux * t, y - p[1] - uy * t));
        }
      });
      if (si) L.push([x, y, d]);
    }
    if (!fino) o.p = L;
    return L;
  }
  function letra(o, r) { return o.zona ? entre(12, r * 0.2, 16) : entre(11, r * 0.62, 21); }
  function cabe(o, p) { // cuanto espacio libre hay alrededor; 0 si el texto se corta
    var r = p[2] * V.s, f, w, h, x = p[0] * V.s + V.x, y = p[1] * V.s + V.y, c = tapan().caja, e = r, i, t;
    if (r < (o.zona ? 22 : 7)) return 0;
    e = Math.min(e, x, y, c.w - x, c.h - y);
    for (i = 0; i < estorbos.length; i++) { t = estorbos[i]; e = Math.min(e, Math.max(t[0] - x, x - t[2], t[1] - y, y - t[3])); }
    if (e < 7) return 0;
    f = letra(o, e); w = o.largo * f + 2; h = (o.zona ? 1.15 : 0.42) * f + 2;
    w += 6; h += 5; // aire contra el panel, las barras y el borde
    if (x - w < 0 || y - h < 0 || x + w > c.w || y + h > c.h) return 0;
    for (i = 0; i < estorbos.length; i++) { t = estorbos[i]; if (x + w > t[0] && x - w < t[2] && y + h > t[1] && y - h < t[3]) return 0; }
    if (evita) for (i = 0; i < evita.length; i++) { t = evita[i]; if (x + w - 6 > t[0] * V.s + V.x && x - w + 6 < t[2] * V.s + V.x && y + h - 5 > t[1] * V.s + V.y && y - h + 5 < t[3] * V.s + V.y) return 0; }
    t = estorbos.ave; w -= 6; h -= 5; if (t && o.n !== elegido && x + w > t[0] && x - w < t[2] && y + h > t[1] && y - h < t[3]) return 0;
    p[3] = f; return e;
  }
  function sitio(o) { // con las casas puestas, el numero busca un lugar al lado del techo
    var r; if (!casas || !o.casas || !o.casas.length) return busca(o);
    evita = o.casas; r = busca(o); evita = null; return r || busca(o);
  }
  function busca(o) { // el centro del lote si se ve; si lo tapa algo, la parte libre del mismo lote
    var b = [o.d.c[0], o.d.c[1], o.d.r, 0], q = cabe(o, b), k, mejor, m = marcoDe(o.d), c = estorbos.caja;
    if (q) { o.en = null; return b; }
    if (o.d.r * V.s < 7 || m[2] * V.s + V.x < 0 || m[0] * V.s + V.x > c.w || m[3] * V.s + V.y < 0 || m[1] * V.s + V.y > c.h) { o.en = null; return null; }
    k = o.en ? cabe(o, o.en) : 0; mejor = o.en;
    function mira(p) { var z = cabe(o, p); if (z > k * (o.en ? 1.5 : 1)) { k = z; mejor = p; } }
    puntos(o).forEach(mira);
    if (!k) puntos(o, [Math.max(m[0], -V.x / V.s), Math.max(m[1], -V.y / V.s), Math.min(m[2], (c.w - V.x) / V.s), Math.min(m[3], (c.h - V.y) / V.s)]).forEach(mira); // se asoma por un hueco angosto
    return (o.en = k ? mejor : null);
  }
  function ponRotulos() {
    tapan().caja = caja(); estorbos.ave = null;
    rotulos.sort(function (a, b) { return (b.n === elegido) - (a.n === elegido); }).forEach(function (o) {
      var p = sitio(o), ver = !!p, f;
      if (!ver && o.n && (o.n === elegido || o.n === encima)) { p = [o.d.c[0], o.d.c[1], o.d.r]; ver = true; }
      if (ver !== o.ver) { o.e.style.display = ver ? '' : 'none'; o.ver = ver; }
      o.q = p; if (!ver) return;
      if (elegido && o.n === elegido && !volando && enGrande()) { f = alLado(p, o.d.r); estorbos.ave = [f[0] + 4, f[1] + 4, f[0] + f[2] - 4, f[1] + f[2] - 4]; } // el numero que queda bajo el colibri no se muestra
      f = p[3] || letra(o, p[2] * V.s); o.e.style.fontSize = (o.n && o.n === encima ? Math.max(14, f) : f) + 'px';
      o.e.style.transform = 'translate(' + (p[0] * V.s + V.x) + 'px,' + (p[1] * V.s + V.y) + 'px) translate(-50%,-50%)';
    });
  }
  function alLado(p, radio) { // sitio del colibri al lado del numero: [x, y, ancho, si va a la izquierda]
    var c = caja(), t = ave.offsetWidth, r = Math.min(radio * V.s, 60), x0 = p[0] * V.s + V.x, y0 = p[1] * V.s + V.y, x = x0 + Math.max(16, r * 0.5), y = y0 - Math.max(20, r * 0.6) - t, izq = x + t > c.w - 8;
    if (izq) x = x0 - Math.max(16, r * 0.5) - t; // junto al borde se pone del otro lado del numero
    if (y < 8 && y0 > 0) { y = 8; if (!izq && x < x0 + 26) x = x0 + 26; }
    return [x, y, t, izq];
  }
  function ponAve() {
    if (volando) return;
    var d = elegido && vistas[actual] && vistas[actual].lotes[elegido], si = !!d && enGrande(), a, p, o = si && rotulos.filter(function (a) { return a.n === elegido; })[0];
    ave.classList.toggle('esta', si); marcador.classList.toggle('visible', si); if (!si) return;
    p = (o && o.q) || d.c; marcador.style.transform = 'translate(' + (p[0] * V.s + V.x) + 'px,' + (p[1] * V.s + V.y) + 'px)';
    a = alLado(p, d.r); ave.classList.toggle('mira-derecha', a[3]); ave.style.transform = 'translate(' + a[0] + 'px,' + a[1] + 'px)';
  }
  function lleva(a, ms) { // mueve el encuadre con suavidad
    cancelAnimationFrame(anima); a = sujeta(a);
    if (quieto.matches || !ms) { V = a; return pon(); }
    var c = caja(), b = { s: V.s, x: V.x, y: V.y }, t0 = performance.now(), cx = c.w / 2, cy = c.h / 2, p0 = [(cx - b.x) / b.s, (cy - b.y) / b.s], p1 = [(cx - a.x) / a.s, (cy - a.y) / a.s];
    function paso(t) {
      var k = suave(Math.max(0, Math.min(1, (t - t0) / ms))), s = Math.exp(Math.log(b.s) + (Math.log(a.s) - Math.log(b.s)) * k), g = Math.abs(a.s - b.s) < 1e-6 ? k : (1 / b.s - 1 / s) / (1 / b.s - 1 / a.s);
      V = { s: s, x: cx - (p0[0] + (p1[0] - p0[0]) * g) * s, y: cy - (p0[1] + (p1[1] - p0[1]) * g) * s }; pon();
      if (t - t0 < ms) anima = requestAnimationFrame(paso); else { V = a; pon(); }
    }
    anima = requestAnimationFrame(paso);
  }

  /* ---------- fotos ---------- */
  function con(v) { return casas && CASAS[v.id] ? '-casas' : ''; }
  function mini(v) { return 'fotos/' + v.id + con(v) + '-mini.webp'; }
  function archivo(v, grande) { return 'fotos/' + v.id + con(v) + (v.ene ? '-1920' : grande ? '-4096' : '-2048') + '.webp'; }
  function carga(src) {
    if (!cargadas[src]) cargadas[src] = new Promise(function (ok, mal) {
      var i = new Image();
      i.onload = function () { if (!i.decode) return ok(src); i.decode().then(function () { ok(src); }, function () { ok(src); }); setTimeout(function () { ok(src); }, 350); };
      i.onerror = function () { delete cargadas[src]; mal(new Error(src)); };
      i.src = src;
    });
    return cargadas[src];
  }
  function baja(v) { // si la foto no llega (red caida), sirve la copia pequena mientras tanto
    var p = window.TEX && window.TEX[v.id + (con(v) ? 'c' : '')], m = mini(v);
    return carga(archivo(v)).catch(function () { return p || carga(m); });
  }
  function nitidez() { // pide la foto de 4096 solo cuando el acercamiento la aprovecha
    var v = vistas[actual];
    if (!v || v.ene || volando || foto.dataset.g === v.id || AN * V.s * Math.min(devicePixelRatio || 1, 2) < 2048 * 1.18) return;
    clearTimeout(espera);
    espera = setTimeout(function () { var id = actual, si = casas; carga(archivo(vistas[id], true)).then(function (src) { if (actual === id && casas === si && !volando) { foto.src = src; foto.dataset.g = id; } }).catch(function () {}); }, 260);
  }

  /* ---------- lotes sobre la foto ---------- */
  function dibuja(id) {
    var v = vistas[id], T = (casas && CASAS[id]) || {}, cajas = {}; gL.textContent = gZ.textContent = gC.textContent = rot.textContent = ''; rotulos = []; grupos = {};
    Object.keys(T).forEach(function (k) { cajas[k] = marcoDe({ p: T[k] }); var g = el('g', { class: 'lote casa' }, gC); g.dataset.n = k; el('path', { d: T[k] }, g); });
    $('#solo-foto path').setAttribute('d', 'M0,0H4096V2304H0Z' + Object.keys(T).map(function (k) { return T[k]; }).join('')); // los linderos pasan por detras de las casas
    Object.keys(v.lotes).forEach(function (k) {
      var d = v.lotes[k], z = k.slice(0, 2) === 'z:', l = z ? M.zonas.filter(function (a) { return a.id === k.slice(2); })[0] : lotes[k], g, e;
      if (!l) return;
      g = el('g', z ? { class: 'zona' } : { class: 'lote', 'data-e': l.estado }, z ? gZ : gL);
      if (!z) { el('path', { class: 'halo', d: d.p }, g); g.dataset.n = k; grupos[k] = g; }
      el('path', { class: 'linea', d: d.p }, g);
      e = document.createElement('span'); e.className = 'rotulo' + (z ? ' zona' : libre(l) ? '' : ' no'); e.textContent = z ? l.nombre : k; if (z) { var sm = document.createElement('small'); sm.textContent = m2(l.area); e.appendChild(sm); } rot.appendChild(e);
      rotulos.push({ e: e, d: d, n: z ? null : +k, zona: z, largo: z ? l.nombre.length * 0.29 : k.length * 0.31, casas: Object.keys(cajas).filter(function (c) { var a = cajas[c], b = marcoDe(d); return a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1]; }).map(function (c) { return cajas[c]; }) });
    });
    pinta();
  }
  function pasa(l) { return (filtro === 'todos' || filtro === l.estado) && (!area || (l.area >= area[0] && l.area < area[1])); }
  function pinta() { // estados: elegido y filtro
    Object.keys(grupos).forEach(function (k) { grupos[k].classList.toggle('elegido', +k === elegido); grupos[k].classList.toggle('apagado', !pasa(lotes[k]) && +k !== elegido); });
    if (elegido && grupos[elegido]) gL.appendChild(grupos[elegido]);
    rotulos.forEach(function (o) { if (o.n) o.e.classList.toggle('apagado', !pasa(lotes[o.n]) && o.n !== elegido); });
    $$('.casa').forEach(function (g) { var n = +g.dataset.n; g.classList.toggle('elegida', n === elegido); g.classList.toggle('apagado', !pasa(lotes[n]) && n !== elegido); }); // la casa que le toca al lote elegido
    $$('.p-lote').forEach(function (g) { var n = +g.dataset.n; g.classList.toggle('elegido', n === elegido); g.classList.toggle('apagado', !pasa(lotes[n]) && n !== elegido); });
    $$('#numeros button').forEach(function (b) { b.classList.toggle('apagado', !pasa(lotes[b.dataset.n])); });
  }

  /* ---------- volar de una foto a otra ---------- */
  function arranca() {
    if (motor !== null) return motor;
    try { motor = q.get('vuelo') === '0' ? false : new window.VueloDron(lienzo, VISTAS); if (motor) motor.conCasas(casas); } catch (e) { motor = false; console.info('Sin vuelo 3D:', e.message); }
    return motor;
  }
  var caidas = 0; // si la tarjeta grafica se reinicia, el vuelo vuelve a armarse solo; a la tercera se queda con el cambio suave
  lienzo.addEventListener('webglcontextlost', function (e) { e.preventDefault(); motor = false; caidas++; });
  lienzo.addEventListener('webglcontextrestored', function () { if (caidas < 3) motor = null; });
  function plazo(p, ms) { return Promise.race([p, new Promise(function (_, mal) { setTimeout(function () { mal(new Error('tarde')); }, ms); })]); }
  function rotula(id) {
    var v = vistas[id];
    $('#vista-nombre').textContent = v.nombre;
    $('#vista-dato').textContent = !enGrande() ? (chico.matches ? 'Desliza y toca un lote o una pluma' : 'Toca una pluma blanca para ver desde ahí') : v.ene ? 'Foto de enero, sin las vías' : 'Foto de octubre de 2026';
    foto.alt = 'Foto del dron: ' + v.nombre;
    $$('#tira [data-id]').forEach(function (b) {
      if (b.dataset.id !== id) return b.removeAttribute('aria-current');
      b.setAttribute('aria-current', 'true'); var o = $('#tira ol'); o.scrollTo({ left: b.parentNode.offsetLeft - o.clientWidth / 2 + 69, behavior: quieto.matches ? 'auto' : 'smooth' });
    });
    $$('.petalo').forEach(function (g) { g.classList.toggle('esta', g.dataset.id === id); });
    $$('#f-vistas button').forEach(function (b) { if (b.dataset.id === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    $('#aviso').textContent = v.nombre + '. ' + $('#vista-dato').textContent;
  }
  function ir(id, n) {
    if (volando) { pendiente = [id, n]; return; }
    if (id === actual) return lleva(encuadre(id, n), 620);
    var de = vistas[actual], a = vistas[id], lista = baja(a), m = !quieto.matches && enGrande() && arranca(), meta, tx;
    cancelAnimationFrame(anima); clearTimeout(espera); volando = true; destino = id; lista.catch(function () {});
    tx = m ? plazo(Promise.all([m.alista(de.id), m.pide(de.id), m.pide(id)]), 2600) : Promise.reject(new Error('sin vuelo'));
    rotula(id); meta = encuadre(id, n);
    tx.then(function () { return vuela(m, de, a, meta, lista); }, function () { return funde(a, meta, lista); }).then(function () {
      volando = false; destino = null; visor.classList.remove('vuela'); if (cambioTam) { cambioTam = false; estorbos = null; V = encuadre(actual, elegido); } pon(); marca(); cercanas();
      if (porPoner !== null) { var si = porPoner; porPoner = null; ponCasas(si); }
      if (pendiente) { var p = pendiente; pendiente = null; ir(p[0], p[1]); }
    });
  }
  function asienta(a, meta, src) { actual = a.id; foto.src = src; foto.dataset.g = ''; dibuja(a.id); V = sujeta(meta); pon(); }
  function funde(a, meta, lista) { // sin WebGL o con movimiento reducido: un fundido
    return lista.then(function (src) {
      clearTimeout(quitaSale); mismaFoto = false; sale.src = foto.src; sale.style.transform = foto.style.transform; sale.style.opacity = 1; sale.hidden = false; asienta(a, meta, src); mapa(a, a, 1);
      return new Promise(function (ok) { requestAnimationFrame(function () { requestAnimationFrame(function () { sale.style.opacity = 0; setTimeout(function () { sale.hidden = true; ok(); }, quieto.matches ? 30 : 480); }); }); });
    }).catch(function () { mapa(vistas[actual], vistas[actual], 1); rotula(actual); });
  }
  function ponCasas(si) { // cambia la foto de hoy por la misma foto con las casas, sin mover el encuadre
    if (volando) { porPoner = si; marcaModo(si); return; }
    marcaModo(si); if (si === casas) return;
    casas = si; visor.classList.toggle('con-casas', si); if (motor) motor.conCasas(si); estorbos = null; clearTimeout(espera);
    $$('#tira [data-id] img, #f-vistas [data-id] img').forEach(function (i) { i.src = mini(vistas[i.parentNode.dataset.id]); });
    var id = actual, antes = foto.src; modo.setAttribute('aria-busy', 'true'); marca();
    baja(vistas[id]).then(function (src) {
      if (casas !== si) return;
      modo.removeAttribute('aria-busy'); if (actual !== id || volando) return;
      sale.hidden = true; sale.src = antes; sale.style.transform = foto.style.transform; sale.style.opacity = 1; sale.hidden = false; mismaFoto = true;
      foto.src = src; foto.dataset.g = ''; dibuja(id); pon();
      (foto.decode ? foto.decode().catch(function () {}) : Promise.resolve()).then(function () { requestAnimationFrame(function () { requestAnimationFrame(function () { sale.style.opacity = 0; clearTimeout(quitaSale); quitaSale = setTimeout(function () { mismaFoto = false; sale.hidden = true; cercanas(); }, quieto.matches ? 30 : 520); }); }); });
    }).catch(function () { modo.removeAttribute('aria-busy'); });
  }
  var quitaSale = 0;
  function marcaModo(si) {
    $$('[data-modo]').forEach(function (b) { b.setAttribute('aria-pressed', (b.dataset.modo === 'casas') === si); }); $('#modo-nota').hidden = !si;
  }
  function vuela(m, de, a, meta, lista) {
    var K = window.VueloDron, g0 = K.angulos(de.R), g1 = K.angulos(a.R), dy = g1[0] - g0[0], d = [a.C[0] - de.C[0], a.C[1] - de.C[1], a.C[2] - de.C[2]], L = Math.hypot(d[0], d[1], d[2]), v0 = { s: V.s, x: V.x, y: V.y }, c = caja(), u = util();
    while (dy > Math.PI) dy -= 2 * Math.PI;
    while (dy < -Math.PI) dy += 2 * Math.PI;
    var ms = entre(1300, 900 + L * 3.2 + Math.abs(dy) * 520, 3000), alza = entre(0, L * 0.16, 60), t0 = 0, der = dy > 0;
    var p0 = [(c.w / 2 - v0.x) / v0.s, (c.h / 2 - v0.y) / v0.s], p1 = [(c.w / 2 - meta.x) / meta.s, (c.h / 2 - meta.y) / meta.s];
    m.prepara([de.id, a.id]);
    function cuadro(t) {
      var k = suave(t), arco = Math.sin(Math.PI * k), s = Math.exp(Math.log(v0.s) + (Math.log(meta.s) - Math.log(v0.s)) * k), px = p0[0] + (p1[0] - p0[0]) * k, py = p0[1] + (p1[1] - p0[1]) * k;
      var C = [de.C[0] + d[0] * k, de.C[1] + d[1] * k, de.C[2] + d[2] * k + alza * arco], su = m.suelo(C[0], C[1]) + 22 * arco, ta = ave.offsetWidth;
      if (C[2] < su) C[2] = su;
      m.pinta({ C: C, R: K.matriz([g0[0] + dy * k, g0[1] + (g1[1] - g0[1]) * k, g0[2] + (g1[2] - g0[2]) * k]), J: de.J.map(function (j, i) { return j + (a.J[i] - j) * k; }), s: s, x: c.w / 2 - px * s, y: c.h / 2 - py * s }, k, entre(0, Math.min(t / 0.12, (1 - t) / 0.12), 1) * 0.95);
      mapa(de, a, k);
      ave.style.transform = 'translate(' + (u.x + u.w / 2 - ta / 2 + (der ? 1 : -1) * arco * 46) + 'px,' + (u.y + u.h * 0.5 - ta / 2 + Math.sin(t * 9) * 7) + 'px) scale(' + (1 + arco * 0.25) + ')';
    }
    return new Promise(function (ok) {
      cuadro(0); visor.classList.add('vuela'); ave.classList.toggle('mira-derecha', der); ave.classList.add('esta');
      requestAnimationFrame(function paso(t) {
        if (!t0) t0 = t + 60;
        var rota = m.gl.isContextLost(), k = rota ? 1 : entre(0, (t - t0) / ms, 1); if (rota) visor.classList.remove('vuela'); else cuadro(k);
        if (k < 1) return requestAnimationFrame(paso);
        lista.then(function (src) { asienta(a, meta, src); return foto.decode ? foto.decode().catch(function () {}) : null; }, function () { mapa(de, de, 1); rotula(de.id); pon(); }).then(function () { requestAnimationFrame(function () { setTimeout(ok, 30); }); });
      });
    });
  }
  function cercanas() { // deja lista la vista siguiente
    var s = VISTAS[(vistas[actual].i + 1) % VISTAS.length];
    setTimeout(function () { if (volando || (navigator.connection && navigator.connection.saveData)) return; carga(archivo(s)).catch(function () {}); if (motor) motor.pide(s.id).catch(function () {}); }, 700);
  }

  /* ---------- plano ---------- */
  var haz = $('#plano-haz'), avePlano = $('#plano-ave');
  function mapa(a, b, k) {
    var x = a.px[0] + (b.px[0] - a.px[0]) * k, y = a.px[1] + (b.px[1] - a.px[1]) * k, d = b.rumbo - a.rumbo, R = 430, r, f, e;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    r = (a.rumbo + d * k) * Math.PI / 180; f = (a.fov + (b.fov - a.fov) * k) * Math.PI / 360;
    function p(g) { return (Math.sin(g) * R).toFixed(1) + ',' + (-Math.cos(g) * R).toFixed(1); }
    haz.setAttribute('d', 'M0,0L' + p(r - f) + 'A' + R + ',' + R + ' 0 0 1 ' + p(r + f) + 'Z'); haz.setAttribute('transform', 'translate(' + x + ',' + y + ')');
    e = enGrande() ? 1 : 0.55; avePlano.setAttribute('transform', 'translate(' + x + ',' + y + ') scale(' + (Math.sin(r) > 0 ? -e : e) + ',' + e + ')');
  }
  function armaPlano() {
    $('#plano-borde').setAttribute('d', M.borde); $('#plano-vias').setAttribute('d', M.vias);
    M.lotes.forEach(function (l) { var e = el('g', { class: 'p-lote', 'data-e': l.estado }, $('#plano-lotes')); e.dataset.n = l.n; el('polygon', { points: l.pol }, e); el('text', { x: l.x, y: l.y }, e).textContent = l.n; });
    M.zonas.forEach(function (z) { var e = el('g', { class: 'p-zona' }, $('#plano-zonas')); el('polygon', { points: z.pol }, e); if (z.fig) el('path', { d: z.fig }, e); el('text', { x: z.tx, y: z.ty, 'text-anchor': z.ancla || 'middle' }, e).textContent = z.nombre; el('text', { class: 'p-zona__area', x: z.tx, y: z.ty + 21, 'text-anchor': z.ancla || 'middle' }, e).textContent = m2(z.area); });
    var puestas = [];
    function sitioPluma(v) { // a que distancia del punto va la pluma, sin taparle el numero a un lote ni pisar otra pluma
      var a = v.rumbo * Math.PI / 180, mejor = 0, m = -1e9;
      [46, 60, 74, 88, 34, 102, 118, 134, 150, 166].forEach(function (d, i) {
        var x = v.px[0] + Math.sin(a) * d, y = v.px[1] - Math.cos(a) * d, k = 60;
        M.lotes.forEach(function (l) { k = Math.min(k, Math.hypot(l.x - x, l.y - y) * 1.35); }); puestas.forEach(function (p) { k = Math.min(k, Math.hypot(p[0] - x, p[1] - y)); });
        k = Math.min(k, 46) - i * 0.6; if (k > m) { m = k; mejor = [d, x, y]; }
      });
      puestas.push([mejor[1], mejor[2]]); return mejor[0];
    }
    VISTAS.forEach(function (v) {
      var r = sitioPluma(v), e = el('g', { class: 'petalo', transform: 'translate(' + v.px[0] + ',' + v.px[1] + ') rotate(' + v.rumbo + ')' }, $('#plano-vuelos')); e.dataset.id = v.id;
      el('circle', { cx: 0, cy: -r, r: 25, fill: 'transparent' }, e); el('path', { d: 'M0,-72C13,-58 15,-44 0,-28C-15,-44 -13,-58 0,-72Z', transform: 'translate(0,' + (48 - r) + ')' }, e); el('title', {}, e).textContent = v.nombre;
    });
  }
  function cambia(a) { // intercambia foto y plano
    if (volando) return;
    visor.dataset.grande = a; estorbos = null; cierraTira(); rotula(actual); $('#plano').setAttribute('preserveAspectRatio', a === 'plano' && !chico.matches ? 'xMinYMid meet' : 'xMidYMid meet'); V = encuadre(actual, a === 'foto' ? elegido : null); pon(); mapa(vistas[actual], vistas[actual], 1);
    if (a === 'plano' && chico.matches) { var cp = $('#cuadro-plano'); cp.scrollLeft = (vistas[actual].px[0] - 30) / 1790 * $('#plano').getBoundingClientRect().width - cp.clientWidth / 2; }
  }

  /* ---------- lote elegido ---------- */
  function nota(d) { // que tan bien se ve un lote en una foto; si el borde de la foto lo parte, vale la mitad
    if (!d) return 0;
    if (d.ent === undefined) { var k = d.p.match(/-?[\d.]+/g).map(Number); d.ent = !k.some(function (z, i) { return z < 0 || z > (i % 2 ? AL : AN); }); }
    return Math.min(1, d.v) * Math.min(d.r, 110) * (d.ent ? 1 : 0.5);
  }
  function encaja(id, n) { // en el celular: que parte del lote queda a la vista al llegar, entre los botones de arriba y la ficha (al cuadrado, para castigar lo cortado)
    if (!chico.matches || !vistas[id].lotes[n]) return 1;
    var u = util(), e = encuadre(id, n), r = marcoDe(vistas[id].lotes[n]), b = [r[0] * e.s + e.x, r[1] * e.s + e.y, r[2] * e.s + e.x, r[3] * e.s + e.y], w = Math.max(0, Math.min(b[2], u.x + u.w) - Math.max(b[0], u.x)), h = Math.max(0, Math.min(b[3], u.y + u.h) - Math.max(b[1], u.y)), t = w * h / ((b[2] - b[0]) * (b[3] - b[1]) || 1);
    return t * t;
  }
  function mejores(n) { return VISTAS.filter(function (v) { return nota(v.lotes[n]) > 7; }).sort(function (a, b) { return nota(b.lotes[n]) - nota(a.lotes[n]); }); }
  function elige(n, desdeFoto) {
    var l = lotes[n], d = $('#detalle'), b, aqui;
    if (!l) return;
    if (!enGrande()) cambia('foto');
    elegido = n; $('#todos').hidden = true; $('#ficha').hidden = false;
    $('#f-n').textContent = n; $('#f-estado').textContent = l.estado; $('#f-estado').dataset.e = l.estado;
    $('#f-valor').textContent = pesos(valor(l)); $('#f-area').textContent = m2(l.area);
    $('#f-ci-t').textContent = 'Cuota inicial (' + Math.round(PCT * 100) + ' %)'; $('#f-ci').textContent = pesos(Math.min(Math.max(Math.round(valor(l) * PCT), CI_MIN), valor(l)));
    $('#f-simular').href = PAGOS + '?lote=' + n + '#' + (CFG.ancla || (CFG.pagos ? 'simulador' : 'financiacion')); d.classList.toggle('detalle--cerrado', !libre(l));
    $('#f-wa').href = wa(libre(l) ? 'Me interesa el lote ' + n + ' (' + m2(l.area) + '). ¿Me pueden dar más información?' : 'Vi que el lote ' + n + ' aparece como ' + l.estado.toLowerCase() + '. ¿Tienen otro lote parecido disponible?');
    sinCopiar(); d.classList.remove('detalle--nuevo'); void d.offsetWidth; d.classList.add('detalle--nuevo');
    estorbos = null; abre(true); pinta(); ponRotulos(); b = mejores(n); aqui = vistas[actual].lotes[n]; $('#panel').scrollTop = 0;
    if (chico.matches && b.length) { b.forEach(function (v) { v.pv = nota(v.lotes[n]) * encaja(v.id, n); }); b.sort(function (x, y) { return y.pv - x.pv; }); } // en el celular gana la foto donde el lote cabe entero
    if (desdeFoto || !b.length || (aqui && nota(aqui) * encaja(actual, n) >= 0.7 * (b[0].pv || nota(b[0].lotes[n])))) { vistasDe(n, actual); hoja(); if (volando) pendiente = [actual, n]; else lleva(encuadre(actual, n), 700); } else { vistasDe(n, b[0].id); hoja(); ir(b[0].id, n); }
    marca(); if (!desdeFoto) $('#ficha-titulo').focus({ preventScroll: true });
  }
  function hoja() { // en el celular la ficha termina en un punto limpio: entera, asomando las otras vistas o al final de la tarjeta
    var p = $('#panel'), a = visor.clientHeight, t;
    p.style.maxHeight = ''; estorbos = null; if (!chico.matches || !elegido || !visor.classList.contains('abierto')) return;
    t = $('#detalle').offsetTop + $('#detalle').offsetHeight + 12;
    t = [p.scrollHeight, $('#f-vistas').hidden ? 0 : $('#f-vistas').offsetTop + 26, t].filter(function (h) { return h && h <= a * 0.7; })[0]; if (t) p.style.maxHeight = t + 'px';
  }
  var quitaAviso = 0;
  function sinCopiar() { clearTimeout(quitaAviso); $('#f-compartir').classList.remove('copiado'); $('#f-aviso').textContent = 'Compartir el lote ' + elegido; }
  $('#f-compartir').onclick = function () {
    var l = lotes[elegido], url = (CFG.enlace ? CFG.enlace + '?lote=' + l.n : location.href), b = this;
    function dice(t) { b.classList.add('copiado'); $('#f-aviso').textContent = t; clearTimeout(quitaAviso); quitaAviso = setTimeout(sinCopiar, 2600); }
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { navigator.share({ title: 'Lote ' + l.n + ' · Mirador de Anapoima', text: 'Lote ' + l.n + ' del Condominio Mirador de Anapoima: ' + m2(l.area) + ', ' + l.estado.toLowerCase() + '.', url: url }).catch(function () {}); return; }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(url).then(function () { dice('Enlace copiado'); }, function () { dice('Copia el enlace de la barra del navegador'); }); else dice('Copia el enlace de la barra del navegador');
  };
  function vistasDe(n, id) {
    var u = $('#f-vistas'), b = mejores(n).slice(0, 4);
    u.textContent = ''; $('#f-vistas-t').hidden = u.hidden = b.length < 2;
    b.forEach(function (v) {
      var li = document.createElement('li'), t = document.createElement('button'), i = new Image(); t.type = 'button'; t.dataset.id = v.id; i.src = mini(v); i.alt = ''; i.width = 320; i.height = 180; t.append(i, v.nombre);
      if (v.id === id) t.setAttribute('aria-current', 'true');
      t.onclick = function () { if (!enGrande()) cambia('foto'); ir(v.id, n); };
      li.append(t); u.append(li);
    });
  }
  function suelta(cerrar) { elegido = null; $('#todos').hidden = false; $('#ficha').hidden = true; hoja(); pinta(); ponRotulos(); ponAve(); if (cerrar) abre(false); marca(); }
  function abre(si) { var era = visor.classList.contains('abierto'); visor.classList.toggle('abierto', si); estorbos = null; $('#abre-lotes').setAttribute('aria-expanded', si); if (si && chico.matches) cierraTira(); if (era !== si && !volando && !elegido) lleva(encuadre(actual), 420); }
  function marca() { try { history.replaceState(null, '', '#vista=' + actual + (elegido ? '&lote=' + elegido : '') + (casas ? '&casas=1' : '')); } catch (e) { /* dentro de algunos marcos no se puede */ } }
  function cierraTira() { if ($('#tira').hidden) return; $('#tira').hidden = true; $('#cual').setAttribute('aria-expanded', 'false'); remide(); }

  /* ---------- dedos, raton y teclado ---------- */
  var dedos = {}, movio = 0, tocado = null, ultimo = -1e9;
  function acerca(x, y, k) { var s = sujetaS(V.s * k), r = s / V.s; return { s: s, x: x - (x - V.x) * r, y: y - (y - V.y) * r }; }
  function lupa(k) { var u = util(); lleva(acerca(u.x + u.w / 2, u.y + u.h / 2, k), 260); }
  function punto(e) { var r = cFoto.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  cFoto.addEventListener('pointerdown', function (e) {
    if (volando || !enGrande() || (e.button && e.pointerType === 'mouse')) return;
    cancelAnimationFrame(anima); dedos[e.pointerId] = punto(e);
    if (Object.keys(dedos).length === 1) { movio = 0; tocado = e.target.closest('.lote'); } else movio = 99;
  });
  addEventListener('pointermove', function (e) {
    var p = dedos[e.pointerId], a = Object.keys(dedos), o, x, y, m0, m1, k;
    if (!p || volando) return;
    x = punto(e); y = x[1]; x = x[0];
    dedos[e.pointerId] = [x, y];
    if (a.length === 1) {
      movio += Math.abs(x - p[0]) + Math.abs(y - p[1]); if (movio <= 7) return;
      cFoto.classList.add('arrastra'); V = sujeta({ s: V.s, x: V.x + x - p[0], y: V.y + y - p[1] }); return pon();
    }
    o = dedos[a[0] === String(e.pointerId) ? a[1] : a[0]]; m0 = [(p[0] + o[0]) / 2, (p[1] + o[1]) / 2]; m1 = [(x + o[0]) / 2, (y + o[1]) / 2]; k = Math.hypot(x - o[0], y - o[1]) / Math.max(1, Math.hypot(p[0] - o[0], p[1] - o[1]));
    V.x += m1[0] - m0[0]; V.y += m1[1] - m0[1]; V = sujeta(acerca(m1[0], m1[1], k)); pon();
  });
  function fin(e) {
    ultimo = performance.now(); if (!dedos[e.pointerId]) return;
    delete dedos[e.pointerId]; if (Object.keys(dedos).length) return;
    cFoto.classList.remove('arrastra'); if (e.type !== 'pointerup' || movio > 7) return;
    toque(tocado);
  }
  function toque(g) { if (g) elige(+g.dataset.n, true); else if (elegido) suelta(chico.matches); else if (chico.matches) abre(false); cierraTira(); }
  cFoto.addEventListener('click', function (e) { if (!volando && enGrande() && performance.now() - ultimo > 700) toque(e.target.closest('.lote')); }); // ayudas tecnicas que solo mandan el clic
  addEventListener('pointerup', fin); addEventListener('pointercancel', fin);
  cFoto.addEventListener('wheel', function (e) {
    if (volando || !enGrande()) return;
    e.preventDefault(); cancelAnimationFrame(anima); var q0 = punto(e); V = sujeta(acerca(q0[0], q0[1], Math.exp(-entre(-80, e.deltaY * (e.deltaMode ? 20 : 1), 80) * 0.0022))); pon();
  }, { passive: false });

  function junto(p) { if (!enGrande()) cambia('foto'); var i = vistas[pendiente ? pendiente[0] : destino || actual].i; var s = VISTAS[(i + p + VISTAS.length) % VISTAS.length], sigue = elegido && nota(s.lotes[elegido]) > 7; if (elegido && !sigue) suelta(chico.matches); ir(s.id, sigue ? elegido : null); } // si el lote elegido se ve en la otra foto, sigue elegido
  $('#antes').onclick = function () { junto(-1); }; $('#sigue').onclick = function () { junto(1); };
  $('#mas').onclick = function () { lupa(1.5); }; $('#menos').onclick = function () { lupa(1 / 1.5); };
  $('#cual').onclick = function () { var t = $('#tira'); t.hidden = !t.hidden; this.setAttribute('aria-expanded', !t.hidden); if (!t.hidden) { if (chico.matches) abre(false); rotula(actual); } remide(); };
  $('.miradas').addEventListener('transitionend', function (e) { if (e.target === this) remide(); });
  cFoto.addEventListener('pointerover', function (e) { var g = e.pointerType === 'mouse' && enGrande() && e.target.closest('.lote'), n = g ? +g.dataset.n : null; if (n !== encima) { encima = n; ponRotulos(); } });
  cFoto.addEventListener('pointerleave', function () { if (encima) { encima = null; ponRotulos(); } });
  $$('.agranda').forEach(function (b) { b.onclick = function () { cambia(b.dataset.agranda); }; });
  $('#plano').addEventListener('click', function (e) { if (enGrande()) return; var l = e.target.closest('.p-lote'), p = e.target.closest('.petalo'); if (p) { cambia('foto'); ir(p.dataset.id, null); } else if (l) elige(+l.dataset.n); });
  $('#a-todos').onclick = function () { suelta(false); if (!volando) lleva(encuadre(actual), 600); };
  $$('[data-cierra]').forEach(function (b) { b.onclick = function () { if (elegido) suelta(chico.matches); else abre(false); }; });
  $('#abre-lotes').onclick = function () { abre(true); };
  ['todos', 'Disponible', 'Separado', 'Vendido', 'No disponible'].forEach(function (f) {
    var n = f === 'todos' ? M.lotes.length : M.lotes.filter(function (l) { return l.estado === f; }).length, b, i, c;
    if (!n) return;
    b = document.createElement('button'); b.type = 'button'; b.className = 'filtro'; b.setAttribute('aria-pressed', f === 'todos');
    if (f !== 'todos') { i = document.createElement('i'); i.className = 'muestra muestra--' + (f === 'Disponible' ? 'disponible' : f === 'Separado' ? 'separado' : 'vendido'); b.append(i); }
    c = document.createElement('span'); c.textContent = n; b.append({ todos: 'Todos', Disponible: 'Disponibles', Separado: 'Separados', Vendido: 'Vendidos' }[f] || 'No disponibles', c);
    b.onclick = function () { filtro = f; $$('#filtros button').forEach(function (o) { o.setAttribute('aria-pressed', o === b); }); pinta(); }; $('#filtros').append(b);
  });
  $$('[data-modo]').forEach(function (b) { b.onclick = function () { var si = b.dataset.modo === 'casas'; ponCasas(si); $('#aviso').textContent = si ? 'Foto con casas ilustrativas hechas con inteligencia artificial.' : 'Foto del terreno como está hoy.'; }; });
  $$('[data-area]').forEach(function (b) { b.onclick = function () { var ya = b.getAttribute('aria-pressed') === 'true'; area = ya ? null : b.dataset.area.split('-').map(Number); $$('[data-area]').forEach(function (o) { o.setAttribute('aria-pressed', o === b && !ya); }); pinta(); }; });
  function vuelve() { parent.postMessage({ mirador: 'cerrar-visor' }, '*'); }
  addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Escape') { if (!$('#tira').hidden) cierraTira(); else if (elegido) suelta(chico.matches); else if (visor.classList.contains('abierto')) abre(false); else if (!enGrande()) cambia('foto'); else if (q.get('ficha')) vuelve(); }
    else if (e.key === 'ArrowRight') junto(1); else if (e.key === 'ArrowLeft') junto(-1); else if (e.key === '+') lupa(1.4); else if (e.key === '-') lupa(1 / 1.4);
  });

  /* ---------- arranque ---------- */
  var f = M.fecha.split('-'), mes = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][+f[1] - 1], h = new URLSearchParams(location.hash.slice(1)), ini = vistas[h.get('vista')] ? h.get('vista') : '0401', re = 0;
  $('#cuantos').textContent = M.lotes.filter(libre).length; armaPlano(); if (chico.matches) visor.classList.remove('abierto');
  $('#visita').href = wa('Quiero agendar una visita.'); $('#ayuda').href = wa('¿Me ayudan a elegir un lote?');
  $('#logo').onclick = function (e) { e.preventDefault(); if (elegido) suelta(chico.matches); if (!enGrande()) cambia('foto'); ir(VISTAS[0].id, null); };
  if (q.get('ficha')) { $('#volver').hidden = false; $('#volver').onclick = vuelve; }
  M.lotes.forEach(function (l) { var b = document.createElement('button'); b.type = 'button'; b.dataset.n = l.n; b.textContent = l.n; b.dataset.e = l.estado; b.setAttribute('aria-label', 'Lote ' + l.n + ', ' + l.estado.toLowerCase()); b.onclick = function () { elige(l.n); }; $('#numeros').append(b); });
  VISTAS.forEach(function (v) { var li = document.createElement('li'), b = document.createElement('button'), i = new Image(); b.type = 'button'; b.dataset.id = v.id; i.loading = 'lazy'; i.src = mini(v); i.alt = ''; i.width = 320; i.height = 180; b.append(i, v.nombre); b.onclick = function () { if (!enGrande()) cambia('foto'); if (elegido) suelta(false); ir(v.id, null); if (chico.matches) cierraTira(); }; li.append(b); $('#tira-lista').append(li); });
  $('#nota').textContent = 'Linderos de referencia sobre fotos de dron. Áreas y disponibilidad informadas por el proyecto, al ' + (+f[2]) + ' de ' + mes + ' de ' + f[0] + '. Valores desde ' + pesos(M.precioM2) + ' por m².';
  modo.hidden = !Object.keys(CASAS).length; if (h.get('casas') && !modo.hidden) { casas = true; visor.classList.add('con-casas'); marcaModo(true); $$('#tira [data-id] img').forEach(function (i) { i.src = mini(vistas[i.parentNode.dataset.id]); }); }
  actual = ini; rotula(ini); mapa(vistas[ini], vistas[ini], 1); foto.src = mini(vistas[ini]); dibuja(ini); V = encuadre(ini); pon();
  carga(archivo(vistas[ini])).then(function (src) {
    if (actual === ini && !volando && !foto.dataset.g && src === archivo(vistas[ini])) foto.src = src;
    setTimeout(function () { var este = !quieto.matches && arranca(); if (este) este.alista(ini).catch(function (e) { if (motor === este) motor = false; console.info('Sin vuelo 3D:', e.message || e); }); cercanas(); }, 500);
  }).catch(function () {});
  if (lotes[+h.get('lote')]) elige(+h.get('lote'), !!vistas[ini].lotes[h.get('lote')]);
  new ResizeObserver(function () { cancelAnimationFrame(re); re = requestAnimationFrame(function () { hoja(); if (volando) cambioTam = true; else { cancelAnimationFrame(anima); V = encuadre(actual, elegido); pon(); } }); }).observe(cFoto);
  var mide = new ResizeObserver(function () { if (!volando) requestAnimationFrame(remide); }); // el panel cambia de alto al llegar la letra o abrir una ficha
  mide.observe($('#panel')); mide.observe($('.miradas__barra'));
  requestAnimationFrame(function () { requestAnimationFrame(function () { visor.classList.add('lista'); }); });
  window.VISOR = { ir: ir, elige: elige, motor: function () { return motor; }, estado: function () { return { vista: actual, lote: elegido, casas: casas, volando: volando, s: V.s, x: V.x, y: V.y, motor: !!motor }; } };
})();
