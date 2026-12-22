# MorphiqPOS · Ronda 5 · avance

De «demo pulido» a «el POS completo»: entrada con PIN y roles, barra lateral, cocina con ida y vuelta,
los flujos que faltaban, ayuda dentro del producto, sonido nuevo y la APK. **Sin backend**: todo sigue
siendo datos de ejemplo en memoria o en `localStorage`; lo que dependería de un servidor se simula con
tiempos realistas.

Si arrancas con el contexto limpio: lee este archivo, `NOTAS.md` (sección 11, «Ronda 5») y `git log`.
La auditoría que ordena el bloque 5 está en `AUDITORIA-UX.md`.

## Bloques

| # | Bloque | Estado |
|---|--------|--------|
| 1 | Investigación (@rondesignlab) y auditoría UX | **hecho** |
| 2 | Entrada con PIN, roles y revelación del gradiente | **hecho** |
| 3 | Barra lateral (la misma navegación, dos formas) | **hecho** |
| 4 | Enviar a cocina con ida y vuelta | **hecho** |
| 5 | UX de todo el flujo y lo que falta (según la auditoría) + ayuda | **hecho** |
| 6 | Sonido nuevo (bibliotecas con licencia, dos familias) | **hecho** |
| 7 | APK Android (`morphiq-pos-apps`, cliente `morphiqpos`) | **hecho; falta un comando** (la firma) |
| 8 | Pasada final (slop, guías web, accesibilidad, turno completo por rol) | **hecho** |

## Bloque 1 · hecho

- [x] Leídos los documentos y el código de base (lista en el encargo).
- [x] Confirmados en el código los ocho puntos de partida (tabla en `AUDITORIA-UX.md` §1).
- [x] @rondesignlab: 14 shots recientes vistos en su archivo original; qué se toma de cada uno en
      `NOTAS.md` §11.1.
- [x] Recorrido del POS como mesero, cocina, caja y dueña a 390, 1024 y 1440 px.
- [x] `AUDITORIA-UX.md`: hallazgos por pantalla y persona, lo que falta, prioridades.

## Bloque 2 · hecho

- [x] Personas y roles de ejemplo (`src/data/personal.ts`) y permisos por ruta (`src/site/routes.ts`).
- [x] Quién entró (`src/site/persona.ts`): fases `cerrada · entrando · dentro · saliendo`, en
      `sessionStorage`; `data-puerta` en `<html>`.
- [x] Pantalla del PIN (`src/site/entrada.tsx`, `src/styles/partes/entrada.css`): teclado de la familia
      de Cobrar, cuentas que se llenan, PIN equivocado con material y movimiento, fichas de prueba.
- [x] Revelación: velo del sombreador (`velo()` en `fondo/malla.ts`) con tres variantes (iris, domo,
      cortina) y fundido en calma; logo, saludo, placa y gota se vuelven cabecera, ficha, tarjeta y
      marca de la navegación. Al salir, la misma coreografía al revés.
- [x] Guardia de roles: una URL ajena lleva a la pantalla del rol; la navegación sólo muestra lo suyo.
- [x] Panel → «Entrada»: variante de revelación y «Repetir la entrada».
- [x] Dónde más se aplicó: Mesas («Quién atiende» ya viene puesto) y Corte (lo cierra quien entró).
- [x] Comprobado a 1440, 1024 y 390 px, claro y oscuro, normal y calma; build, typecheck y pruebas.

## Bloque 3 · hecho

- [x] Una sola navegación en dos formas (`src/site/navegacion.tsx`): cápsula abajo y barra de lado, el
      mismo vidrio del kit. `src/site/nav.ts` decide la forma (automática por ancho y orientación, o
      fija desde el panel) y si va con nombres o plegada.
- [x] Barra de lado: logo, sucursal y botón de plegar; paradas por grupo y por rol; al pie, la persona
      con su salida, el tema y el engrane (`src/site/herramientas.tsx`). La lente líquida viaja en
      vertical.
- [x] Lo pendiente con cifra en un pozo del material: mesas que llaman y comandas en curso.
- [x] Cambio de forma y plegado como transición de vista: vidrio, marca y paradas viajan
      (`src/styles/partes/nav.css`).
- [x] Revisado lo que dependía de la cápsula: entrada con PIN, comanda de Orden, Corte, avisos, tarjeta
      despegada, panel.
- [x] Panel → «Navegación»: Dónde va (Automática · Abajo · Lateral) y Barra lateral (Automática · Con
      nombres · Sólo íconos).
- [x] Íconos de «Día» y «Vitrina» distintos; «Piezas» → «Vitrina»; «Dashboard del día» → «El día».
- [x] Comprobado a 1440, 1280, 1024, 820 y 390 px, claro y oscuro, normal y calma; build, typecheck y
      pruebas. Notas y referencias en `NOTAS.md` §11.3.
- [x] Para el bloque 4: la cuenta de la parada Cocina pasó a «comandas nuevas, sin empezar». El aviso
      de «lista para servir» nace arriba al centro (la parada cambia de sitio con la forma de la
      navegación); la cifra de Mesas cambia a la vez.

## Bloque 4 · hecho

- [x] La familia de estados (`src/site/idavuelta.ts`): enviando · recibido · en curso · listo · fallo,
      y «reintentar» manda el mismo trabajo. Cómo se dibuja: `src/ui/idavuelta.tsx` (recorrido, sello,
      línea de estado) y `src/styles/partes/idavuelta.css`.
- [x] Tomar orden: la comanda va por rondas, cada una con su recorrido; el botón de enviar se
      transforma; fallo con «Reintentar» sin duplicar (`src/routes/orden.tsx`, `src/ui/vuelta-cocina.tsx`).
- [x] Cocina: «Nueva · sin empezar» y «Empezar»; lo que se toca mueve el estado del mesero.
- [x] Mesas: sello en la mesa, «En cocina» en su detalle, «Servida» sobre la ronda lista, resumen.
- [x] Navegación: Cocina cuenta las nuevas; Mesas suma lo listo para servir y lo que no llegó.
- [x] «Lista para servir» como momento (sonido, vibración, fondo) y aviso si no se está viendo
      (`src/site/cocina-avisa.ts`).
- [x] El otro lado simulado, con dos ritmos (`src/site/cocina-simulada.ts`).
- [x] Sin conexión: aviso fijo y cola de comandas (`src/ui/sin-red.tsx`).
- [x] El patrón en lo demás: terminal de tarjeta (`src/site/terminal.ts`), recibo por correo y ticket
      por WhatsApp (`src/ui/boton-envio.tsx`), resumen del corte, pie de la impresora.
- [x] Panel → «Cocina, terminal y red»; vitrina → «Ida y vuelta».
- [x] Comprobado a 1440, 1024 y 390 px, claro y oscuro, normal y calma; build, typecheck y pruebas.
      Notas en `NOTAS.md` §11.4.
- [x] Para el bloque 6: los momentos `llego`, `listaServir` y `empezar` ya tienen sonido en las tres
      familias.
- [x] Para el bloque 5: autorizar con el PIN de gerencia descuentos, cortesías y cancelaciones
      (`src/ui/autorizar.tsx`).

## Bloque 5 · hecho

- [x] El turno en memoria lleva caja, descuentos, cortesías, cancelaciones, clientes y reservas
      (`src/site/sesion.ts`, `src/data/caja.ts`, `src/data/clientes.ts`); la carta es viva
      (`src/site/carta.ts`) y el equipo también, con sus PIN en `localStorage` (`src/site/equipo.ts`).
- [x] «Lo autoriza gerencia» con PIN (`src/ui/autorizar.tsx`), motivos a un toque (`src/ui/motivos.tsx`)
      y cifra tecleada (`src/ui/tecleada.tsx`).
- [x] Caja: abrir turno, entradas y salidas, tickets del turno con cancelación, corte que cuadra
      (`src/ui/caja.tsx`, `src/routes/corte.tsx`).
- [x] Cobrar: descuento con tope, cliente frecuente, «cada quien lo suyo» (`src/ui/cuenta/`).
- [x] Tomar orden: la línea se abre (editar, «va después», cancelar, cortesía) y búsqueda en la carta
      (`src/ui/comanda/hoja-linea.tsx`).
- [x] Cocina: agotados, canceladas tachadas, alergia arriba de la ficha (`src/ui/cocina/agotados.tsx`).
- [x] Mesas: mover la cuenta, pasar de mesero, reservas, cola «Qué sigue», deshacer en los avisos
      (`src/routes/mesas.tsx`, `src/ui/mesas/reserva.tsx`).
- [x] «Negocio» para la dueña: reportes, carta, equipo y clientes (`src/routes/negocio.tsx`,
      `src/ui/negocio/`, `src/data/reportes.ts`).
- [x] Guías de primera vez en siete pantallas (`src/ui/guia.tsx`, `src/data/guias.ts`,
      `src/site/guias.ts`); se vuelven a ver desde el panel («Ayuda») y desde el engrane.
- [x] El día: el titular es la frase de cómo va. Inicio: tarjeta de Negocio.
- [x] Panel → «Caja y gerencia» y «Ayuda»; vitrina → «Gerencia y cuenta».
- [x] Comprobado a 1440, 1024 y 390 px, claro y oscuro, normal y calma; build, typecheck y pruebas.
      Notas en `NOTAS.md` §11.5; la auditoría quedó al día.
- [x] Para el bloque 6: los momentos `autorizado`, `cancelado`, `reserva`, `mudanza`, `agotado`,
      `descuento`, `turnoAbierto` y `movimiento` ya tienen sonido en las tres familias.
- [x] Para el bloque 8: la dueña en teléfono ve nueve íconos sin nombre en la cápsula; el paso de
      Inicio a una pantalla no convierte la tarjeta tocada en la pantalla; los 404 del logo. Los tres
      quedaron en el bloque 8.

## Bloque 6 · hecho

- [x] Bibliotecas revisadas y anotadas (cuáles, cómo miden, licencia, por qué sí o no): `NOTAS.md`
      §11.6. Usadas: SND02 «piano» (snd.dev) y los sonidos de sistema de Android (AOSP, Apache 2.0).
- [x] Archivos en `assets/sonidos/seda/` (25) y `assets/sonidos/cine/` (28): WAV mono de 16 bits a
      32 kHz. `LICENCIA-SND.md` y `LICENCIA-AOSP.md`.
- [x] `src/sonido/muestras.ts`: un archivo de biblioteca entra al motor de Sound Lab como receta de
      muestra (el motor no se editó). `biblioteca.ts` tiene 106 sonidos.
- [x] Tres familias completas, los 53 momentos cada una: `src/sonido/familias/{seda,cine,sound-lab}.ts`
      y `mapa.ts`. De fábrica, Seda (`FAMILIA_DE_FABRICA`).
- [x] Los momentos nuevos de los bloques 4 y 5 tienen sonido propio en las tres.
- [x] Panel → «Sonido» → Familia; las opciones de cada momento son de su familia y se guardan por
      familia; lo guardado de antes queda bajo Sound Lab.
- [x] Sin internet: el service worker guarda los 53 archivos (`morphiqpos-sonidos-1`).
- [x] Medido con un banco aparte (159 sonidos por el motor de verdad) y afinado con lo que salió.
- [x] Comprobado a 1440, 1024 y 390 px, claro y oscuro, normal y calma; build, typecheck y pruebas.
- [ ] **Nada se oyó**: esta máquina no tiene bocinas. Falta el oído de una persona; si gusta más otra
      familia de fábrica, es una línea en `src/sonido/mapa.ts`.
- [x] Dentro de la APK no hay service worker: el POS pide los sonidos en ratos libres y quedan en la
      memoria del WebView (el servidor los marca como inmutables). Ver `NOTAS.md` §11.7.

## Bloque 7 · hecho; falta un comando

- [x] Dominio confirmado: `https://morphiqlab.vercel.app/morphiqpos`.
- [x] `morphiq-pos-apps`: `clientes/morphiqpos.json` y sus íconos, `ruta` en la ficha (el puente sólo
      vive en `/morphiqpos`), `scripts/publicar-android.mjs` y su documentación. Rama
      `claude/cliente-morphiqpos`, unida a `main` con sus pruebas en verde y Don Poncho idéntico.
- [x] En el POS: `src/site/apk.ts` lee el canal y «Instalar app» ofrece «Descargar app (APK)» con
      versión y peso, y debajo «o instalar como web app» (Ajustes rápidos y «Este aparato»). Dentro de
      la APK sólo se ve la versión instalada.
- [x] CSP: `api.github.com` sólo desde `/morphiqpos` (`vercel.json`), con su prueba.
- [x] La regla de «cuándo hace falta una APK nueva», con su comando: `NOTAS.md` §11.7.
- [x] Comprobado a 1440, 1024 y 390 px, claro y oscuro, normal y calma; build, typecheck y pruebas.
- [ ] **Falta la firma**: en la máquina que la tiene, desde la raíz de `morphiq-pos-apps`,
      `MORPHIQ_FIRMA="<ruta>/firma.properties" node scripts/publicar-android.mjs morphiqpos`.
      Hasta entonces el POS no ofrece la descarga.
- [x] La APK firmada con la llave propia de la demo (1.0.2) se baja ya desde el POS, servida desde el Lab
      tras el candado (`NOTAS.md` §11.9); el canal de GitHub gana cuando tenga una versión más alta.
      Queda publicar release y canal desde la computadora de Miguel.
- [ ] La APK no se abrió en ningún aparato (aquí no corre el emulador). Lleva el ícono viejo:
      falta compilar otra con el de la marca (`NOTAS.md` §12.6).
- [ ] Después de publicar: proyecto de Vercel para su página de descargas (`CLIENTE=morphiqpos`).
- [ ] Otro «Morphiq POS» viene en la rama `par2/cliente-morphiq` (PR 4): decidir el nombre antes de
      publicar. Ver `NOTAS.md` §11.7.

## Bloque 8 · hecho

Las tres auditorías (diseño «slop», pautas de interfaz y accesibilidad WCAG 2.1 AA) se hicieron
sobre todo el POS; abajo van sus arreglos y el turno completo por papel.

- [x] **Mesas, Orden y Cocina**: «Deshacer» en lo que quita (separar mesas, quitar una línea, quitar
      cortesía, «Sale»), regiones vivas montadas de antemano, foco que vuelve a quien abrió, «Cancelar»
      después de las mesas destino en la mudanza, «11 min 40 s · meta 14 min». «Enviar a cocina» apagado
      dice lo que falta: con algo agotado o sin nada nuevo que mandar recibe foco y, al tocarlo, lleva
      a la línea agotada o al primer platillo que se puede agregar; no envía nada.
- [x] **Cobrar, Corte, Día y Negocio**: las cifras de cada persona cuadran con «Faltan» (con
      centavos), la leyenda de puntitos fuera, métricas bien rotuladas, tarjeta rechazada y fallo de
      impresión como alerta, la cifra tecleada se oye, el teclado físico escribe en las hojas.
- [x] **Patrón «el botón que dice lo que falta»**: `aria-disabled` en vez de `disabled` (conserva foco
      y clic; al tocarlo lleva al primer campo que falta). CSS: `:is(:disabled, [aria-disabled='true'])`
      en `.a-boton`, `.a-redondo`, `.a-contador-tecla`, `.s-pila-b`.
- [x] **Inicio sin portada de venta**: el titular es el turno («14 mesas ocupadas, 3 por cobrar y 7
      comandas en cocina»), tarjetas con jerarquía (Mesas y Cobrar grandes) y datos de la sesión. La
      tarjeta tocada «se abre» hacia la pantalla (`data-abre` → `data-se-abre`, `site/router.tsx`).
- [x] **Teléfono, dueña**: la cápsula muestra el servicio, su casa y «Más» (`site/navegacion.tsx`;
      `Menu sencillo` en `ui/menus.tsx`).
- [x] **Avisos**: el que sale queda debajo del que pasa al frente (sin isla vacía), se oyen dentro de
      una hoja abierta y F6 lleva el foco al aviso (`ui/aviso.tsx`). En el teléfono los avisos suben por encima de la píldora
      «Ver comanda» (`useSuelo`): antes uno se quedaba ~7 s encima y se llevaba el toque.
- [x] **Material y contraste**: el botón líquido apagado es un material quieto, sin lente ni aro
      (`ui/controles.tsx`, `styles/partes/piezas-controles.css`), con tinta al 78 % (mínimo 5.51:1,
      antes 3.86:1); apretado en oscuro, 7.1–9.2:1 (antes 1.8–2.0:1). `Segmentado` apagado con
      `aria-disabled`. Tinta sobre el acento de Brasa y Humo ≥ 4.5:1 (`tokens.ts`); «calma» completa y
      oyente de `prefers-reduced-motion` (`site/prefs.ts`).
- [x] **Blancos de 44 px** sin cambiar el dibujo (pseudo-elemento): `talla="chico"`, `.a-quien-boton`,
      segmentado, renglones de comanda, logo, zonas de Mesas, pestañas del panel, muestras de paleta
      y «Deshacer» del aviso en sus dos estilos.
- [x] **Guía de primera vez**: un latido; Esc coordinado (hoja → panel → guía → mudanza); «Atrás» con
      `aria-disabled`. Va en el flujo de la página (`ui/guia.tsx`, `site/marco.tsx`): la tarjeta es
      `sticky` y empuja en vez de tapar. En calma se funde en 120 ms.
- [x] **Panel y gerencia**: «Pantalla completa» como interruptor; «Deshacer» en «Pegar configuración» y
      «La caja al empezar»; `pedirAutorizacion` separa qué · cifra · motivo (`ui/autorizar.tsx`).
- [x] **Cobrar, Corte, Orden y Cocina**: «Cobrar» y «Cerrar turno» apagados dicen lo que falta
      (`routes/cobrar.tsx`, `ui/barra-accion.tsx`); tras imprimir, «Volver al mapa» sigue a la vista
      (`ui/impresion.tsx`); el platillo agotado dice «Agotado» y por qué (`routes/orden.tsx`); la
      comanda que regresa del pase vuelve de inmediato (`routes/cocina.tsx`).
- [x] **Sueltos**: logo sin 404 (`scripts/build.mjs`; sin vectores, el nombre en letra), barra lateral
      que cabe a 900 px, Vitrina con título pegado, rótulo «Barra» en su eje, la hora de la puerta
      igual que adentro, columna de importes en «Tickets del turno».
- [x] **Turno completo por papel** desde el PIN (1111 · 2222 · 3333 · 4444), con sonido y fondo
      WebGL: 27 turnos (cuatro papeles a 390, 1024 y 1440 px, claro y oscuro; 23 en normal, 4 en
      calma). Sin errores de página ni de consola, sin desborde horizontal, sin respuestas ≥ 400.
- [x] `AUDITORIA-UX.md` (§2.10 y §5) y `NOTAS.md` §11.8 al día.
- [ ] **Lo que queda**: pulido y lo que pide un aparato de verdad, en `AUDITORIA-UX.md` §5. Nada se
      oyó, la APK no se abrió en un Android y Safari/iOS no se probó.

## Decisiones que valen para toda la ronda

- **Personas de ejemplo** (`src/data/personal.ts`): Maydana Herrera, dueña, PIN `1111` → Día ·
  Miguel Solís, caja, `2222` → Cobrar · Itzel Ramírez, mesera, `3333` → Mesas · Tomás Aguilar,
  cocina, `4444` → Cocina. El PIN identifica a la persona (cuatro toques, como en un POS de piso);
  no se elige primero «quién soy».
- **El PIN es interfaz, no seguridad.** `middleware.js` no se toca. La persona activa vive en
  `sessionStorage` (una pestaña = un turno abierto; al abrir la app de nuevo se pide el PIN).
- **Permisos por rol** en `src/site/routes.ts` (`roles` de cada ruta): la navegación sólo muestra lo
  que el rol usa; entrar por URL a una pantalla ajena lleva a la pantalla de ese rol.
- **Gerencia**: lo que baja la cuenta o abre el cajón pide el PIN de gerencia con
  `pedirAutorizacion()` y lleva su motivo (`Motivos`). Nada se borra: se tacha y queda en el reporte.
- **Ayuda**: una guía por pantalla en `src/data/guias.ts`, tres pasos como máximo. Una pantalla nueva
  lleva su guía y sus vacíos que enseñan.
- **Ida y vuelta**: una sola familia de estados (`src/site/idavuelta.ts`) para todo lo que depende de
  otro lado: cocina, impresora, terminal de tarjeta, envíos y la red. Lo nuevo que dependa de otro lado
  (bloque 5: autorizaciones, reservas) usa `useIdaVuelta` y `EstadoVuelta`, no un aviso suelto.
- **La app de Android**: abre la web, así que publicar el POS en Vercel ya la actualiza. Una APK
  nueva sólo hace falta cuando cambia la app misma (puente, ícono, permisos, Capacitor): subir
  `version.json` en `morphiq-pos-apps` y correr `scripts/publicar-android.mjs morphiqpos`.
- **Sonido**: los archivos de biblioteca viven en `assets/sonidos/<familia>/` (mismo origen: los
  cubre la CSP y el service worker). El gestor decide igual que antes; sólo cambia quién suena. Un
  momento nuevo lleva sonido en las tres familias (`src/sonido/familias/`), y ningún sonido se crea
  aquí: sale de una biblioteca con su `LICENCIA-*.md`.

## Para retomar

La ronda quedó cerrada. Lo único pendiente fuera del código es el comando de la APK firmada (ver
«Bloque 7»). Los vectores del logo ya están (ver «Marca MorphiqPOS» en `NOTAS.md`).
