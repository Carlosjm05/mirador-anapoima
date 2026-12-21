/* Condominio Mirador de Anapoima: plano, simulador y demás piezas interactivas. */
(function () {
  'use strict';

  var D = window.MIRADOR;
  var WA = '573183334706';
  var SEPARACION_MIN = 5000000;
  var INICIAL_MIN = 44000000;
  var INICIAL_PCT = 0.2;
  var PLAZO_MAX = 24;
  var NS = 'http://www.w3.org/2000/svg';
  var quieto = window.matchMedia('(prefers-reduced-motion: reduce)');

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var num = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 });
  var pesos = function (n) { return '$' + num.format(Math.round(n)); };
  var m2 = function (n) { return num.format(n) + ' m²'; };
  var wa = function (texto) { return 'https://wa.me/' + WA + '?text=' + encodeURIComponent(texto); };
  var abrirWa = function (texto) { window.open(wa(texto), '_blank', 'noopener'); };

  if (!D) return;
  var lotes = D.lotes.slice().sort(function (a, b) { return a.n - b.n; });
  var porN = {};
  lotes.forEach(function (l) { l.precio = l.area * D.precioM2; porN[l.n] = l; });
  var avisar = function () {};
  var guiaEstado = function () { return 'hero'; };
  var ESTADOS = { 'Disponible': 'Disponible', 'Separado': 'Separado', 'Vendido': 'Vendido', 'No disponible': 'No disponible' };

  /* ------------------------------------------------------------ datos en la página */
  var cuenta = { total: lotes.length };
  lotes.forEach(function (l) { cuenta[l.estado] = (cuenta[l.estado] || 0) + 1; });
  $$('[data-cuenta]').forEach(function (el) { el.textContent = cuenta[el.getAttribute('data-cuenta')] || 0; });
  $$('.filtro[data-filtro]').forEach(function (b) {
    var k = b.getAttribute('data-filtro');
    if (k !== 'todos' && !cuenta[k]) b.hidden = true;
  });
  var meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  var f = D.fecha.split('-');
  var fechaTexto = (+f[2]) + ' de ' + meses[+f[1] - 1] + ' de ' + f[0];
  $$('[data-fecha]').forEach(function (el) { el.textContent = fechaTexto; });
  var areas = lotes.map(function (l) { return l.area; });
  $$('[data-rango-areas]').forEach(function (el) {
    el.textContent = 'De ' + num.format(Math.min.apply(null, areas)) + ' a ' + num.format(Math.max.apply(null, areas)) + ' m²';
  });
  var barra = $('[data-barra70]');
  if (barra && !barra.children.length) {
    barra.style.gridTemplateColumns = 'repeat(' + Math.ceil(lotes.length / 2) + ', 1fr)';
    lotes.forEach(function (l) { var i = document.createElement('i'); i.setAttribute('data-e', l.estado); barra.appendChild(i); });
  }

  var TEXTOS = {
    general: 'Hola 👋 Vengo desde su página web y estoy interesado en el Condominio Mirador de Anapoima. ¿Me pueden brindar más información?',
    visita: 'Hola 👋 Vengo desde su página web y me interesa el Condominio Mirador de Anapoima. Quiero agendar una visita. ¿Qué días tienen disponibles?',
    elegir: 'Hola 👋 Vengo desde su página web del Condominio Mirador de Anapoima. ¿Me ayudan a elegir un lote?',
    pago: 'Hola 👋 Vengo desde su página web del Condominio Mirador de Anapoima. Quiero conocer el plan de pagos de un lote.',
    fotos: 'Hola 👋 Vengo desde su página web del Condominio Mirador de Anapoima. ¿Me pueden enviar más fotos y videos del condominio?',
    ubicacion: 'Hola 👋 Vengo desde su página web del Condominio Mirador de Anapoima. ¿Me envían la ubicación para visitarlo?'
  };
  $$('[data-wa]').forEach(function (a) {
    a.href = wa(TEXTOS[a.getAttribute('data-wa')] || TEXTOS.general); a.target = '_blank'; a.rel = 'noopener';
  });

  /* ------------------------------------------------------------ menú */
  var nav = $('#nav');
  var botonMenu = $('.nav__abrir');
  var cerrarMenu = function () { nav.classList.remove('nav--abierto'); botonMenu.setAttribute('aria-expanded', 'false'); };
  botonMenu.addEventListener('click', function () {
    var abierto = nav.classList.toggle('nav--abierto');
    botonMenu.setAttribute('aria-expanded', String(abierto));
  });
  $$('.nav__enlaces a').forEach(function (a) { a.addEventListener('click', cerrarMenu); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') cerrarMenu(); });
  document.addEventListener('click', function (e) { if (!nav.contains(e.target)) cerrarMenu(); });

  var enlacesNav = $$('.nav__enlaces a');
  if ('IntersectionObserver' in window) {
    var vista = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (en) {
        if (!en.isIntersecting) return;
        enlacesNav.forEach(function (a) { a.setAttribute('aria-current', String(a.getAttribute('href') === '#' + en.target.id)); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    // se observan todas las secciones, así el menú se apaga en las que no tienen enlace (tu casa, fotos, contacto)
    $$('section[id]').forEach(function (s) { vista.observe(s); });
  }

  var hero = $('#inicio');
  var contacto = $('#contacto');

  /* ------------------------------------------------------------ diálogos */
  var abrirDialogo = function (d) { if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', ''); avisar(); };
  var cerrarDialogo = function (d) { if (typeof d.close === 'function') d.close(); else d.removeAttribute('open'); avisar(); };
  $$('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) {
      if (e.target === d) cerrarDialogo(d);
      if (e.target.closest('[data-cerrar]')) cerrarDialogo(d);
    });
    d.addEventListener('close', function () { avisar(); });
  });

  /* ------------------------------------------------------------ plano */
  var svg = $('#plano-svg');
  var lienzo = $('#lienzo');
  var desliza = $('.plano__desliza');
  var detalle = $('#detalle');
  var vacio = $('#detalle-vacio');
  var marcador = $('#marcador');
  var colibri = $('#colibri-plano');
  var V = D.vista;
  var grupos = {};
  var elegido = null;

  var crear = function (tag, attrs, padre) {
    var el = document.createElementNS(NS, tag);
    for (var k in attrs) el.setAttribute(k, attrs[k]);
    if (padre) padre.appendChild(el);
    return el;
  };

  svg.setAttribute('viewBox', V.join(' '));
  var defs = crear('defs', {}, svg);
  var rayado = crear('pattern', { id: 'rayado', width: 8, height: 8, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  crear('rect', { width: 8, height: 8, fill: '#5E6A61' }, rayado);
  crear('rect', { width: 3, height: 8, fill: '#87918A' }, rayado);
  crear('path', { d: D.borde, class: 'p-borde' }, svg);
  crear('path', { d: D.vias, class: 'p-via' }, svg);
  /* zonas sociales: van marcadas en el plano y en las tarjetas de «Características» */
  var zonas = {};
  var zonaVista = null;
  (D.zonas || []).forEach(function (z) {
    var g = crear('g', { class: 'p-zona', 'data-zona': z.id, role: 'img', 'aria-label': z.nombre + ', ' + num.format(z.area) + ' metros cuadrados' }, svg);
    crear('polygon', { points: z.pol }, g);
    crear('path', { d: z.fig }, g);
    crear('text', { x: z.tx, y: z.ty, 'text-anchor': z.ancla }, g).textContent = z.nombre;
    crear('text', { x: z.tx, y: z.ty + 23, 'text-anchor': z.ancla, class: 'p-zona__area' }, g).textContent = m2(z.area);
    zonas[z.id] = { datos: z, grupo: g };
  });
  $$('[data-mini]').forEach(function (mini) {
    var z = zonas[mini.getAttribute('data-mini')];
    if (!z) return;
    crear('path', { d: D.borde, class: 'm-borde' }, mini);
    crear('path', { d: D.vias, class: 'm-via' }, mini);
    lotes.forEach(function (l) {
      if (Math.abs(l.x - z.datos.x) > 260 || Math.abs(l.y - z.datos.y) > 200) return;
      crear('polygon', { points: l.pol, class: 'm-lote' }, mini);
      crear('text', { x: l.x, y: l.y, class: 'm-num' }, mini).textContent = l.n;
    });
    crear('polygon', { points: z.datos.pol, class: 'm-zona' }, mini);
    crear('path', { d: z.datos.fig, class: 'm-fig' }, mini);
  });
  var soltarZona = function () {
    if (zonaVista) zonas[zonaVista].grupo.classList.remove('resaltada');
    zonaVista = null;
  };

  var capa = crear('g', {}, svg);

  lotes.forEach(function (l) {
    var g = crear('g', {
      class: 'p-lote', 'data-n': l.n, 'data-e': l.estado, role: 'button', tabindex: '-1',
      'aria-label': 'Lote ' + l.n + ', ' + num.format(l.area) + ' metros cuadrados, ' + l.estado.toLowerCase()
    }, capa);
    crear('polygon', { points: l.pol }, g);
    var t = crear('text', { x: l.x, y: l.y }, g);
    t.textContent = l.n;
    grupos[l.n] = g;
  });
  grupos[lotes[0].n].setAttribute('tabindex', '0');
  // en el celular el plano se desliza: arrancar mostrando el cuerpo principal del condominio
  var centrarPlano = function () {
    if (desliza.scrollWidth > desliza.clientWidth + 4 && !elegido && !zonaVista) {
      desliza.scrollLeft = (desliza.scrollWidth - desliza.clientWidth) * 0.62;
    }
  };
  centrarPlano();
  window.addEventListener('resize', centrarPlano);

  var pos = function (l) { return { x: (l.x - V[0]) / V[2] * 100, y: (l.y - V[1]) / V[3] * 100 }; };
  var colibriEn = null;

  var volarA = function (l) {
    var p = pos(l);
    marcador.style.left = p.x + '%';
    marcador.style.top = p.y + '%';
    marcador.classList.add('visible');
    // el colibrí se queda arriba a la derecha del lote, mirando hacia él
    var destino = { x: p.x + 1.2, y: p.y - 13 };
    var enMano = colibri.classList.contains('visible') && guiaEstado() === 'plano';
    if (!enMano) {
      // todavía no está en el plano: se ubica en el lote y el colibrí guía vuela hasta allá
      if (desliza.scrollWidth > desliza.clientWidth + 4) {
        desliza.scrollLeft = Math.max(0, p.x / 100 * lienzo.offsetWidth - desliza.clientWidth / 2);
      }
      colibri.classList.remove('mira-derecha');
      colibri.style.left = destino.x + '%'; colibri.style.top = destino.y + '%';
      colibriEn = destino;
      avisar(true);
      return true;
    }
    var desde = colibriEn || { x: destino.x + 14, y: destino.y - 20 };
    colibri.classList.toggle('mira-derecha', destino.x > desde.x + 0.5);
    var fin = { left: destino.x + '%', top: destino.y + '%' };
    if (quieto.matches || !colibri.animate) {
      colibri.style.left = fin.left; colibri.style.top = fin.top;
    } else {
      var alto = Math.min(desde.y, destino.y) - 10;
      var vuelo = colibri.animate([
        { left: desde.x + '%', top: desde.y + '%' },
        { left: (desde.x + destino.x) / 2 + '%', top: alto + '%', offset: 0.5 },
        fin
      ], { duration: 950, easing: 'cubic-bezier(.45,.05,.3,1)' });
      colibri.style.left = fin.left; colibri.style.top = fin.top;
      vuelo.onfinish = function () { colibri.classList.remove('mira-derecha'); };
    }
    colibriEn = destino;
    if (desliza.scrollWidth > desliza.clientWidth + 4) {
      var x = p.x / 100 * lienzo.offsetWidth - desliza.clientWidth / 2;
      desliza.scrollTo({ left: Math.max(0, x), behavior: quieto.matches ? 'auto' : 'smooth' });
    }
    return false;
  };

  /* «Ver en el plano» de las tarjetas: baja hasta el plano y, al llegar, el colibrí vuela a la zona */
  var verZona = function (id) {
    var z = zonas[id];
    if (!z) return;
    var suave = !quieto.matches;
    var hecho = false;
    var llegar = function () {
      if (hecho) return;
      hecho = true;
      window.removeEventListener('scrollend', llegar);
      soltarZona();
      zonaVista = id;
      z.grupo.classList.add('resaltada');
      volarA(z.datos);
    };
    $('.plano__zona').scrollIntoView({ behavior: suave ? 'smooth' : 'auto', block: 'center' });
    if (!suave) { llegar(); return; }
    if ('onscrollend' in window) window.addEventListener('scrollend', llegar);
    setTimeout(llegar, 'onscrollend' in window ? 1600 : 900);
  };
  $$('button[data-zona]').forEach(function (b) {
    b.addEventListener('click', function () { verZona(b.getAttribute('data-zona')); });
  });

  /* enlace directo a un lote: …/?lote=25 abre el plano con ese lote elegido */
  var lotePropio = null;
  var botonCompartir = $('[data-d="compartir"]', detalle);
  var textoCompartir = $('.detalle__aviso', botonCompartir);
  var esperaCompartir = 0;
  var reiniciarCompartir = function () {
    clearTimeout(esperaCompartir);
    botonCompartir.classList.remove('copiado');
    textoCompartir.textContent = lotePropio ? 'Compartir el lote ' + lotePropio.n : 'Compartir este lote';
  };
  var enlaceLote = function (l) { return location.origin + location.pathname + '?lote=' + l.n; };
  var avisoCompartir = function (t) {
    botonCompartir.classList.add('copiado');
    textoCompartir.textContent = t;
    clearTimeout(esperaCompartir);
    esperaCompartir = setTimeout(reiniciarCompartir, 2600);
  };
  var copiar = function (texto) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texto);
    return new Promise(function (ok, mal) {
      var area = document.createElement('textarea');
      area.value = texto; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0';
      document.body.appendChild(area); area.select();
      var bien = false;
      try { bien = document.execCommand('copy'); } catch (err) { bien = false; }
      document.body.removeChild(area);
      if (bien) ok(); else mal();
    });
  };
  botonCompartir.addEventListener('click', function () {
    var l = lotePropio;
    if (!l) return;
    var url = enlaceLote(l);
    var texto = 'Lote ' + l.n + ' del Condominio Mirador de Anapoima: ' + num.format(l.area) + ' m², ' + l.estado.toLowerCase() + '.';
    var tactil = window.matchMedia('(pointer: coarse)').matches;
    if (navigator.share && tactil) {
      navigator.share({ title: 'Lote ' + l.n + ' · Mirador de Anapoima', text: texto, url: url }).catch(function () {});
      return;
    }
    // si el navegador no deja copiar, el enlace ya está en la barra de direcciones (?lote=N)
    copiar(url).then(function () { avisoCompartir('Enlace copiado'); }, function () {
      avisoCompartir('Copia el enlace de arriba, en la barra del navegador');
    });
  });

  var elegir = function (n, opciones) {
    var l = porN[n];
    if (!l) return;
    opciones = opciones || {};
    soltarZona();
    if (elegido) { grupos[elegido].classList.remove('elegido'); grupos[elegido].setAttribute('tabindex', '-1'); }
    elegido = n;
    var g = grupos[n];
    g.classList.add('elegido');
    g.setAttribute('tabindex', '0');
    g.parentNode.appendChild(g);
    if (opciones.foco) g.focus({ preventScroll: true });

    var ci = Math.min(Math.max(Math.round(l.precio * INICIAL_PCT), INICIAL_MIN), l.precio);
    $('[data-d="n"]', detalle).textContent = l.n;
    var est = $('[data-d="estado"]', detalle);
    est.textContent = l.estado;
    est.setAttribute('data-e', l.estado);
    $('[data-d="area"]', detalle).textContent = m2(l.area);
    $('[data-d="valor"]', detalle).textContent = pesos(l.precio);
    $('[data-d="ci"]', detalle).textContent = pesos(ci);
    var disponible = l.estado === 'Disponible';
    detalle.classList.toggle('detalle--cerrado', !disponible);
    var texto = disponible
      ? 'Hola 👋 Vengo del sitio web del Condominio Mirador de Anapoima. Me interesa el lote ' + l.n + ' (' + num.format(l.area) + ' m²). ¿Me pueden dar más información?'
      : 'Hola 👋 Vengo del sitio web del Condominio Mirador de Anapoima. Vi que el lote ' + l.n + ' aparece como ' + l.estado.toLowerCase() + '. ¿Tienen otro lote parecido disponible?';
    lotePropio = l;
    if (window.history && history.replaceState) {
      try { history.replaceState(null, '', location.pathname + '?lote=' + l.n); } catch (err) { /* archivo local */ }
    }
    reiniciarCompartir();
    var enlace = $('[data-d="wa"]', detalle);
    enlace.href = wa(texto); enlace.target = '_blank'; enlace.rel = 'noopener';
    vacio.hidden = true;
    detalle.hidden = false;
    detalle.classList.remove('detalle--nuevo');
    void detalle.offsetWidth;
    detalle.classList.add('detalle--nuevo');
    var entrega = volarA(l);
    if (opciones.mostrar !== false) {
      var caja = detalle.getBoundingClientRect();
      if (caja.bottom > window.innerHeight || caja.top < 80) {
        // si el colibrí viene volando desde la esquina, se baja al detalle cuando aterriza
        setTimeout(function () { detalle.scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth', block: 'nearest' }); }, quieto.matches ? 0 : (entrega ? 1400 : 500));
      }
    }
  };

  capa.addEventListener('click', function (e) {
    var g = e.target.closest('.p-lote');
    if (g) elegir(+g.getAttribute('data-n'));
  });
  capa.addEventListener('keydown', function (e) {
    var g = e.target.closest('.p-lote');
    if (!g) return;
    var n = +g.getAttribute('data-n');
    var i = lotes.indexOf(porN[n]);
    var mover = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (mover) {
      e.preventDefault();
      var sig = lotes[(i + mover + lotes.length) % lotes.length];
      g.setAttribute('tabindex', '-1');
      grupos[sig.n].setAttribute('tabindex', '0');
      grupos[sig.n].focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      elegir(n, { foco: true });
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      var otro = e.key === 'Home' ? lotes[0] : lotes[lotes.length - 1];
      g.setAttribute('tabindex', '-1');
      grupos[otro.n].setAttribute('tabindex', '0');
      grupos[otro.n].focus();
    }
  });

  /* filtros */
  var filtroEstado = 'todos';
  var filtroArea = null;
  var aplicarFiltros = function () {
    lotes.forEach(function (l) {
      var okE = filtroEstado === 'todos' || l.estado === filtroEstado;
      var okA = true;
      if (filtroArea) okA = l.area >= filtroArea[0] && l.area < filtroArea[1];
      grupos[l.n].classList.toggle('apagado', !(okE && okA));
    });
  };
  $$('.filtro[data-filtro]').forEach(function (b) {
    b.addEventListener('click', function () {
      filtroEstado = b.getAttribute('data-filtro');
      $$('.filtro[data-filtro]').forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      aplicarFiltros();
    });
  });
  $$('.filtro[data-area]').forEach(function (b) {
    b.addEventListener('click', function () {
      var ya = b.getAttribute('aria-pressed') === 'true';
      $$('.filtro[data-area]').forEach(function (o) { o.setAttribute('aria-pressed', 'false'); });
      if (ya) { filtroArea = null; } else {
        b.setAttribute('aria-pressed', 'true');
        filtroArea = b.getAttribute('data-area').split('-').map(Number);
      }
      aplicarFiltros();
    });
  });

  /* buscar */
  var buscar = $('.buscar');
  var campoBuscar = $('#buscar-lote');
  campoBuscar.max = lotes[lotes.length - 1].n;
  buscar.addEventListener('submit', function (e) {
    e.preventDefault();
    var n = parseInt(campoBuscar.value, 10);
    if (!porN[n]) {
      campoBuscar.setCustomValidity('Escribe un número de lote entre 1 y ' + lotes.length + '.');
      campoBuscar.reportValidity();
      return;
    }
    campoBuscar.setCustomValidity('');
    elegir(n, { foco: true });
  });
  campoBuscar.addEventListener('input', function () { campoBuscar.setCustomValidity(''); });

  /* lista accesible */
  var lista = $('#lista');
  var cuerpo = $('#lista-cuerpo');
  lotes.forEach(function (l) {
    var tr = document.createElement('tr');
    tr.innerHTML = '<td>' + l.n + '</td><td>' + m2(l.area) + '</td><td>' + pesos(l.precio) + '</td><td>' + l.estado +
      '</td><td><button type="button" class="enlace" data-ir="' + l.n + '">Ver en el plano</button></td>';
    cuerpo.appendChild(tr);
  });
  $('[data-ver-lista]').addEventListener('click', function () { abrirDialogo(lista); });
  cuerpo.addEventListener('click', function (e) {
    var b = e.target.closest('[data-ir]');
    if (!b) return;
    cerrarDialogo(lista);
    $('#plano').scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth' });
    elegir(+b.getAttribute('data-ir'), { foco: true });
  });

  /* ------------------------------------------------------------ simulador */
  var sim = $('#simulador');
  var selLote = $('#sim-lote');
  var campoSep = $('#sim-sep');
  var plazo = $('#sim-plazo');
  var plazoValor = $('#sim-plazo-valor');
  var R = function (k) { return $('[data-r="' + k + '"]', sim); };

  lotes.forEach(function (l) {
    var o = document.createElement('option');
    o.value = l.n;
    o.textContent = 'Lote ' + l.n + ' (' + num.format(l.area) + ' m²)' + (l.estado === 'Disponible' ? '' : ', ' + l.estado.toLowerCase());
    if (l.estado !== 'Disponible') o.disabled = true;
    selLote.appendChild(o);
  });
  var primero = lotes.filter(function (l) { return l.estado === 'Disponible'; }).sort(function (a, b) { return a.area - b.area; })[0];
  if (primero) selLote.value = primero.n;

  var leerPesos = function (v) { return parseInt(String(v).replace(/\D/g, ''), 10) || 0; };
  var ultimaSim = null;

  var calcular = function () {
    var l = porN[+selLote.value];
    if (!l) return;
    var P = l.precio;
    var modo = $('input[name="modo"]:checked', sim).value;
    var N = Math.min(Math.max(parseInt(plazo.value, 10) || PLAZO_MAX, 1), PLAZO_MAX);
    var Sescrita = leerPesos(campoSep.value);
    var S = Math.min(Math.max(Sescrita, SEPARACION_MIN), P);
    var avisos = [];
    if (Sescrita < SEPARACION_MIN) avisos.push('La separación mínima es ' + pesos(SEPARACION_MIN) + '; calculamos con ese valor.');
    campoSep.setAttribute('aria-invalid', String(Sescrita < SEPARACION_MIN && campoSep.value.trim() !== ''));

    plazoValor.textContent = N;
    plazo.style.setProperty('--lleno', ((N - 1) / (PLAZO_MAX - 1) * 100) + '%');
    plazo.setAttribute('aria-valuetext', N + (N === 1 ? ' cuota' : ' cuotas'));

    var r = { l: l, P: P, S: S, N: N, modo: modo };
    $$('[data-solo]', sim).forEach(function (el) { el.hidden = el.getAttribute('data-solo') !== modo; });
    $('.sim__plazo-campo', sim).style.visibility = modo === 'contado' ? 'hidden' : '';
    R('P').textContent = pesos(P);
    R('S').textContent = pesos(S);
    if (modo === 'contado') {
      r.contado = P - S;
      R('contado').textContent = pesos(r.contado);
      R('w-sep').style.flexBasis = (S / P * 100) + '%';
      R('w-ci').style.flexBasis = '0%';
      R('w-saldo').style.flexBasis = (r.contado / P * 100) + '%';
    } else {
      var CI = Math.min(Math.max(Math.round(P * INICIAL_PCT), INICIAL_MIN), P);
      var sI = Math.max(CI - S, 0);
      var sD = Math.max(P - Math.max(CI, S), 0);
      var cB = Math.floor(sD / N / 1000) * 1000;
      var cF = sD - cB * (N - 1);
      r.CI = CI; r.sI = sI; r.sD = sD; r.cB = cB; r.cF = cF;
      R('sI').textContent = pesos(sI);
      R('sD').textContent = pesos(sD);
      R('etq-cuota').textContent = N === 1 ? '1 cuota de' : N + ' cuotas de';
      R('cB').textContent = pesos(N === 1 ? sD : cB);
      if (N > 1 && cF !== cB) avisos.push('La última cuota es de ' + pesos(cF) + ' para cerrar el saldo exacto.');
      R('w-sep').style.flexBasis = (S / P * 100) + '%';
      R('w-ci').style.flexBasis = (sI / P * 100) + '%';
      R('w-saldo').style.flexBasis = (sD / P * 100) + '%';
    }
    var ajuste = R('ajuste');
    ajuste.textContent = avisos.join(' ');
    ajuste.hidden = !avisos.length;
    ultimaSim = r;
  };

  selLote.addEventListener('change', calcular);
  plazo.addEventListener('input', calcular);
  $$('input[name="modo"]', sim).forEach(function (r) { r.addEventListener('change', calcular); });
  campoSep.addEventListener('input', function () {
    var v = leerPesos(campoSep.value);
    var fin = campoSep.value.length - campoSep.selectionStart;
    campoSep.value = v ? pesos(v) : '';
    var p = Math.max(campoSep.value.length - fin, 0);
    try { campoSep.setSelectionRange(p, p); } catch (err) { /* sin cursor */ }
    calcular();
  });
  campoSep.addEventListener('blur', function () { if (!leerPesos(campoSep.value)) { campoSep.value = pesos(SEPARACION_MIN); calcular(); } });

  sim.addEventListener('submit', function (e) {
    e.preventDefault();
    calcular();
    var r = ultimaSim;
    if (!r) return;
    var lineas = [
      'Hola 👋 Hice una simulación en el sitio web del Condominio Mirador de Anapoima:',
      'Lote ' + r.l.n + ' (' + num.format(r.l.area) + ' m²), valor desde ' + pesos(r.P),
      'Separación: ' + pesos(r.S)
    ];
    if (r.modo === 'contado') {
      lineas.push('Pago de contado del saldo: ' + pesos(r.contado));
    } else {
      lineas.push('Resto de la cuota inicial (60 días): ' + pesos(r.sI));
      lineas.push('Saldo: ' + (r.N === 1 ? '1 cuota de ' + pesos(r.sD) : r.N + ' cuotas de ' + pesos(r.cB)));
    }
    lineas.push('¿Me ayudan con el plan de pagos?');
    abrirWa(lineas.join('\n'));
  });

  $('[data-d="simular"]', detalle).addEventListener('click', function () {
    if (elegido && porN[elegido].estado === 'Disponible') { selLote.value = elegido; calcular(); }
  });
  calcular();

  /* ------------------------------------------------------------ comparador */
  var comp = $('.comparar__marco');
  var rango = $('.comparar__rango');
  var ponerCorte = function (v) { comp.style.setProperty('--corte', v + '%'); };
  rango.addEventListener('input', function () { ponerCorte(rango.value); });
  if ('IntersectionObserver' in window && !quieto.matches) {
    var avisado = false;
    new IntersectionObserver(function (en, obs) {
      if (!en[0].isIntersecting || avisado) return;
      avisado = true; obs.disconnect();
      var t0 = null;
      var paso = function (t) {
        if (!t0) t0 = t;
        var k = Math.min((t - t0) / 1400, 1);
        if (rango.value !== '50' && k < 1 && rango.dataset.tocado) return;
        var v = 50 + Math.sin(k * Math.PI) * 14;
        ponerCorte(v);
        if (k < 1) requestAnimationFrame(paso); else ponerCorte(rango.value);
      };
      setTimeout(function () { requestAnimationFrame(paso); }, 350);
    }, { threshold: 0.6 }).observe(comp);
  }
  // arrastre con mouse o dedo desde cualquier punto de la foto (el deslizador queda para el teclado)
  var arrastrando = false;
  var cortarEn = function (x) {
    var r = comp.getBoundingClientRect();
    var v = Math.min(100, Math.max(0, (x - r.left) / r.width * 100));
    rango.value = v;
    ponerCorte(v);
  };
  comp.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    arrastrando = true;
    rango.dataset.tocado = '1';
    comp.classList.add('comparar--arrastrando');
    if (comp.setPointerCapture) comp.setPointerCapture(e.pointerId);
    cortarEn(e.clientX);
  });
  comp.addEventListener('pointermove', function (e) { if (arrastrando) cortarEn(e.clientX); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (t) {
    comp.addEventListener(t, function () { arrastrando = false; comp.classList.remove('comparar--arrastrando'); });
  });
  rango.addEventListener('keydown', function () { rango.dataset.tocado = '1'; });

  /* ------------------------------------------------------------ video y recorrido 360 */
  var video = $('.video__clip');
  var pausa = $('[data-pausa]');
  var ahorro = navigator.connection && navigator.connection.saveData;
  var pausadoAMano = quieto.matches || ahorro;
  var pintarPausa = function () {
    var corriendo = !video.paused;
    pausa.setAttribute('aria-label', corriendo ? 'Pausar video' : 'Reproducir video');
    $('use', pausa).setAttribute('href', corriendo ? '#i-pausa' : '#i-play');
  };
  var en360 = false;
  var reproducir = function () {
    if (en360) return;
    if (video.preload !== 'auto') video.preload = 'auto';
    var p = video.play();
    if (p && p.catch) p.catch(function () { pintarPausa(); });
  };
  video.addEventListener('play', pintarPausa);
  video.addEventListener('pause', pintarPausa);
  pausa.addEventListener('click', function () {
    if (video.paused) { pausadoAMano = false; reproducir(); } else { pausadoAMano = true; video.pause(); }
  });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      if (en[0].isIntersecting) { if (!pausadoAMano) reproducir(); } else if (!video.paused) video.pause();
    }, { threshold: 0.35 }).observe(video.parentNode);
  }
  pintarPausa();

  /* el recorrido 360 se abre dentro del recuadro del video; los botones de otras
     secciones bajan hasta él y lo abren ahí mismo */
  var figura = $('#recorrido');
  var tourLienzo = $('#tour-lienzo');
  var tourBarra = $('.video__tour-barra');
  var volverVideo = $('[data-cerrar-360]');
  var botonPantalla = $('[data-pantalla]');
  var abrir360 = function (e) {
    cerrarMenu();
    var desdeAfuera = !(e && e.currentTarget && figura.contains(e.currentTarget));
    if (!tourLienzo.firstChild) {
      var ifr = document.createElement('iframe');
      ifr.src = 'https://360.condominiomiradordeanapoima.com/';
      ifr.title = 'Recorrido 360° del Condominio Mirador de Anapoima';
      ifr.allow = 'fullscreen; gyroscope; accelerometer; xr-spatial-tracking';
      ifr.setAttribute('allowfullscreen', '');
      tourLienzo.appendChild(ifr);
    }
    en360 = true;
    if (!video.paused) video.pause();
    figura.classList.add('video--360');
    tourLienzo.hidden = false;
    tourBarra.hidden = false;
    volverVideo.focus({ preventScroll: true });
    if (desdeAfuera) figura.scrollIntoView({ behavior: quieto.matches ? 'auto' : 'smooth', block: 'center' });
  };
  var cerrar360 = function () {
    if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen();
    en360 = false;
    figura.classList.remove('video--360');
    tourLienzo.hidden = true;
    tourBarra.hidden = true;
    tourLienzo.innerHTML = '';
    $('.video__360').focus({ preventScroll: true });
    if (!pausadoAMano) reproducir();
  };
  $$('[data-abrir-360]').forEach(function (b) { b.addEventListener('click', abrir360); });
  volverVideo.addEventListener('click', cerrar360);
  if (figura.requestFullscreen && document.fullscreenEnabled) {
    botonPantalla.addEventListener('click', function () {
      if (document.fullscreenElement) document.exitFullscreen(); else figura.requestFullscreen();
    });
  } else {
    botonPantalla.hidden = true;
  }

  /* ------------------------------------------------------------ galería */
  var tira = $('#tira');
  var flechas = $$('[data-gal]');
  var pintarFlechas = function () {
    var max = tira.scrollWidth - tira.clientWidth - 4;
    flechas[0].disabled = tira.scrollLeft <= 4;
    flechas[1].disabled = tira.scrollLeft >= max;
  };
  flechas.forEach(function (b) {
    b.addEventListener('click', function () {
      var item = tira.querySelector('li');
      var paso = item ? item.offsetWidth + 16 : 400;
      tira.scrollBy({ left: paso * +b.getAttribute('data-gal'), behavior: quieto.matches ? 'auto' : 'smooth' });
    });
  });
  tira.addEventListener('scroll', pintarFlechas, { passive: true });
  window.addEventListener('resize', pintarFlechas);
  pintarFlechas();

  var visor = $('#visor');
  var visorImg = $('#visor-img');
  var visorTexto = $('#visor-texto');
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-grande]');
    if (!b) return;
    visorImg.src = b.getAttribute('data-grande');
    visorImg.alt = b.getAttribute('data-texto');
    visorTexto.textContent = b.getAttribute('data-texto');
    abrirDialogo(visor);
  });

  /* ------------------------------------------------------------ formulario */
  var form = $('#formulario');
  var selForm = $('#f-lote');
  var opcion = function (v, t) { var o = document.createElement('option'); o.value = v; o.textContent = t; selForm.appendChild(o); };
  opcion('', 'Aún no lo sé');
  lotes.filter(function (l) { return l.estado === 'Disponible'; }).forEach(function (l) {
    opcion(l.n, 'Lote ' + l.n + ' (' + num.format(l.area) + ' m²)');
  });
  var errorForm = $('#f-error');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var nombre = form.nombre.value.trim();
    var tel = form.telefono.value.replace(/[^\d+]/g, '');
    var correo = form.correo.value.trim();
    var faltas = [];
    form.nombre.setAttribute('aria-invalid', String(!nombre));
    if (!nombre) faltas.push('tu nombre');
    var telOk = tel.replace(/\D/g, '').length >= 7;
    form.telefono.setAttribute('aria-invalid', String(!telOk));
    if (!telOk) faltas.push('un número de WhatsApp');
    var correoOk = !correo || form.correo.checkValidity();
    form.correo.setAttribute('aria-invalid', String(!correoOk));
    if (!correoOk) faltas.push('un correo válido');
    var sinPermiso = !form.acepto.checked;
    if (faltas.length || sinPermiso) {
      var partes = [];
      if (faltas.length) partes.push('escribe ' + faltas.join(', ').replace(/, ([^,]*)$/, ' y $1'));
      if (sinPermiso) partes.push('marca la autorización de datos');
      errorForm.textContent = 'Para enviar, ' + partes.join(' y ') + '.';
      errorForm.hidden = false;
      var primero = form.querySelector('[aria-invalid="true"]') || form.acepto;
      primero.focus();
      return;
    }
    errorForm.hidden = true;
    var lineas = ['Hola 👋 Soy ' + nombre + '. Vengo del sitio web del Condominio Mirador de Anapoima.'];
    if (form.lote.value) lineas.push('Me interesa el lote ' + form.lote.value + '.');
    lineas.push('Mi WhatsApp: ' + form.telefono.value.trim());
    if (correo) lineas.push('Mi correo: ' + correo);
    if (form.mensaje.value.trim()) lineas.push(form.mensaje.value.trim());
    abrirWa(lineas.join('\n'));
  });

  /* ------------------------------------------------------------ colibrí guía
     Un solo colibrí recorre la página: vive en la portada, al bajar vuela a la
     esquina (desde ahí abre WhatsApp con un mensaje según la sección) y, al elegir
     un lote, vuela hasta el plano. Nunca hay dos colibríes a la vista a la vez. */
  var guia = $('#guia');
  var guiaAve = $('.guia__ave', guia);
  var guiaTexto = $('#guia-texto');
  var fantasma = $('#vuelo');
  var aveHero = $('#colibri-hero');
  var seccionPlano = $('#plano');
  var secciones = $$('[data-guia]');
  var GUIA = {
    visita: ['¿Quieres conocerlo en persona? Agenda tu visita', TEXTOS.visita],
    elegir: ['¿Te ayudamos a elegir tu lote?', TEXTOS.elegir],
    plazo: ['¿Dudas con el pago? Un asesor te explica', TEXTOS.pago],
    casa: ['¿Buscas el lote para tu casa? Te ayudamos', TEXTOS.elegir],
    fotos: ['¿Quieres más fotos y videos del condominio?', TEXTOS.fotos],
    ubicacion: ['¿Te enviamos la ubicación para tu visita?', TEXTOS.ubicacion]
  };
  guia.target = '_blank'; guia.rel = 'noopener';
  var estado = 'hero';
  var volando = false;
  var tema = null;
  var callar = 0;
  guiaEstado = function () { return estado; };

  var centro = function (el) {
    var r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width };
  };

  // vuelo en arco con giro al despegar y al aterrizar (el colibrí mira a la izquierda en reposo)
  var volar = function (desde, hasta, listo) {
    if (quieto.matches || !fantasma.animate) { listo(); return; }
    volando = true;
    fantasma.style.width = hasta.w + 'px';
    var ancho = hasta.w, alto = fantasma.offsetHeight || ancho * 1.14;
    var vh = window.innerHeight;
    var a = { x: desde.x, y: Math.min(Math.max(desde.y, -alto * .6), vh + alto * .6) };
    var b = { x: hasta.x, y: hasta.y };
    var dist = Math.sqrt(Math.pow(b.x - a.x, 2) + Math.pow(b.y - a.y, 2));
    var c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - Math.min(170, 30 + dist * .2) };
    var s0 = desde.w / ancho;
    var gira = b.x > a.x + 8 ? -1 : 1;
    var cuadros = [0, .1, .25, .4, .55, .7, .86, 1].map(function (t) {
      var u = 1 - t;
      var x = u * u * a.x + 2 * u * t * c.x + t * t * b.x;
      var y = u * u * a.y + 2 * u * t * c.y + t * t * b.y;
      var s = s0 + (1 - s0) * t;
      var o = (t === 0 || t === 1) ? 1 : gira;
      return { transform: 'translate(' + (x - ancho / 2) + 'px,' + (y - alto / 2) + 'px) scale(' + (o * s) + ',' + s + ')', offset: t };
    });
    fantasma.classList.add('volando');
    var anim = fantasma.animate(cuadros, { duration: Math.min(1300, 650 + dist * .45), easing: 'cubic-bezier(.42,.05,.32,1)', fill: 'forwards' });
    anim.onfinish = function () {
      listo();
      fantasma.classList.remove('volando');
      anim.cancel();
      volando = false;
      revisar();
    };
  };

  var mostrar = function (donde, alToque) {
    aveHero.classList.toggle('hero__colibri--fuera', donde !== 'hero' && donde !== 'fuera');
    var oculta = guia.classList.contains('guia--oculta');
    guia.classList.toggle('guia--ya', !!alToque);
    if (donde === 'esquina' && oculta) {
      guia.classList.remove('guia--oculta', 'guia--entra');
      if (!alToque) { void guia.offsetWidth; guia.classList.add('guia--entra'); }
    } else if (donde !== 'esquina' && !oculta) {
      guia.classList.add('guia--oculta');
      guia.classList.remove('guia--habla', 'guia--entra');
    }
    var enPlano = donde === 'plano';
    if (enPlano !== colibri.classList.contains('visible')) {
      colibri.classList.toggle('al-toque', !!alToque);
      colibri.classList.toggle('visible', enPlano);
      if (alToque) requestAnimationFrame(function () { requestAnimationFrame(function () { colibri.classList.remove('al-toque'); }); });
    }
  };

  var hablar = function (forzar) {
    var mitad = window.innerHeight * .5, k = null;
    for (var i = 0; i < secciones.length; i++) {
      var r = secciones[i].getBoundingClientRect();
      if (r.top < mitad && r.bottom > mitad) { k = secciones[i].getAttribute('data-guia'); break; }
    }
    k = k || tema || 'visita';
    if (k === tema && !forzar) return;
    tema = k;
    guiaTexto.textContent = GUIA[k][0];
    guia.href = wa(GUIA[k][1]);
    guia.classList.add('guia--habla');
    clearTimeout(callar);
    callar = setTimeout(function () { guia.classList.remove('guia--habla'); }, 5200);
  };

  var AVE = { hero: aveHero, esquina: guiaAve, plano: colibri };
  var mover = function (de, a) {
    var src = AVE[de], dst = AVE[a];
    var conVuelo = !!(src && dst) && !quieto.matches;
    if (de === 'hero' && !document.documentElement.classList.contains('hero-lista')) conVuelo = false;
    if (de === 'plano' && !colibri.classList.contains('visible')) conVuelo = false;
    estado = a;
    if (!conVuelo) { mostrar(a); if (a === 'esquina') hablar(true); return; }
    var desde = centro(src), hasta = centro(dst);
    mostrar('nadie', true);
    volar(desde, hasta, function () { mostrar(a, true); if (a === 'esquina') hablar(true); });
  };

  var revisar = function () {
    nav.classList.toggle('nav--abajo', window.scrollY > 8);
    if (volando) return;
    var vh = window.innerHeight;
    var enHero = hero.getBoundingClientRect().bottom > vh * .5;
    var enContacto = contacto.getBoundingClientRect().top < vh * .7;
    var rp = seccionPlano.getBoundingClientRect();
    var enPlano = rp.top < vh * .7 && rp.bottom > vh * .35;
    var dialogo = !!document.querySelector('dialog[open]');
    var quiere = enHero ? 'hero' : (dialogo || enContacto) ? 'fuera' : (enPlano && (elegido || zonaVista)) ? 'plano' : 'esquina';
    if (quiere !== estado) mover(estado, quiere);
    else if (estado === 'esquina') hablar(false);
  };
  avisar = function () { revisar(); };

  var pedido = false;
  window.addEventListener('scroll', function () {
    if (pedido) return;
    pedido = true;
    requestAnimationFrame(function () { pedido = false; revisar(); });
  }, { passive: true });
  window.addEventListener('resize', revisar);
  revisar();

  /* ------------------------------------------------------------ lote en la dirección (?lote=25) */
  var pedidoLote = parseInt(new URLSearchParams(location.search).get('lote'), 10);
  // «Simular el pago» desde el plano interactivo llega con ?lote=N#financiacion: ese lote va al simulador y la página baja a la financiación
  var anclaPedida = /^#(financiacion|simulador)$/.test(location.hash) ? document.getElementById(location.hash.slice(1)) : null;
  if (porN[pedidoLote] && anclaPedida) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    elegir(pedidoLote, { mostrar: false });
    if (porN[pedidoLote].estado === 'Disponible') { selLote.value = pedidoLote; calcular(); }
    var alSimulador = function () {
      document.documentElement.style.scrollBehavior = 'auto';
      anclaPedida.scrollIntoView();
      // en el celular el simulador va debajo del texto: si no se alcanza a ver, se baja hasta él, justo debajo del menú
      var f = sim.getBoundingClientRect();
      if (porN[pedidoLote].estado === 'Disponible' && f.top > window.innerHeight * 0.45) window.scrollTo(0, Math.round(window.scrollY + f.top - (nav.offsetHeight || 64) - 12));
      document.documentElement.style.scrollBehavior = '';
      return window.scrollY;
    };
    var quedo = alSimulador();
    revisar();
    window.addEventListener('load', function () { if (Math.abs(window.scrollY - quedo) < 2) { quedo = alSimulador(); revisar(); } });
  } else if (porN[pedidoLote]) {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    var raiz = document.documentElement;
    var marco = $('.plano__marco');
    var puesto = -1;
    // el marco del plano justo debajo del menú; si la ficha no cabe, se baja hasta mostrarla sin perder el lote de vista
    var destinoLote = function () {
      var y = window.scrollY, vh = window.innerHeight, arriba = (nav.offsetHeight || 76) + 12;
      var y0 = marco.getBoundingClientRect().top + y - arriba;
      var yFicha = detalle.getBoundingClientRect().bottom + y - vh + 16;
      var yLote = marcador.getBoundingClientRect().top + y - arriba - 110;
      return Math.max(0, Math.round(Math.max(y0, Math.min(yFicha, yLote))));
    };
    var irAlLote = function () {
      raiz.style.scrollBehavior = 'auto';
      window.scrollTo(0, destinoLote());
      raiz.style.scrollBehavior = '';
      puesto = window.scrollY;
    };
    elegir(pedidoLote, { mostrar: false });
    irAlLote();
    revisar();
    // si la letra o las fotos cambian la altura de lo de arriba mientras carga, y la persona no se ha movido, se reacomoda
    window.addEventListener('load', function () {
      if (window.scrollY === puesto && Math.abs(destinoLote() - puesto) > 40) { irAlLote(); revisar(); }
    });
  }

})();
