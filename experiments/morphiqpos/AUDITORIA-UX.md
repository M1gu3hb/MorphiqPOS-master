# MorphiqPOS · Auditoría UX (ronda 5)

Recorrido del POS entero como **mesero**, **cocina**, **caja** y **dueña/gerente**, en teléfono
(390 px), tableta (1024 px) y escritorio (1440 px), tema claro y oscuro. En cada pantalla y cada
acción, las seis preguntas del encargo:

1. ¿Se entiende sin que nadie lo explique?
2. ¿Qué hago ahora y se ve el resultado?
3. ¿Puedo deshacerlo?
4. ¿Qué pasa si está vacío, si falla o si no hay conexión?
5. ¿La animación explica el cambio o sólo adorna?
6. ¿Funciona con una mano en el teléfono y aprovecha el espacio en escritorio?

**Prioridad**: **P1** bloquea entender o usar · **P2** confunde · **P3** pulido.
**Origen**: «tuyo» venía en tu lista de partida · «mío» lo encontré en el recorrido.
**Estado**: se actualiza al cerrar cada bloque (✔ hecho, con el bloque; ○ pendiente).

Lo que funciona y no se toca: el material (cristal sobre gradiente), las cifras, el mapa de mesas
con once estados por forma, la gota que lleva el platillo a la comanda, el cobro continuo, la
impresora con ida y vuelta y el corte en tres pasos. La auditoría busca lo que le falta para ser un
POS completo, no rehacer lo que ya se siente bien.

---

## 1. Tus puntos de partida, confirmados en el código

| # | Punto | Qué hay en el código | Prioridad |
|---|-------|----------------------|-----------|
| T1 | No hay PIN ni roles; abre en Inicio | `src/pages/app.tsx` monta `Marco` y la ruta `''` es Inicio. `src/site/sesion.ts` no tiene personas: «quién atiende» se elige a mano en cada mesa (`routes/mesas.tsx`, `Detalle`) y la cajera es un texto fijo (`data/caja.ts`, `TURNO.cajera`) | **P1** |
| T2 | La navegación es sólo la cápsula de abajo | `site/barra.tsx` → `BarraFlotante`, la misma en todos los anchos. A 1440 px tapa contenido (el teclado de Corte y la segunda fila de Día quedan debajo) y deja 320 px vacíos a cada lado | **P1** |
| T3 | «Enviar a cocina» no avisa si llegó, si la vieron ni si está lista | `enviarACocina()` marca las líneas `enviada`, empuja la comanda y pone la mesa en «esperando». Un aviso («Comanda enviada») y nada más: lo que se toca en Cocina (`sacarComanda`) no vuelve al mesero | **P1** |
| T4 | No hay descuentos, edición de carta ni reportes más allá del día | Cero apariciones de descuento, cortesía o cancelación en `routes/`, `site/` y `data/`. La carta es una constante (`data/menu.ts`, `CARTA`); «Agotado» es un campo fijo. Día sólo compara hoy y ayer | **P1** (descuentos, cancelar) · **P2** (carta, reportes) |
| T5 | Casi no hay ayuda | Ninguna guía. Los estados vacíos existen (comanda vacía, cocina al corriente, mesa sin gente) y están bien escritos, pero no enseñan el siguiente paso con un control | **P2** |
| T6 | Apertura de caja y cambio de mesa apenas existen | No hay apertura: el «Fondo inicial» es una línea fija de `MOVIMIENTOS_CAJA`. «Cambiar mesa» en Orden y Cobrar cambia *cuál mesa miro*, no mueve la cuenta. No hay entradas ni salidas de efectivo durante el turno | **P1** (apertura) · **P2** (mover cuenta, movimientos) |
| T7 | El logo vectorial no estaba en el repo (ya está: «Marca MorphiqPOS» en `NOTAS.md`) | `site/brand/` sólo traía `mh-mark.png` y dos `.webp`; `ui/logo.tsx` caía a su respaldo tipográfico y dejaba cuatro 404 por pantalla en la consola | **P3** (visual) · **P2** para el ícono de la APK |
| T8 | Los sonidos de Sound Lab no gustaron | Las 63 recetas son síntesis (`sonido/sound-lab/`): ataques secos y colas cortas con ruido. El gestor y sus reglas sí funcionan; cambia la fuente | **P2** |

---

## 2. Hallazgos por pantalla

### 2.1 Entrada (hoy: Inicio)

| # | Hallazgo | Persona | Prioridad | Origen | Estado |
|---|----------|---------|-----------|--------|--------|
| E1 | Inicio es una portada de producto («La caja, hecha de luz»), no la puerta de un turno: un mesero cae en un texto de venta y siete tarjetas iguales en jerarquía | todas | P1 | mío | ✔ B2 |
| E2 | Nadie sabe quién está usando el POS: las propinas, «atiende» y la cajera no salen de quien entró | todas | P1 | tuyo (T1) | ✔ B2 |
| E3 | Cada rol ve las ocho paradas, incluida «Piezas» (una vitrina de componentes) y el corte de caja | mesero, cocina | P1 | mío | ✔ B2 (la navegación por rol) · ✔ B3 (grupos Servicio · Caja · Administración) |

### 2.2 Navegación

| # | Hallazgo | Persona | Prioridad | Origen | Estado |
|---|----------|---------|-----------|--------|--------|
| N1 | En escritorio la cápsula flota sobre el contenido y lo tapa; no hay barra lateral | caja, dueña | P1 | tuyo (T2) | ✔ B3 (barra de lado en escritorio y tableta acostada) |
| N2 | En el teléfono son ocho íconos sin nombre; **Día y Piezas usan el mismo ícono** (cuatro cuadros) | mesero | P1 | mío | ✔ B3 (íconos distintos; con hasta cinco paradas la elegida lleva nombre). ✔ B8 (la dueña en teléfono ve el servicio, su casa y «Más», con las demás por nombre: `site/navegacion.tsx`) |
| N3 | Nada avisa desde la navegación: si entra una comanda o una mesa llama mientras estoy en otra pantalla, sólo lo dice un aviso que se va | mesero, cocina | P2 | tuyo (pendientes en la barra) | ✔ B3 (cifra en la parada) · ✔ B4 (Cocina cuenta sólo las nuevas; Mesas suma lo listo para servir y lo que no llegó) |
| N4 | El nombre de la sucursal vive arriba, pero no quién está dentro ni cómo salir | todas | P1 | mío | ✔ B2 (ficha con nombre, puesto y salida) · ✔ B3 (al pie de la barra lateral) |
| N5 | Con ocho paradas, el orden no sigue el turno (Inicio · Día · Mesas · Orden · Cobrar · Cocina · Corte · Piezas): servicio, caja y administración van revueltos | todas | P2 | mío | ✔ B2·B3 (orden del turno y grupos) |

### 2.3 Mesas (mesero, gerente)

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| M1 | Abrir una mesa pide elegir «Quién atiende» entre cinco meseros: con sesión, debe venir ya puesto quien entró (y dejar cambiarlo sólo a gerencia) | P2 | mío | ✔ B2 |
| M2 | No se puede **mover la cuenta a otra mesa** ni **pasar la mesa a otro mesero**. «Unir» sólo ofrece libres de la misma zona | P2 | tuyo (T6) | ✔ B5 (mover la cuenta con banda de mudanza y destinos a la mano; pasar a otro mesero) |
| M3 | El mapa no dice nada de cocina: una mesa «esperando» no distingue si la comanda apenas salió, si ya la vieron o si su comida está lista para llevar | P1 | tuyo (T3) | ✔ B4 (cuenta de vidrio en la mesa y «En cocina» en su detalle) |
| M4 | «Llamar al mesero» es una acción del propio mesero dentro de «más acciones»: en el POS real llega de fuera. Queda como simulación, pero debe leerse así | P3 | mío | ✔ B5 (queda bajo el rótulo «Simulación») |
| M5 | Las reservas se ven (lista y mesa punteada) pero no se pueden crear, mover ni cancelar | P2 | mío | ✔ B5 (crear, cambiar de mesa, cancelar y sentar) |
| M6 | En el teléfono el plano se parte en zonas apiladas y el detalle sube en hoja: bien. En escritorio el detalle vive en la columna derecha, pero al no haber mesa elegida esa columna repite datos de Día | P3 | mío | ✔ B5 (sin mesa elegida, la columna es la cola «Qué sigue») |
| M7 | Deshacer: «Abrir mesa» no ofrece deshacer aunque sí existe `liberarMesa`; el aviso «Mesa 4 abierta» debería traerlo | P2 | mío | ✔ B5 (el aviso trae «Deshacer») |

### 2.4 Tomar orden (mesero)

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| O1 | Tras «Enviar a cocina» las líneas pasan a «En cocina o servido» y ahí se quedan: no hay estado de la ronda (enviando, llegó, la vieron, lista) ni manera de saber si el envío falló | P1 | tuyo (T3) | ✔ B4 (la comanda va por rondas, cada una con su recorrido) |
| O2 | No se puede **cancelar** una línea ya enviada (con motivo y autorización); tampoco marcar una **cortesía** | P1 | tuyo (T4) | ✔ B5 (la línea enviada se cancela o se vuelve cortesía, con motivo y PIN de gerencia) |
| O3 | La nota para cocina y los modificadores sí existen (Personalizar), pero sólo antes de agregar: una línea por enviar no se puede editar, hay que quitarla y volver a ponerla | P2 | mío | ✔ B5 (la línea por enviar se abre y se edita) |
| O4 | «Agotado» es fijo en la carta; cocina no puede agotar un platillo a media noche ni el mesero se entera | P2 | tuyo (comparación) | ✔ B5 (cocina agota y repone; la carta lo apaga al instante) |
| O5 | No hay tiempos (entrada, fuerte, postre): todo sale junto. Un «va después» por línea es lo mínimo que un mesero pide | P2 | mío | ✔ B5 («va después» por línea) |
| O6 | No hay búsqueda en la carta: 27 platillos caben en pestañas, pero con carta real no | P3 | mío | ✔ B5 (búsqueda en la carta) |
| O7 | En tableta vertical y teléfono la comanda vive en la píldora «Comanda · $»: se entiende. En 1024 px apaisado la comanda fija deja la carta en dos columnas apretadas | P3 | mío | ✔ B3 (riel de íconos a 1024 px: dos columnas cómodas y la comanda entera) |
| O8 | «Pedir la cuenta» no tiene deshacer (la mesa pasa a «cuenta»); el aviso debe ofrecerlo | P2 | mío | ✔ B5 (el aviso trae «Deshacer») |

### 2.5 Cocina

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| K1 | Cocina no «acusa recibo»: no hay diferencia entre una comanda que entró y una que alguien ya vio o empezó | P1 | tuyo (T3) | ✔ B4 («Nueva · sin empezar» y «Empezar») |
| K2 | «Sale» saca la ficha, pero el mesero no se entera: no hay «lista para servir» del otro lado | P1 | tuyo (T3) | ✔ B4 (pase, aviso, sonido y «Servida») |
| K3 | El interruptor «Entran comandas de ejemplo» es un control de demo en medio de la herramienta de trabajo | P3 | mío | ✔ B4 (panel → «Cocina, terminal y red») |
| K4 | No se puede **agotar un platillo** desde cocina (ver O4) | P2 | tuyo | ✔ B5 (hoja «Lo que se agotó») |
| K5 | Alergias: se marcan en rojo dentro de la pieza. Bien; falta que la ficha entera lo diga arriba (se lee a dos metros) | P2 | mío | ✔ B5 (la alergia va arriba de la ficha) |
| K6 | En el teléfono la cabecera (cifra, estados, filtros, orden, interruptor) ocupa media pantalla antes de la primera comanda | P2 | mío | ✔ B5 (cabecera compacta: filtros y orden en un menú) |
| K7 | Deshacer sí existe («Salieron hace poco» → regresar). Bien | — | — | ✔ |

### 2.6 Cobrar (caja, mesero)

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| C1 | No hay **descuentos** (porcentaje, monto, promoción) ni **cortesías**, y por lo tanto tampoco quién los autoriza | P1 | tuyo (T4) | ✔ B5 (descuento por porcentaje o monto con motivo; tope en el panel; cortesía por línea) |
| C2 | El pago con tarjeta espera 1.5 s fijos y siempre sale bien: no dice «esperando la terminal», «aprobado» ni permite reintentar si se rechaza | P1 | mío (patrón de T3) | ✔ B4 (terminal con ida y vuelta: rechazo, sin respuesta, reintento sin cobrar doble) |
| C3 | Dividir la cuenta existe, en partes iguales. Falta dividir **por persona o por platillo** (lo que más se pide en mesa) | P2 | mío | ✔ B5 («Cada quien lo suyo»: por platillo y por persona) |
| C4 | En el teléfono el total y la propina van arriba y el teclado y «Cobrar» quedan dos pantallas abajo: no se cobra con una mano sin desplazarse | P2 | mío | ✔ B5 («Cobrar exacto» flota sobre la barra) |
| C5 | No hay **cliente** (nombre, teléfono para el ticket, visitas): el ticket por WhatsApp va «al número que dejó el cliente», que nunca se pide | P2 | tuyo (clientes frecuentes) | ✔ B5 (cliente frecuente: buscar o dar de alta al cobrar) |
| C6 | Factura: no se pide. Fuera de alcance del diseño de piso; se anota y no se construye | P3 | mío | — |
| C7 | Deshacer un cobro (cancelar un ticket con motivo) no existe | P2 | tuyo (cancelaciones) | ✔ B5 (tickets del turno: cancelar con motivo y PIN de gerencia) |

### 2.7 Corte de caja (caja, dueña)

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| X1 | El turno ya está abierto cuando llego: no hay **apertura de caja** (contar el fondo, quién abre, a qué hora) | P1 | tuyo (T6) | ✔ B5 (abrir turno: fondo contado, quién y a qué hora) |
| X2 | No se pueden registrar **entradas y salidas** de efectivo durante el turno (pago a proveedor, retiro): hoy son tres líneas fijas | P2 | tuyo | ✔ B5 (entradas y salidas con concepto) |
| X3 | Quien lleva la caja salía con un nombre fijo: debe ser quien entró | P2 | mío | ✔ B2 |
| X4 | El cajón: la apertura sí tiene ida y vuelta (ronda 4). Bien | — | — | ✔ |
| X5 | En escritorio la cápsula tapa el teclado del conteo (ver N1) | P1 | mío | ✔ B3 |

### 2.8 Día (dueña, gerente)

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| D1 | Sólo hay hoy y ayer. Faltan **reportes**: semana y mes, por mesero, por platillo, por método, cancelaciones y descuentos | P2 | tuyo (T4) | ✔ B5 (Negocio → Reportes) |
| D2 | La dueña no puede **editar la carta** (precio, agotar, alta y baja) | P2 | tuyo (T4) | ✔ B5 (Negocio → Carta) |
| D3 | No hay **equipo**: quién está en turno, su rol, su PIN | P2 | tuyo (turnos y usuarios) | ✔ B5 (Negocio → Equipo) |
| D4 | Las ocho tarjetas de la retícula pesan parecido debajo de la venta; la venta sí manda. Aceptable; la frase del día («vas 12.4 % arriba de ayer») podría ser el titular | P3 | mío | ✔ B5 (la frase es el titular) |

### 2.9 Transversales

| # | Hallazgo | Prioridad | Origen | Estado |
|---|----------|-----------|--------|--------|
| G1 | **Ida y vuelta**: sólo la impresora la tiene. Cocina, terminal de tarjeta y el envío del resumen del corte dicen «hecho» sin haber preguntado | P1 | tuyo (patrón) | ✔ B4 (cocina, terminal, recibo, ticket, resumen del corte; la impresora usa la misma línea) |
| G2 | **Sin conexión**: el service worker sirve la app, pero ninguna pantalla dice «sin conexión» ni qué se queda en cola | P2 | mío | ✔ B4 (aviso fijo «Sin conexión» y cola de comandas) |
| G3 | **Deshacer** es desigual: Cocina y la comanda lo tienen; abrir mesa, pedir la cuenta, unir y poner fuera de servicio no lo ofrecen en su aviso | P2 | mío | ✔ B5 (abrir, pedir la cuenta, unir, fuera de servicio, mudar, pasar y reservar) |
| G4 | **Ayuda**: ninguna guía de primera vez; los vacíos no traen la acción que los llena | P2 | tuyo (T5) | ✔ B5 (guías de primera vez en siete pantallas; vacíos con su acción) |
| G5 | **Cortes secos** encontrados: el paso Inicio → cualquier pantalla (la portada no se convierte en nada); las cifras grandes ruedan desde cero cada vez que se entra a Orden, Cobrar y Cocina (en un equipo lento se lee una cifra a medias uno o dos segundos junto a un subtotal ya lleno); la cabecera de Cocina en teléfono | P2 | mío | ✔ B5 (las cifras de Orden, Cobrar y Cocina ya no cuentan desde cero; cabecera de Cocina). ✔ B8 (la tarjeta tocada «se abre» hacia la pantalla: `data-se-abre`, `site/router.tsx`) |
| G6 | Logo: cuatro 404 por pantalla buscando `/brand/logo/*.svg` (ver T7). No rompe nada, ensucia la consola y el caché | P3 | tuyo | ✔ B8 (cero 404: `scripts/build.mjs` y `ui/logo.tsx`). Los vectores ya están |
| G7 | Palabras: «Dashboard del día» en Inicio (anglicismo; la barra dice «Día»); «Piezas» como parada del POS confunde con «18 piezas» de la comanda | P3 | mío | ✔ B3 («El día», «Vitrina») |

---

## 3. Lo que le falta para ser el POS completo de un restaurante

Comparado con lo que trae un POS de restaurante completo. **Lo de todos los días primero.**

| Área | Hoy | Qué se construye | Prioridad | Bloque |
|------|-----|------------------|-----------|--------|
| Turnos, usuarios y permisos | nada | PIN, cuatro roles, navegación por rol, salir y cambiar de persona | P1 | 2 · 3 |
| Apertura de caja | nada | abrir turno: fondo contado, quién y cuándo; sin apertura, Cobrar lo pide | P1 | 5 |
| Ida y vuelta con cocina | nada | enviando → llegó → la vieron → lista; fallo y reintento sin duplicar | P1 | 4 |
| Terminal de tarjeta | espera fija | esperando terminal → aprobado · rechazado → reintentar u otro método | P1 | 4 |
| Descuentos y cortesías | nada | por cuenta y por línea, con motivo; arriba de un tope pide PIN de gerencia | P1 | 5 |
| Cancelaciones | nada | línea enviada o ticket cobrado, con motivo y PIN de gerencia; queda en el reporte | P1 | 5 |
| Notas y modificadores | al agregar | editar una línea por enviar; «va después» | P2 | 5 |
| Platillos agotados | fijo | agotar y reponer desde Cocina y desde Carta; el mesero lo ve al instante | P2 | 5 |
| Transferir y unir mesas | unir | mover la cuenta a otra mesa y pasar la mesa a otro mesero | P2 | 5 |
| Dividir la cuenta | partes iguales | por persona y por platillo | P2 | 5 |
| Movimientos de caja | fijos | entrada y salida de efectivo con concepto | P2 | 5 |
| Reservas | se ven | crear, sentar, cancelar (flujo principal) | P2 | 5 |
| Clientes frecuentes | nada | buscar o dar de alta al cobrar; visitas y su último pedido (flujo principal) | P2 | 5 |
| Reportes | hoy y ayer | semana y mes; por mesero, platillo y método; descuentos y cancelaciones | P2 | 5 |
| Carta y productos | constante | precio, agotar, alta y baja, categoría | P2 | 5 |
| Ayuda dentro del producto | nada | guía breve de primera vez por pantalla, vacíos que enseñan, volver a verla desde Ajustes | P2 | 5 |
| Sin conexión | invisible | estado de conexión en la navegación y cola de envíos | P2 | 4 |
| Facturación, inventario, recetas, nómina, varias sucursales | nada | **no se construye**: es trabajo de servidor, no de diseño de piso | — | — |

---

## 4. Orden de trabajo

1. **P1** — PIN y roles (B2) · barra lateral y navegación por rol (B3) · ida y vuelta de cocina y
   terminal (B4) · apertura de caja, descuentos, cortesías y cancelaciones (B5).
2. **P2** — agotados, editar línea y «va después», mover cuenta y mesero, dividir por persona,
   movimientos de caja, deshacer en los avisos, ayuda, reportes, carta, equipo, reservas, clientes,
   sin conexión, cobro a una mano.
3. **P3** — textos, la frase del día, el interruptor de demo al panel, los 404 del logo, búsqueda en
   la carta.

Lo que quedó de pulido al cierre de la ronda se lista en la sección 5.

### 2.10 Pasada final (bloque 8)

Tres auditorías sobre todo el POS (diseño «slop», pautas de interfaz y accesibilidad WCAG 2.1 AA) y el
turno completo por papel desde el PIN: 27 turnos (cuatro papeles a 390, 1024 y 1440 px, claro y
oscuro; 23 en normal y 4 en calma). Sin errores de página ni de consola, sin desborde horizontal, sin
respuestas ≥ 400. Todo lo que salió se arregló, salvo lo de §5.

**Material y contraste**
- ✔ B8 · Botón líquido apagado quieto, sin lente congelada ni aro; tinta al 78 % (mínimo 5.51:1, antes 3.86:1) · `ui/controles.tsx`, `styles/partes/piezas-controles.css`
- ✔ B8 · Botón líquido apretado en oscuro: la letra pasa a la tinta del acento (7.1–9.2:1, antes 1.8–2.0:1) · `styles/partes/piezas-controles.css`
- ✔ B8 · `Segmentado` apagado con `aria-disabled` · `ui/controles.tsx`; tinta sobre el acento de Brasa y Humo ≥ 4.5:1 · `tokens.ts` (`acentoTinta`)
- ✔ B8 · Ficha sólida, aro vacío del PIN, pieza tachada y mesa apagada con contraste · `styles/partes/entrada.css`, `mesas.css`, `fichas.css`
- ✔ B8 · «Agotado» a plena tinta (8.4:1 en oscuro, 13.4:1 en claro) · `styles/partes/fichas.css`
**Blancos de 44 px** (la pieza no cambia; el blanco crece con un pseudo-elemento)
- ✔ B8 · Botones `talla="chico"`, `.a-quien-boton`, pestaña chica y botones de menú · `ui/controles.tsx`, `styles/partes/menus.css`
- ✔ B8 · Pestañas del segmentado, renglones de comanda, logo, pestañas de zona de Mesas · `.a-segmentado button::before`, `.a-linea-abre::after`, `.a-nav-logo::after`
- ✔ B8 · Pestañas del panel y muestras de paleta · `.a-panel-nav button::before`, `.a-muestra-paleta::after`
- ✔ B8 · Motivos en talla chica: dos por renglón en el teléfono · `ui/motivos.tsx`
- ✔ B8 · «Deshacer» del aviso en el estilo «Llegar» · `ui/aviso.tsx`, `styles/app.css`
**Calma**
- ✔ B8 · «Calma» completa y oyente de `prefers-reduced-motion` · `site/prefs.ts`, `styles/app.css`
- ✔ B8 · La guía y el aviso del kit se funden (120 y 150 ms) en vez de crecer · `styles/partes/guia.css`, `styles/app.css`
- ✔ B8 · El cierre del turno se funde en vez de cortar · `routes/corte.tsx`, `styles/partes/cobro.css`
**Guía**
- ✔ B8 · Un solo latido del halo; Esc coordinado (hoja → panel → guía → mudanza); «Atrás» con `aria-disabled` · `ui/guia.tsx`
- ✔ B8 · La guía va en la página: la tarjeta empuja en vez de tapar y se pliega o se oculta según la fase · `ui/guia.tsx`, `styles/partes/guia.css`, `site/marco.tsx`
**Panel y gerencia**
- ✔ B8 · «Pantalla completa» como interruptor en «Este aparato»; tira de secciones con desvanecido · `site/panel/panel.tsx`
- ✔ B8 · «Deshacer» en «Pegar configuración» y «La caja al empezar»; el error al pegar dice qué hacer · `site/panel/secciones.tsx`, `site/sesion.ts`, `site/prefs.ts`
- ✔ B8 · `pedirAutorizacion` separa qué se autoriza, la cifra y el motivo · `ui/autorizar.tsx`
**Navegación**
- ✔ B8 · La barra lateral desplaza dentro de sí, cabe a 900 px y mantiene la parada elegida a la vista · `site/navegacion.tsx`, `styles/partes/nav.css`
- ✔ B8 · Con lente, la pista ya no deja un tramo vacío ni recorta el anillo de foco · `styles/partes/nav.css`
**Mesas y Vitrina**
- ✔ B8 · La mesa no repite su estado; el rótulo «Barra» va en el eje de la barra · `routes/mesas.tsx`
- ✔ B8 · En el selector de mesa, lo que no se puede elegir muestra sólo su número, apagado · `ui/mesa.tsx`
- ✔ B8 · En la Vitrina, desde 1024 px el título acompaña a su muestra · `routes/piezas/marco.tsx`
**Avisos y lector de pantalla**
- ✔ B8 · «Cobrar» apagado dice «Faltan $X» y lleva al monto recibido · `routes/cobrar.tsx`
- ✔ B8 · «Cerrar turno» apagado dice lo que falta y se alcanza con Tab · `ui/barra-accion.tsx`, `routes/corte.tsx`
- ✔ B8 · El platillo agotado explica por qué no se puede pedir · `routes/orden.tsx`
- ✔ B8 · «Enviar a cocina» apagado dice lo que falta (`aria-disabled`): lleva a la línea agotada o al primer platillo que se puede agregar · `routes/orden.tsx`
- ✔ B8 · «Volver al mapa» sigue a la vista tras imprimir · `ui/impresion.tsx`; la comanda que regresa del pase vuelve de inmediato · `routes/cocina.tsx`
- ✔ B8 · Avisos con «Deshacer», regiones vivas montadas de antemano y F6 al aviso · `ui/aviso.tsx`, `routes/mesas.tsx`
- ✔ B8 · En el teléfono los avisos suben por encima de la píldora de la comanda (antes uno quedaba ~7 s encima de «Ver comanda» y se llevaba el toque) · `ui/aviso.tsx` (`useSuelo`)
**Red (cero 404)**
- ✔ B8 · El logo que falta no se pide: la lista de vectores se arma al construir · `scripts/build.mjs`, `ui/logo.tsx`. La hora de la puerta es la del turno · `site/entrada.tsx`

## 5. Pulido que queda

Severidad: **confunde** (la persona duda o se equivoca) · **pulido** (se nota, no estorba).

**En el código**
- pulido · Teclas del teclado numérico dentro de una hoja a 1024 px: 40 px de alto; «Restablecer» del panel: 36 px · `.a-tecla`
- pulido · El blanco de las pestañas del panel mide 44 px pero asimétrico (18 arriba, 26 abajo); simetrizarlo pide 4 px más de aire arriba · `.a-panel-nav`
- pulido · La pastilla de la barra queda a 3.4 px del marco del plano a 1440 px, y a 1280 px el rótulo «Barra» a 4.5 px · `routes/mesas.tsx`
- pulido · Cuando una mesa pasa su meta de espera se pone ámbar pero no se anuncia al lector de pantalla · `ui/mesa.tsx`
- confunde · En el teléfono el panel de personalización no vuelve inerte lo de atrás: el foco puede salirse · `site/panel/panel.tsx`
- pulido · La hoja de cancelar un platillo ya enviado no se midió a 390 px · `ui/comanda/hoja-linea.tsx`
- pulido · El aviso a la vista cambia de sitio de golpe cuando la píldora de la comanda aparece o se va (la pila no anima su posición) · `ui/aviso.tsx`
- pulido · Con la comanda del teléfono abierta, el aviso queda debajo de ella y su «Deshacer» no se alcanza hasta cerrarla · `ui/aviso.tsx`
- pulido · Al tocar «Enviar a cocina» sin nada que enviar, el foco va a la primera ficha visible de la carta aunque haya un filtro o una búsqueda puesta · `routes/orden.tsx`
- pulido · En el teléfono no se comprobó adónde vuelve el foco cuando la comanda se cierra desde «Enviar a cocina» · `routes/orden.tsx`
- pulido · En calma, al plegarse la guía la página de abajo sube de golpe (calma no permite desplazar) · `styles/partes/guia.css`
- pulido · La entrada de `Tarjeta` enseña el contorno ~250 ms antes que el contenido · `ui/tarjeta.tsx`
- pulido · En calma, el aviso con «Deshacer» del estilo «Llegar» se va a los ~4 s en vez de 7 s; la duración que se le pasa es la misma, la causa parece estar en el kit · `ui/aviso.tsx`
- pulido · «Cerrar turno» apagado lleva su anillo de foco también al 50 % de opacidad · `styles/partes/morph.css`
- pulido · Al apretar el botón líquido en oscuro, la letra se oscurece ~100 ms antes de que la luz de la lente termine de subir · `styles/partes/piezas-controles.css`
- pulido · A 390 y 1024 px el ticket impreso (703 px) no cabe junto a «Volver al mapa»: el final pide desplazar · `ui/impresion.tsx`

**Por comprobar en un aparato de verdad**
- pulido · Sonido de oído: nada se oyó, los sonidos se nivelaron midiendo los archivos · `src/sonido/mapa.ts`
- confunde · La APK instalada: ícono, pantalla completa y actualización por su canal; no se abrió en ningún Android
- confunde · Safari de iPhone: todo se midió en Chromium
- pulido · Con el lente, el texto de la parada elegida usa la tinta clara mientras viaja; sin GPU el viaje dura ~2 s · `site/navegacion.tsx`
- pulido · El panel de personalización tarda en abrir con el fondo WebGL en el entorno de prueba (sin GPU) · `site/panel/panel.tsx`

**Fuera del código**
- confunde · La APK firmada (`NOTAS.md` §11.9) ya se baja desde el POS, servida desde el Lab; queda publicar el release y el canal desde la computadora de Miguel (comando de §11.7)
- confunde · Decidir el nombre de la app antes de publicar: hay un PR abierto en `morphiq-pos-apps` con otro nombre
