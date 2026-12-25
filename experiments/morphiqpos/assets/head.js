// Antes de pintar: el tema, la intensidad de movimiento y la personalización guardados (claro y normal por defecto).
// Archivo aparte y no en línea: la CSP no admite scripts en línea.
(function () {
  // Las claves de antes (`morphiq-aura-*`) pasan a las de MorphiqPOS (`morphiqpos-*`) una sola vez, antes de leer
  // nada: lo elegido se conserva. Si ya existe la nueva, gana la nueva y la vieja sólo se borra.
  try {
    var viejas = [];
    for (var k = 0; k < localStorage.length; k++) {
      var c = localStorage.key(k);
      if (c && c.indexOf('morphiq-aura-') === 0) viejas.push(c);
    }
    for (var j = 0; j < viejas.length; j++) {
      var nueva = 'morphiqpos-' + viejas[j].slice('morphiq-aura-'.length);
      if (localStorage.getItem(nueva) === null) localStorage.setItem(nueva, localStorage.getItem(viejas[j]));
      localStorage.removeItem(viejas[j]);
    }
  } catch (e) {}
  var deTodos = {};
  try {
    var d = document.documentElement;
    // Primero lo de este aparato; si no se tocó, lo del negocio (src/site/prefs.ts → DEL_NEGOCIO); si no, lo de fábrica.
    try { deTodos = JSON.parse(localStorage.getItem('morphiqpos-apariencia') || 'null'); } catch (e) {}
    if (!deTodos || typeof deTodos !== 'object') deTodos = {};
    var t = localStorage.getItem('morphiqpos-tema');
    if (t !== 'light' && t !== 'dark') t = deTodos.tema === 'dark' ? 'dark' : 'light';
    d.setAttribute('data-theme', t); d.style.colorScheme = t;
    var mov = localStorage.getItem('morphiqpos-movimiento');
    if (mov !== 'calma' && mov !== 'viva' && mov !== 'normal') mov = deTodos.movimiento;
    if (mov !== 'calma' && mov !== 'viva') mov = 'normal';
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) mov = 'calma';
    d.setAttribute('data-movimiento', mov);
    // Abierta como app (pantalla de inicio o ventana propia): lo mismo que src/site/pwa.ts, desde antes de pintar.
    var inst = navigator.standalone === true;
    var modos = ['standalone', 'fullscreen', 'minimal-ui', 'window-controls-overlay'];
    for (var q = 0; q < modos.length && !inst; q++) inst = !!(window.matchMedia && matchMedia('(display-mode: ' + modos[q] + ')').matches);
    if (inst) d.setAttribute('data-instalada', '');
  } catch (e) {}
  // La carga (index.html → #arranque; sale con src/site/carga.ts). Va animada sólo la primera vez que esta pestaña abre,
  // con la puerta cerrada y sin «calma»; si no, el logo quieto y un fundido. Se decide aquí para que el primer cuadro ya
  // sea el bueno. Mientras llega el resto, se anota lo que pasa: cuándo quedó el ícono y si alguien la saltó, con un
  // toque o una tecla (los dígitos se guardan: cuentan para el PIN).
  var raiz = document.documentElement;
  var carga = { viva: false, desde: performance.now(), icono: 0, saltada: false, teclas: '', avisa: null, fin: function () {} };
  window.__carga = carga;
  try {
    carga.viva = raiz.getAttribute('data-movimiento') !== 'calma' && !sessionStorage.getItem('morphiqpos-carga') && !sessionStorage.getItem('morphiqpos-persona');
    sessionStorage.setItem('morphiqpos-carga', '1');
  } catch (e) { carga.viva = false; }
  raiz.setAttribute('data-carga', carga.viva ? 'viva' : 'quieta');
  var antes = document.createElement('link');
  antes.rel = 'preload'; antes.as = 'image';
  antes.href = carga.viva ? '/morphiqpos/assets/animacion/icono-entrada-transparente.webp' : '/brand/logo/morphiq-stack-sobre-color-sin-fondo.svg';
  document.head.appendChild(antes);
  var quieta = function () {
    carga.viva = false;
    if (carga.avisa) carga.avisa(); else raiz.setAttribute('data-carga', 'quieta');
  };
  // `load` y `error` de una imagen no burbujean: se escuchan en captura, desde antes de que exista el <body>.
  var imagen = function (e) {
    var img = e.target;
    if (!img || img.tagName !== 'IMG' || !img.closest || !img.closest('#arranque')) return;
    var bien = e.type === 'load';
    if (img.className === 'a-arranque-logo') { if (!bien) img.parentNode.setAttribute('data-sin-logo', ''); return; }
    if (!bien) { if (carga.viva) quieta(); return; }
    if (!carga.viva) return;
    carga.icono = performance.now();
    img.parentNode.setAttribute('data-listo', '');
    if (carga.avisa) carga.avisa();
  };
  document.addEventListener('load', imagen, true);
  document.addEventListener('error', imagen, true);
  if (carga.viva) {
    // Si a 1.2 s el ícono no ha llegado, ya no alcanza a formarse antes del tope (3 s): el logo quieto.
    setTimeout(function () { if (carga.viva && !carga.icono) quieta(); }, 1200);
    var salta = function () { carga.saltada = true; if (carga.avisa) carga.avisa(); };
    // La tecla se queda aquí: si siguiera su camino, la entrada (que se monta al momento) la contaría otra vez.
    var tecla = function (e) {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopImmediatePropagation();
      if (/^[0-9]$/.test(e.key)) carga.teclas += e.key;
      salta();
    };
    addEventListener('keydown', tecla, true);
    addEventListener('pointerdown', salta, true);
    carga.fin = function () { removeEventListener('keydown', tecla, true); removeEventListener('pointerdown', salta, true); };
  }
  // Personalización (clave JSON `morphiqpos-personal`): mismos atributos y variables que src/site/prefs.ts.
  // Los valores por defecto deben coincidir con PERSONAL_DEF. El ahorro no existe antes de pintar (0).
  try {
    var d2 = document.documentElement;
    var o = null;
    try { o = JSON.parse(localStorage.getItem('morphiqpos-personal') || 'null'); } catch (e) {}
    if (!o || typeof o !== 'object') o = {};
    // Antes se guardaba todo, hasta lo de fábrica: de eso (sin `v: 2`) sólo cuenta lo que se cambió.
    var suyas = { transparencia: 0.4, fondoEstilo: 'fluida', fondoIntensidad: 1, cifras: 'delgada', colorCategoria: true };
    for (var s in suyas) if (s in deTodos && (!(s in o) || (o.v !== 2 && o[s] === suyas[s]))) o[s] = deTodos[s];
    var num = function (v, def, min, max, paso) {
      if (typeof v !== 'number' || !isFinite(v)) return def;
      var c = Math.min(max, Math.max(min, v));
      return Math.min(max, Math.max(min, Number((Math.round((c - min) / paso) * paso + min).toFixed(4))));
    };
    var bool = function (v, def) { return typeof v === 'boolean' ? v : def; };
    var uno = function (v, lista, def) { return typeof v === 'string' && lista.indexOf(v) >= 0 ? v : def; };
    var si = function (b) { return b ? 'si' : 'no'; };
    var al = ['no', 'destacadas', 'todas'];
    var transparencia = num(o.transparencia, 0.4, 0, 0.85, 0.01);
    var radio = num(o.desenfoqueRadio, 18, 4, 40, 1);
    var fuerza = num(o.bordeFuerza, 0.6, 0, 1, 0.05);
    var grosor = num(o.bordeGrosor, 1.5, 1, 4, 0.5);
    var rfuerza = num(o.rellenoFuerza, 0.6, 0.1, 1, 0.05);
    var intensidad = num(o.fondoIntensidad, 1, 0, 1, 0.05);
    var saturacion = num(o.fondoSaturacion, 1, 0.4, 1.6, 0.05);
    var cpeso = num(o.cifraPeso, 250, 150, 450, 10);
    var cdec = num(o.cifraDecimales, 0.42, 0.3, 0.7, 0.02);
    var cmon = num(o.cifraMoneda, 0.42, 0.3, 0.7, 0.02);
    d2.setAttribute('data-desenfoque', si(bool(o.desenfoque, false)));
    d2.setAttribute('data-bordes', uno(o.bordes, al, 'destacadas'));
    d2.setAttribute('data-borde-tecnica', uno(o.bordeTecnica, ['mascara', 'esquina', 'bisel', 'lados', 'esquinas', 'fundido', 'biselFino', 'metal', 'opuestas'], 'esquina'));
    d2.setAttribute('data-borde-luz', si(bool(o.bordeLuz, true)));
    d2.setAttribute('data-relleno', uno(o.relleno, al, 'no'));
    d2.setAttribute('data-relleno-dir', uno(o.rellenoDireccion, ['vertical', 'horizontal', 'diagonal', 'esquinas'], 'diagonal'));
    d2.setAttribute('data-brillo', si(bool(o.brillo, true)));
    d2.setAttribute('data-vidrioso', si(bool(o.vidrioso, true)));
    if (bool(o.vidrioso, true) && transparencia >= 0.5) d2.setAttribute('data-esmerilado', '');
    d2.setAttribute('data-fondo-estilo', uno(o.fondoEstilo, ['fluida', 'grano', 'aurora', 'seda'], 'fluida'));
    d2.setAttribute('data-fichas-liquidas', si(bool(o.fichasLiquidas, false)));
    d2.setAttribute('data-comanda-liquida', si(bool(o.comandaLiquida, true)));
    d2.setAttribute('data-color-categoria', si(bool(o.colorCategoria, true)));
    d2.setAttribute('data-cifras', uno(o.cifras, ['delgada', 'cursiva', 'contorno', 'apilada', 'tambor', 'segmentos', 'matriz', 'matrizFina'], 'delgada'));
    d2.setAttribute('data-estados', uno(o.estados, ['tipo', 'grabado', 'luz', 'canto', 'instrumento'], 'tipo'));
    d2.setAttribute('data-pestanas', uno(o.pestanas, ['claras', 'color'], 'claras'));
    d2.setAttribute('data-avisos', uno(o.avisos, ['barra', 'llegar'], 'barra'));
    var anims = ['gota', 'estirar', 'cobro', 'construccion', 'graficas', 'morph', 'indicador'];
    var oa = o.animaciones && typeof o.animaciones === 'object' ? o.animaciones : {};
    var sin = [];
    for (var i = 0; i < anims.length; i++) if (oa[anims[i]] === false) sin.push(anims[i]);
    if (sin.length) d2.setAttribute('data-sin', sin.join(' ')); else d2.removeAttribute('data-sin');
    var st = document.getElementById('a-personal');
    if (!st) { st = document.createElement('style'); st.id = 'a-personal'; document.head.appendChild(st); }
    st.textContent = ':root{--a-transparencia:' + transparencia + ';--a-desenfoque:' + radio + 'px;--a-borde-fuerza:' + fuerza + ';--a-borde-grosor:' + grosor + 'px;--a-relleno-fuerza:' + rfuerza + ';--a-fondo-intensidad:' + intensidad + ';--a-fondo-saturacion:' + saturacion + ';--a-cifra-peso:' + cpeso + ';--a-cifra-dec:' + cdec + ';--a-cifra-mon:' + cmon + '}';
  } catch (e) {}
})();
