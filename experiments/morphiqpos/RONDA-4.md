# Ronda 4 · Avance

Para retomar con el contexto limpio: lee esto, `NOTAS.md` (sección «Ronda 4») y `git log`.

Encargo: el experimento que se llamaba Aura es la interfaz final de MorphiqPOS. Siete bloques, en orden.
Cada bloque cierra con `npm run build`, `npm run typecheck`, `npm test`, revisión en el navegador a 1440,
1024 y 390 px (claro, oscuro, normal y calma), notas y commits pequeños en `main`.

| Bloque | Qué | Estado |
| --- | --- | --- |
| 1 | Nombre y marca: carpeta, ruta, redirección, migración de preferencias, logo, favicon y ticket | hecho |
| 2 | Barras nativas, vidrio teñido y vidrio tardío | hecho |
| 3 | Tomar orden (comanda en menú líquido), Cobrar y Corte | hecho |
| 4 | Sonido de Sound Lab | hecho |
| 5 | Fondo que reacciona | hecho |
| 6 | Pase final y recorrido de un turno | hecho |
| 7 | `PLAN-APP.md` | hecho |

## Bloque 1

- [x] `experiments/aura` → `experiments/morphiqpos` (`git mv`).
- [x] Ruta `/morphiqpos`; `/aura` redirige en `vercel.json` y `middleware.js`, con el candado.
- [x] Claves de `localStorage` con `aura` → nuevas, migradas solas.
- [x] «Aura» fuera de títulos, metadatos, `meta.json`, textos, archivos, componentes, comentarios y notas.
- [x] Logo: `LogoMorphiq` con las piezas de `site/brand/logo/`; favicon SVG y PNG 32/180.
- [x] Ticket con el logo de una tinta.
- [x] Marca en títulos de pantalla, recibo, corte impreso, folios `MP-` e inicio.

**Lo que falta de fuera.** `site/brand/logo/` no existe: ni en `main`, ni en otras ramas, ni en `MorphiqPOS`
ni en `morphiq-pos-apps`, ni en Drive, ni en producción (`/brand/logo/LEEME.txt` da 404). Sólo están los PNG y
WEBP viejos, que el encargo prohíbe. Lo que se hace mientras: todo el sistema del logo apunta a los nombres
de archivo de un solo mapa (`src/ui/logo.tsx`), con respaldo tipográfico mientras no estén. Al subir la
carpeta, el logo aparece solo; si los nombres son otros, se cambia ese mapa y nada más. (Llegó después: ver
«Marca MorphiqPOS» en `NOTAS.md`.)

Los resúmenes de Cobrar y Corte en `routes.ts` se actualizaron en el bloque 3.

## Bloque 2

- [x] Sin barra nativa en ninguna zona; velos de borde con `.a-desliza` y `.a-desliza-x`, medidos en `ui/desliza.ts`.
- [x] Causa del vidrio teñido: la pastilla «Ver comanda» invisible pero en pantalla (el motor sólo mira la
  intersección) se fundía con «Enviar a cocina» y la barra. Se estaciona fuera; las gotas de calentamiento, al
  borde.
- [x] Vidrio tardío: se monta con su pantalla y su anfitrión espera a `data-glass-ready` (`ui/vidrio-listo.ts`).
- [x] Pruebas cuadro por cuadro (vidrio invisible junto a uno visible; anfitrión visible sin dibujar) en todas
  las pantallas a 1440, 1024/768 y 390, claro y oscuro, normal y calma: limpias.
- [x] 20 platillos + 30 toques al mismo: sin barra y sin cambio de color de «Enviar a cocina» a 1440, 1024 y 390,
  claro y oscuro.
- [x] `assets/cover.webp` otra vez (dice MorphiqPOS).

## Bloque 3

- [x] Orden: la comanda sale de la píldora como menú líquido (teléfono y tablet); las gotas se funden en la
  cuenta de la píldora aunque esté cerrada; Personalizar también se abre desde su botón en el teléfono.
- [x] Cobrar: propina compacta (rápidas + «Otra» en porcentaje o monto), dividir y la cuenta en una tarjeta; la
  cuenta en menú líquido por secciones. Con 25 platillos cabe sin desplazar a 1440 × 900 y 1024 × 768.
- [x] Marco: ya no desplaza pantallas que caben (margen del encabezado) ni se mueve 1 px de lado en el teléfono.
- [x] Corte: «¿Cuánto contaste?» compacto con teclado que se abre billete por billete (manda el último usado);
  fondo con cifras rápidas + «Otro»; propina de cocina con `Repartir`; «Cerrar turno» con la escena del cobro y el
  corte impreso al final.
- [x] Piezas: «Otra cifra» y «Repartir».
- [x] build, typecheck, test; navegador a 1440 / 1024 / 390 (y 360), claro y oscuro, normal y calma.

## Bloque 4

- [x] Motor y 63 sonidos de Sound Lab copiados tal cual del registro (`src/sonido/sound-lab/`); `LICENCIA-SOUND-LAB.md`
  con el commit `6d8aba2` de `DavidHDev/react-bits` y el texto de la licencia.
- [x] Lista de momentos compartida con el bloque 5 (`src/momentos.ts`, `momento(id, { desde })`).
- [x] Mapa, gestor con las reglas de MorphiqPOS (primer toque, un toque un sonido, lo de paso cede, sin ráfagas,
  sin encimarse) y un solo oyente de toques.
- [x] Panel «Sonido»: perfil, volumen, teclado, momentos con oír y cambiar, «Oír un turno».
- [x] Momentos conectados en todas las pantallas; lo que calla, anotado en NOTAS.
- [x] Revisado en el navegador: nada antes del primer toque, uno por toque, Apagado en silencio, calma.

## Bloque 5

- [x] Director `src/fondo/reaccion.ts` conectado a `momento()`: susurro, respuesta, momento y estado lento.
- [x] Malla con dos pulsos, color/alcance/duración por pulso y paleta que llega desde un punto; CSS igual.
- [x] Reglas: origen, una a la vez con respiros, quietud al teclear cifras, hueco en el centro, sube rápido y se
  va despacio, el vidrio no cambia de color, calma sin pulsos.
- [x] Panel: «Color» y «Fondo» (responde, cuánto, susurros, lo que dura minutos, probar).
- [x] Piezas: «Fondo que responde».
- [x] Revisado: WebGL y CSS, claro y oscuro, 1440/1024/390, normal y calma.

## Bloque 6

- [x] Turno completo con sonido y fondo en 1440 (claro, ratón), 1024 (claro, táctil) y 390 (oscuro, táctil): sin
  errores ni desbordes, un sonido y una luz por paso.
- [x] Fondo dos minutos en reposo (mapa y Cocina): siempre en movimiento, sin saltos.
- [x] Auditoría anti-slop y pautas web: el signo y la unidad no se separan de la cifra (Corte y una veintena de lugares más).
- [x] Nombres accesibles revisados en el navegador (ocho pantallas y el panel).
- [x] Ancho del `<img>` del logo: lo da `ui/logo.tsx` con las medidas de cada archivo.

## Bloque 7

- [x] `PLAN-APP.md`: qué hay hoy (POS web y `morphiq-pos-apps`), qué pide cada pantalla, qué se puede en
  PWA-Android, PWA-iPhone, *wrapper* y nativo (con fuente y fecha), la comparación, el camino, las pruebas en
  teléfonos reales con qué resultado lleva a qué, y cómo conviven la PWA, el `.exe` y el `.apk`.
- [x] Sin instalar nada, sin manifiesto, sin service worker y sin cambiar el POS.

## Después de la ronda · PWA y «Este aparato»

Los pasos 1 y 2 de `PLAN-APP.md`. Detalle en `NOTAS.md` (sección 10, al final).

- [x] Manifiesto, íconos provisionales e insignia de avisos (hoy son los oficiales).
- [x] Service worker con la versión del build: sin guardar el documento (el candado decide), sin red sigue andando
  y «Sin internet» vuelve sola. No se registra dentro del `.exe` ni del `.apk`.
- [x] Instalar: «Instalar app» en Ajustes rápidos y en el panel; los pasos del iPhone en el panel.
- [x] `capacidades()` en un solo lugar.
- [x] Háptica en `momento()` por peso, con «Vibración» en Sonido y en Ajustes rápidos (No / Con el sonido / Siempre);
  el truco del `switch` en el iPhone.
- [x] Pantalla encendida (No / En Cocina / Todo el turno).
- [x] Avisos locales con el POS en segundo plano: comandas de Cocina y «Llamar al mesero».
- [x] «Enviar por WhatsApp» con la hoja del sistema y el ticket como imagen.
- [x] QR de mesa: «Escanear» en Mesas y `?mesa=` en la dirección.
- [x] Imprimir por `window.MorphiqApp`:
  - ESC/POS con la página y el corte del perfil, o HTML;
  - reintento con el mismo id;
  - cajón al cerrar el turno, y aviso si no abre.

  Las muestras (panel, Componentes) siguen simuladas.
- [x] Revisión con agentes que sólo leen: 14 hallazgos confirmados y arreglados (`NOTAS.md`).
- [x] Panel → «Este aparato», con un «Probar» por función y «Copiar el informe».
- [ ] Pruebas en teléfonos reales (paso 2 de `PLAN-APP.md`): las hace Miguel con «Este aparato» y la tabla del plan.
- [ ] Paso 3 (*wrapper* de iOS, subir Capacitor, nativo): según lo que digan esas pruebas.

## Para retomar

- El logo, los íconos y la portada ya son los de la marca: ver «Marca MorphiqPOS» en `NOTAS.md`.
- Siguiente: las pruebas en teléfonos reales con «Este aparato» (paso 2 de `PLAN-APP.md`) y, con sus resultados,
  el paso 3.
