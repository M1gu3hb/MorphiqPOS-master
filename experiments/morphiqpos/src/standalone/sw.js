// El service worker de MorphiqPOS instalado (alcance /morphiqpos). Lo registra src/site/pwa.ts.
//
// La regla del laboratorio, la misma de /pet: el documento SIEMPRE pasa por el servidor, para que el candado siga
// decidiendo quién entra. Aquí sólo se guardan los archivos de la app (JS, CSS, íconos, fuentes): con la app abierta,
// sin internet se sigue usando (las pantallas ya están guardadas) y al abrirla sin conexión sale «Sin internet» con la
// marca, que vuelve sola cuando regresa la red.
//
// Tres guardados:
//  · inmutables: los trozos con hash (`js/chunk-*.js`) y las fuentes. Nunca cambian: primero el guardado. No se borran
//    al cambiar de versión (una pestaña vieja puede pedir un trozo de antes), sólo se recortan a los más recientes.
//  · vivos: app.js, app.css, head.js, el manifiesto, los íconos (con sus paletas y el .ico), la animación de la carga,
//    las imágenes de la maqueta y los logos. Pueden cambiar con cada publicación: primero la red, el guardado si no hay.
//  · sonidos: los archivos de audio de las familias (assets/sonidos/<familia>/*.wav). Tampoco cambian (si uno
//    cambia, cambia `SONIDOS` y se bajan de nuevo): primero el guardado. Van aparte para que no compitan por
//    lugar con los trozos de código. Los de la familia puesta los baja el gestor tras el primer toque; los demás los
//    manda guardar la página en ratos libres (site/pwa.ts). Así, sin internet el POS sigue sonando.
// Lo que la página ya bajó antes de que este service worker la cuidara (la primera visita) se lo pasa ella con un
// mensaje y aquí se guarda. `__BUILD__` es la versión del build (scripts/build.mjs): cada publicación trae uno nuevo,
// que entra solo y tira el guardado vivo de la anterior.

const VERSION = `morphiqpos-${__BUILD__}`
const INMUTABLES = 'morphiqpos-inmutables'
const VIVOS = `${VERSION}-vivos`
const SONIDOS = 'morphiqpos-sonidos-1'
const TOPE_INMUTABLES = 160
const ALCANCE = '/morphiqpos'

// Sólo se guarda un archivo de verdad: una respuesta buena, de aquí y que no sea HTML (la pantalla del candado o una
// página de error nunca toman el lugar de un JS, un CSS o un ícono).
const guardable = (res) => res.ok && res.type === 'basic' && !/text\/html/.test(res.headers.get('content-type') || '')

const esInmutable = (p) => /^\/morphiqpos\/js\/chunk-[\w-]+\.js$/.test(p) || /^\/fonts\/[\w-]+\.woff2$/.test(p)
const esSonido = (p) => /^\/morphiqpos\/assets\/sonidos\/[\w-]+\/[\w-]+\.wav$/.test(p)
const esVivo = (p) =>
  /^\/morphiqpos\/(js\/app\.js|css\/[\w-]+\.css|assets\/(head\.js|manifest\.webmanifest|iconos\/(paletas\/)?[\w-]+\.(png|ico|webp)|(animacion|maqueta)\/[\w-]+\.webp))$/.test(p) ||
  p === '/fonts.css' ||
  /^\/brand\/logo\/[\w-]+\.(svg|png)$/.test(p)

self.addEventListener('install', () => {
  // Nada que precargar: lo vivo se guarda al pedirse. Entra en cuanto se instala (no cambia nada de lo que ya corre:
  // el documento no se guarda y lo demás es primero la red).
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const nombre of await caches.keys()) if (nombre.startsWith('morphiqpos-') && nombre !== INMUTABLES && nombre !== VIVOS && nombre !== SONIDOS) await caches.delete(nombre)
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable().catch(() => {})
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return
  const p = url.pathname

  if (req.mode === 'navigate') {
    if (p !== ALCANCE && !p.startsWith(`${ALCANCE}/`)) return
    event.respondWith(
      (async () => {
        try {
          return (await event.preloadResponse) || (await fetch(req))
        } catch {
          return sinInternet()
        }
      })(),
    )
    return
  }
  if (url.search) return
  if (esInmutable(p)) event.respondWith(primeroGuardado(req, INMUTABLES))
  else if (esSonido(p)) event.respondWith(primeroGuardado(req, SONIDOS))
  else if (esVivo(p)) event.respondWith(primeroRed(req))
})

// La página avisa qué bajó antes de estar cuidada (pwa.ts) y aquí se guarda lo que toque. También abre el POS al tocar
// un aviso (notificationclick, más abajo).
self.addEventListener('message', (event) => {
  const datos = event.data
  if (!datos || datos.tipo !== 'guardar' || !Array.isArray(datos.urls)) return
  event.waitUntil(
    Promise.all(
      datos.urls.slice(0, 200).map(async (u) => {
        let url
        try {
          url = new URL(u, location.origin)
        } catch {
          return
        }
        if (url.origin !== location.origin || url.search) return
        const p = url.pathname
        const nombre = esInmutable(p) ? INMUTABLES : esSonido(p) ? SONIDOS : esVivo(p) ? VIVOS : null
        if (!nombre) return
        const cache = await caches.open(nombre)
        if (nombre !== VIVOS && (await cache.match(p))) return
        try {
          const res = await fetch(p, { cache: 'no-cache' })
          if (guardable(res)) await cache.put(p, res)
        } catch {}
      }),
    ).then(() => recortar(caches.open(INMUTABLES))),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const destino = new URL((event.notification.data && event.notification.data.url) || `${ALCANCE}/mesas`, location.origin)
  if (destino.origin !== location.origin || !(destino.pathname === ALCANCE || destino.pathname.startsWith(`${ALCANCE}/`))) return
  event.waitUntil(
    (async () => {
      const abiertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const delPos = abiertas.find((c) => {
        const p = new URL(c.url).pathname
        return p === ALCANCE || p.startsWith(`${ALCANCE}/`)
      })
      if (delPos) {
        await delPos.focus().catch(() => {})
        delPos.postMessage({ tipo: 'ir', url: destino.pathname + destino.search })
        return
      }
      await self.clients.openWindow(destino.href).catch(() => {})
    })(),
  )
})

async function primeroGuardado(req, nombre) {
  const guardado = await caches.match(req, { cacheName: nombre })
  if (guardado) return guardado
  const res = await fetch(req)
  if (guardable(res)) {
    const cache = await caches.open(nombre)
    await cache.put(req, res.clone()).catch(() => {})
    if (nombre === INMUTABLES) recortar(cache)
  }
  return res
}

async function primeroRed(req) {
  const cache = await caches.open(VIVOS)
  try {
    const res = await fetch(req)
    if (guardable(res)) await cache.put(req, res.clone()).catch(() => {})
    return res
  } catch (err) {
    const guardado = await cache.match(req)
    if (guardado) return guardado
    throw err
  }
}

/** Deja sólo los más recientes (las claves salen en el orden en que se guardaron). */
async function recortar(cache) {
  const claves = await (await cache).keys()
  for (const k of claves.slice(0, Math.max(0, claves.length - TOPE_INMUTABLES))) await (await cache).delete(k)
}

/**
 * La pantalla sin conexión: el degradado de la marca (el mismo de la carga, en src/styles/app.css), su logo y una tarjeta
 * de cristal. El logo se guarda desde la primera visita (site/pwa.ts); si no está, queda el nombre en texto.
 */
function sinInternet() {
  const html = `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#d78eed">
<title>Sin internet · MorphiqPOS</title>
<link rel="icon" type="image/png" href="/morphiqpos/assets/iconos/icono-32.png">
<style>
@font-face{font-family:Geist;src:url(/fonts/geist.woff2) format("woff2");font-weight:100 900;font-display:swap}
*{box-sizing:border-box}
html{height:100%;background:#b879f2}
body{min-height:100%;margin:0;display:grid;justify-items:center;align-content:center;gap:36px;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));font-family:Geist,system-ui,sans-serif;color:#17131f;-webkit-font-smoothing:antialiased}
body::before{content:"";position:fixed;inset:0;z-index:-1;background:radial-gradient(76.2% 76.2% at 52.7% 50.8%,rgb(177 144 255/.45),rgb(177 144 255/.376) 20%,rgb(177 144 255/.219) 40%,rgb(177 144 255/.089) 60%,rgb(177 144 255/.018) 85%,rgb(177 144 255/0)),radial-gradient(117.2% 117.2% at 2.9% 98.6%,rgb(122 60 240/.95),rgb(122 60 240/.794) 20%,rgb(122 60 240/.462) 40%,rgb(122 60 240/.188) 60%,rgb(122 60 240/.037) 85%,rgb(122 60 240/0)),radial-gradient(126% 126% at 96.7% 98.6%,rgb(255 143 207/.92),rgb(255 143 207/.769) 20%,rgb(255 143 207/.447) 40%,rgb(255 143 207/.182) 60%,rgb(255 143 207/.036) 85%,rgb(255 143 207/0)),radial-gradient(111.3% 111.3% at 98.6% 7.8%,rgb(224 82 217/.9),rgb(224 82 217/.752) 20%,rgb(224 82 217/.437) 40%,rgb(224 82 217/.178) 60%,rgb(224 82 217/.035) 85%,rgb(224 82 217/0)),radial-gradient(111.3% 111.3% at 6.8% 4.9%,rgb(249 242 255/.95),rgb(249 242 255/.794) 20%,rgb(249 242 255/.462) 40%,rgb(249 242 255/.188) 60%,rgb(249 242 255/.037) 85%,rgb(249 242 255/0)),#9a5cff}
.marca{display:block;width:min(56vw,34vh,240px);color:#fff;text-align:center}
.marca img{display:block;width:100%;height:auto}
.marca b{font-size:34px;font-weight:300;letter-spacing:-.035em}
.marca img+b{display:none}
main{width:min(100%,380px);padding:30px 28px 28px;border-radius:30px;text-align:center;background:rgb(255 255 255/.72);border:1px solid rgb(255 255 255/.7);box-shadow:0 24px 60px -20px rgb(52 12 120/.45);-webkit-backdrop-filter:blur(24px) saturate(1.35);backdrop-filter:blur(24px) saturate(1.35)}
h1{font-size:34px;font-weight:300;letter-spacing:-.03em;line-height:1.05;margin:0 0 12px;text-wrap:balance}
p{font-size:15px;line-height:1.5;color:#4b4358;margin:0 0 24px;text-wrap:pretty}
a{display:inline-flex;align-items:center;gap:8px;height:44px;padding:0 22px;border-radius:999px;background:#17131f;color:#fff;font-size:15px;font-weight:500;text-decoration:none;transition:transform 160ms cubic-bezier(.23,1,.32,1)}
a:active{transform:scale(.97)}
a:focus-visible{outline:2px solid #17131f;outline-offset:3px}
@media (prefers-reduced-motion:reduce){a{transition:none}a:active{transform:none}}
</style>
</head>
<body>
<span class="marca" role="img" aria-label="MorphiqPOS" translate="no"><img src="/brand/logo/morphiq-stack-sobre-color-sin-fondo.svg" width="1180" height="787" alt="" onerror="this.remove()"><b>MorphiqPOS</b></span>
<main>
<h1>Sin internet</h1>
<p>Para abrir el POS hace falta conexión. En cuanto regrese, esta pantalla se va sola.</p>
<a href="">Reintentar</a>
</main>
<script>
// Vuelve sola: al regresar la red (\`online\`), al volver a la app y cada pocos segundos mientras se ve. La prueba pide
// el manifiesto con una consulta (el service worker deja pasar lo que lleva consulta) y sin guardado.
(function(){var yendo=false;function probar(){if(yendo||document.visibilityState!=='visible')return;fetch('/morphiqpos/assets/manifest.webmanifest?vivo='+Date.now(),{cache:'no-store'}).then(function(r){if(r.ok&&!yendo){yendo=true;location.reload()}}).catch(function(){})}
addEventListener('online',probar);document.addEventListener('visibilitychange',probar);setInterval(probar,5000)})()
</script>
</body>
</html>`
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } })
}
