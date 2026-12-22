# Bitácora

Qué se hizo y qué sigue. Lo más nuevo arriba.

## 22 de diciembre de 2026 · Motor, el servidor: entrar con PIN y ver las mesas

- **Ya funciona, sólo en local:** se entra con el PIN, las mesas salen de la base y un PIN malo repetido termina en espera. Ninguna pantalla lo usa todavía y **en la base de Supabase no se ha aplicado nada**.
- **Cada acción pasa por el mismo envoltorio:** puesto, módulo, datos, clave de no repetir, una sola transacción y su auditoría.
- **El motor no contesta sin el código de acceso del sitio.** Tampoco si faltara la llave que lo firma.
- **Migraciones:** 129 del viejo y una nueva, la 500, que sólo agrega. La 042 y la 043 traían datos de negocios: se quedaron fuera y se anotan como «conocida, no aplicada». Otras nueve entraron con un comentario limpio; el SQL es el mismo.
- **Pruebas:** `npm test` y, contra un Postgres de esta computadora, `npm run test:base`: crea una base, la migra desde cero, prueba y la borra.
- **Para verlo:** `node scripts/motor-demo.mjs -- node scripts/dev.mjs` crea un restaurante inventado y enseña sus PIN una sola vez.
- **Falta:** conectar la pantalla, elegir sucursal cuando el dueño tiene varias y comprobar Argon2id en Vercel.
- La revisión pieza por pieza está en `docs/MOTOR-SERVIDOR.md`. La guía para aplicarlo en la base se guarda fuera del repo.

## 22 de diciembre de 2026 · Motor, pieza 2: la sala

Fuente: el maestro, `edce1cd4`. Va en `packages/domain/src/sala`. Ninguna pantalla la usa todavía.

| Parte | Decisión | Por qué |
|---|---|---|
| Unir mesas (`union.ts`) | **Entra corregida** | El imán fallaba de tres formas: soltada en diagonal, pegaba la mesa por la pura esquina y luego la regla decía «no están pegadas»; podía dejarla encima de una tercera; y la sacaba del plano (posición negativa, que el servidor rechaza). Además, una forma llamada `constructor` devolvía basura |
| Forma de la unión | Entra igual | Cápsula, rectángulo o cuadrado según cómo quedaron. Sólo se quitó una cuenta repetida |
| Propina repartida | **Entra corregida** | Con cambio de mesero se redondeaba antes de repartir: un séptimo de $700 daba $99.50 en vez de $100, y quien vendió poco se quedaba en cero. En el reparto por puntos, los centavos sueltos dependían del idioma del aparato |
| Lista de espera | **Entra corregida** | En un negocio que apenas abre decía «no se sabe» aunque hubiera mesa libre. Ahora dice que pase ya. En todo lo demás contesta igual que la vieja (1,440 casos comparados) |

- **Quién puede:** no lo deciden estas cuentas; va en los comandos.
- **Doble toque y dos aparatos:** la misma entrada da siempre lo mismo. Que dos meseros no unan la misma mesa a la vez lo tiene que cuidar el comando, con el candado de la orden (H-027 del viejo).
- **Sin red:** el imán y la forma funcionan. La unión sólo vale cuando el servidor la acepta.
- **Corte:** la propina repartida suma siempre lo que había, al centavo.
- **Qué arrastra:** nada fuera de `dinero` y los errores.

**Lo que la pantalla hace distinto**

- Une sólo dos mesas y una tiene que estar libre. La regla es por grupos y se puede ir sumando.
- Su botón une mesas de la misma zona sin moverlas. La regla pide que estén pegadas: conviene exigirlo sólo al arrastrar.
- Su plano mide 100 × 62 y guarda el centro de cada mesa; la base guarda puntos enteros y la esquina. «Larga» es `rectangular`, y «banco» no existe en la base.

## 22 de diciembre de 2026 · Motor, pieza 3: la venta

Fuente: el maestro, `edce1cd4`. Va en `packages/domain/src/venta`. Ninguna pantalla la usa todavía.

| Parte | Decisión | Por qué |
|---|---|---|
| Totales e IVA | **Entra corregida** | Un descuento mayor que su platillo se comía el de al lado; uno negativo subía la cuenta; y el IVA de una devolución podía no ser el de su venta. Con datos buenos da lo mismo que la vieja (20,000 cuentas comparadas) |
| IVA con varias tasas | **Se rehace** | Cortaba en vez de redondear: en $10.00 decía $1.37 y los totales $1.38. Se queda en 16, 8 y 0 %, sin el impuesto de bebidas |
| Descuento | **Entra corregida** | El 10 % de $33.35 pedía PIN aunque el tope fuera 10 %. Cualquiera podía «autorizar» uno negativo. El error decía otra cosa |
| Descuento cuando cambia la cuenta | Entra igual; estaba dentro de un comando | Se conserva entero o se quita; nunca se ajusta solo. Sin saber quién lo autorizó, se quita (H-018 y H-028) |
| Dividir | **Entra corregida** | Una cantidad vacía valía cero piezas, y al repartir de más decía «quedaron -1». Se añade «cada quien lo suyo», con consumo y propina exactos por separado |
| Pagos y cambio | **Entra corregida, sin crédito** | Si el billete no alcanzaba ni para la cuenta, decía que faltaba menos de lo real (olvidaba la propina). Y una cuenta toda de cortesía no se podía cerrar |
| Total que se enseñó | **Entra corregida** | Si la pantalla no mandaba el total, no se revisaba. Ahora es obligatorio |
| Cancelar un platillo | **Entra corregida** | Con descuento, la parte cancelada podía no cuadrar por un centavo, y `1.99999` de 2 dejaba un platillo fantasma. Se añade el motivo «Tardó demasiado», que la pantalla ya ofrece |
| Costo de la venta | Entra igual | Sin receta se dice «no se sabe», no «100 % de margen» |
| Folio visible | **Se rehace** | Ahora sale como en la pantalla: `MP-4177` y `MP-C-0214`. Lo que se teclea para buscar se entiende con o sin letras |
| Lo que lleva cada papel | **Se rehace** | Con los renglones de «Ticket y folios». Folio, fecha, mesa, platillos y total no se pueden quitar |
| Para llevar y teléfono del pedido | Entra igual | La marca va en la nota, que ya leen todos los papeles |
| Cotización | **No entra** | Es de ferretería. Tiene un error: calcula si sigue vigente con el día de Londres |

- **Juntas también cuadran:** una prueba arma cuentas con descuento, propina, pago mixto y división, con IVA incluido y aparte. Es donde el papel del viejo dejaba de sumar (H-045 y H-051).
- **El centavo suelto** va a las primeras partes y se ve. Con más personas que centavos, a algunas les toca cero.
- **Quién puede:** aquí sólo se dice si un descuento cabe en un tope. Quién es y su PIN los revisa el comando.
- **Doble toque, dos aparatos y red:** nada se guarda aquí. El comando debe tomar el candado de la orden, no repetir un cobro ya hecho y comparar el total que se enseñó.
- **Corte:** la propina va aparte de la venta y cada forma de pago en su renglón: el corte sólo pide billetes por lo que entró en efectivo.
- **Qué arrastra:** nada fuera de `dinero` y los errores. Códigos nuevos: `DESCUENTO_INVALIDO` e `IMPORTE_INVALIDO`.

**Lo que la pantalla hace distinto**

- Usa pesos con decimales; el motor, centavos enteros.
- Un descuento en % lo recalcula sola y el de monto lo recorta a la cuenta. El motor lo conserva entero o lo quita.
- Al dividir, los centavos van a la última persona. En el motor, a las primeras.
- Al cobrar por partes redondea el consumo de cada una: las partes pueden no sumar el consumo.
- Lee como válidos renglones que ese papel no lleva, y un mensaje largo puede partir un emoji a la mitad.
- El IVA lo tiene fijo en 16 %.

**Se queda fuera:** crédito, cartera, lealtad, listas de precio, combos y RFC para facturar.

## 22 de diciembre de 2026 · Motor, pieza 4: la caja que se quedó abierta (DP-26)

Fuente: la rama del lote 11 del maestro, que no se ha publicado. Va en `packages/domain/src/tiempo`. Es sólo la regla: todavía no bloquea nada.

| Parte | Decisión | Por qué |
|---|---|---|
| Día de trabajo | Entra igual | Empieza a las 05:00 y se puede cambiar: cerrar a la 01:30 sigue siendo «hoy». Comparada con la vieja en 2,500 horas al azar y varias zonas |
| Caja pendiente de corte | **Entra corregida** | Una hora de apertura ilegible tumbaba el cobro. Ahora, ante la duda, no bloquea |
| El aviso | **Entra corregida** | Decía «La Mostrador sigue abierta». Ahora: «“Mostrador” sigue abierta desde el domingo 22-11…» |

- **Quién puede y qué queda en el corte:** falta en los comandos. Cobrar debe detenerse con `CAJA_PENDIENTE_DE_CORTE`, y hacer el corte tiene que seguir permitido: es la salida.
- La hora del negocio, que no traía prueba, ya tiene la suya.

**Cómo se comprobó, en las tres piezas**

- Cada corrección tiene su prueba. Antes de corregir se corrieron 24 dudas contra las piezas viejas y fallaron las 24; otras 2 fallaron contra la pantalla.
- Se rompieron a propósito 46 líneas en una copia. Tres pasaban sin que nadie lo notara y ya tienen su prueba; otras dos no cambian ningún resultado.
- `npx vitest run packages/domain`: 358 pruebas en 21 archivos, todas pasan. Los tipos de `domain` y `contracts`, sin errores.

**Sigue:** conectarlas a los comandos. Faltan por hacer las tres reglas que sólo existen en la pantalla nueva: reservas, mesa fuera de servicio y cortesía por platillo.

## 22 de diciembre de 2026 · P01, la portada construida, y la versión ligera

- **La portada:** el engrane de Configuración abre «Toda la configuración». Cada objeto se levanta al señalarlo; al tocarlo se acerca y se entra. La lista y el buscador hacen lo mismo sin tocar la maqueta.
- **Primero la imagen, luego el 3D.** Se ve al instante una de catorce imágenes (siete colores, de día y de noche). La maqueta viva se carga aparte y la releva: salen del mismo código (`src/maqueta/`), así que no se nota. Si cambia la maqueta, se corre `scripts/imagenes-maqueta.mjs`.
- **Versión ligera:** en el panel de la demostración, junto a la paleta. Vale para toda la app y se recuerda en ese aparato. Medido aquí, con Mesas abierta y quieta: 12 % de un núcleo contra 48 %; 1.4 MB de código contra 2 MB; 9 MB de memoria contra 22.
- Sin tarjeta de video se queda la imagen, que también se toca. Se le pregunta una vez al aparato, antes de bajar el 3D: si no tiene, ni lo descarga.
- **Distinto de la imagen aprobada:** sólo salen las tres secciones que ya abren algo (Ticket y folios, Apariencia, Avisos y sonido). «Falta» y «Seguir con…» llegan cuando haya algo pendiente que se pueda abrir. Los demás objetos están a la vista y no responden.
- **Corregido al probar:** volver de ligera a completa dejaba la maqueta sin 3D; el Enter que lleva a un resultado también lo cambiaba; la primera carga detenía la pantalla 0.8 s y ahora 0.5, cuando ya se ve la imagen (de la segunda en adelante, 0.2).
- **Otra persona del equipo la revisó y encontró nueve fallas, ya corregidas.** Las que más se notaban: el objeto levantado se le escapaba al cursor; sin tarjeta de video, al regresar quedaba un hueco; «atrás» a media entrada llevaba a otra sección; y sin internet no aparecía la imagen.
- **Queda vigilado:** en un navegador sin tarjeta de video, la pestaña se cerró sola cuatro veces en las pruebas (dos, seguro, al volver a la portada), por un error de memoria del navegador (`c0000005`). En unas cien visitas repetidas no se logró provocar a voluntad, así que no se sabe la causa. Lo que sí se quitó es lo único que la portada le pedía de más en ese caso: la tarjeta en cada visita.
- **Sin comprobar:** un teléfono o una tablet de verdad, y un lector de pantalla de verdad.

## 22 de diciembre de 2026 · P01, la imagen de la portada

- Maqueta del restaurante hecha con código: trece objetos, uno por sección. Nada construido todavía en la app.
- Miguel pidió que el logo, el nombre, la dirección y la apariencia del negocio cambien la maqueta. Ya va en las imágenes, con dos negocios inventados.
- Imágenes, código y lo que falta: `docs/pantallas/P01-portada/`.

## 22 de diciembre de 2026 · Motor, pieza 1: el dinero y la hora

Fuente: el maestro, `edce1cd4`. Va en `packages/contracts` y `packages/domain`. Ninguna pantalla la usa todavía: la construcción sale igual, salvo el sello de versión.

| Parte | Decisión | Por qué |
|---|---|---|
| Errores con código | Entra recortada | Fuera los del puente viejo, que aquí no existe |
| Centavos, sumas, redondeo, reparto, formato, cambio | Entra igual | Enteros exactos, un solo redondeo, y repartir nunca pierde ni inventa un centavo |
| Cantidades con decimales (`escala.ts`) | **Entra corregida** | Un texto vacío valía cero (un platillo gratis), `1.2.3` valía 1.2 y `0x10` valía 16. Ahora se rechaza. No traía prueba propia; ya la tiene, y falló antes de corregir |
| Hora del negocio | Entra igual | Sin el nombre del cliente que traía en un comentario. No trae prueba propia: se le escribe cuando la use una pantalla |
| Lista de negocios y equipo de muestra | **No entra** | Trae identificadores y PIN fijos, y el repo es público |

- **Quién puede, doble toque, dos aparatos, red, corte:** no aplica todavía. Son cuentas puras: no guardan nada ni saben quién pregunta. Eso se revisa con los comandos.
- **Qué arrastra:** nada en la app. Para probar, vitest 5.0.0.
- Los negocios y el entorno del maestro, los permisos y `zod` llegan con la pieza que los use.
- La puerta (`api/_lib/lab.js`) quedó sólo con lo que usa. La cookie es la misma letra por letra: nadie tiene que volver a escribir el código. Ya tiene pruebas.
- Node fijado en la 24 y funciones en `cle1` (decisiones 7 y 8).

**Sigue:** en `domain`, la venta y la sala; luego permisos y datos.

## 22 de diciembre de 2026 · P04, Ticket y folios

Aprobada por Miguel el 22-12-2026 y construida. Se abre desde el engrane de Configuración, que sale sólo a la dueña.

- Todo sale de una sola lista (`src/ui/papeles.ts`): lo que se quita deja de salir en la pantalla, la térmica, el HTML de Windows, lo que se comparte y el PDF.
- De fábrica, el ticket y el corte salen byte por byte como antes. Lo cuida `npm test` contra `pruebas/papel-de-siempre.json`, sacado antes de tocar nada.
- El folio y el corte siguen del último que salió. Se pueden adelantar, nunca regresar. Antes, el número del corte crecía con cada venta.
- Copias: salen al cobrar y al cerrar. Reimprimir es una sola.
- **Distinto de la imagen:** el papel de muestra lleva tres platillos y no cinco, y la impresora es un poco más chica, para que quepa el papel con todos sus renglones sin que la impresora se mueva. «Cliente» empieza puesto, porque Cobrar ya lo imprimía.
- **Todavía no:** la precuenta y la comanda se configuran y se imprimen de prueba, pero ninguna pantalla las manda aún; eso llega con el motor (Fase 3). Los ajustes viven en este equipo hasta entonces. Dirección, teléfono y RFC son de ejemplo.
- Sin comprobar: impresora de verdad y lector de pantalla. En las pruebas el navegador se cayó una vez, con cuatro abiertos a la vez; no se repitió en 22 impresiones seguidas.

## 22 de diciembre de 2026 · Fases 0 y 1

**Fase 0, preparar**
- Herramientas y sesiones comprobadas: Git, GitHub, Node, pnpm, Vercel y Supabase.
- Autoría: identidad de Miguel, atribución apagada y candado `.githooks/commit-msg`. Probado: rechaza un mensaje con coautoría, rechaza otra identidad y deja pasar un commit limpio.
- Base: respaldo completo (estructura, datos, papeles, tareas programadas y archivos), guardado fuera del repositorio. Se restauró en una base local desechable: 180 tablas y 26,093 filas, con los mismos conteos y los mismos totales de ventas por negocio. A la base no se le cambió nada.
- El trabajo del viejo que sólo vivía en esta computadora (DP-26) tiene copia comprobada en otra carpeta.

**Fase 1, la copia**
- Copiado desde `morphiq-lab` `ec9cc88`, sin cambios, con la lista probada de `docs/01` del encargo.
- `npm ci` con el candado de versiones. Ninguna dependencia actualizada.
- Construcción comparada archivo por archivo contra la del laboratorio: 192 iguales. Sólo cambia `js/sw.js`, que lleva el sello de versión.
- Proyecto nuevo en Vercel, `morphiqpos-master`, conectado a este repo: `main` va a producción.
- Publicado en https://morphiqpos-master.vercel.app. De 220 archivos, 217 son idénticos en el sitio nuevo, en el laboratorio publicado y en la construcción local, con las mismas cabeceras. Los otros tres: `js/sw.js` (sello de versión), y la página principal y la app de Android, que están detrás de la puerta.
- La puerta responde: sin código sólo se ve la pantalla de acceso, y un código equivocado se rechaza.
- Capturas de las 9 pantallas y la entrada en teléfono, tablet, computadora y terminal, laboratorio contra copia, servidas en local: 40 pares. Diferencias, todas del momento de la foto: el reloj de Cocina y la comanda simulada que entra a los pocos segundos, el botón «Escanear» (sale cuando el navegador detecta cámara; comprobado igual en las dos) y el color que la barra de vidrio toma del fondo.
- **Falta:** entrar al sitio publicado con el código y el PIN. Eso lo hace Miguel.

**Sigue**
1. El repo se queda público (decisión 4): revisar llaves y datos de clientes en cada pieza antes de subirla.
2. Hecho: fuera lo que era sólo del laboratorio (portada, rutas, comandos que apuntaban a archivos que no vinieron, su dirección). `/` lleva a `/morphiqpos`. Comprobado: con el mismo cambio de dirección en el laboratorio, la construcción sólo difiere en `index.html`. `api/_lib/lab.js` ya está recortado.
3. Fase 2: ya se probó cómo empaquetar el motor en Vercel (decisión 6). Sigue `packages/contracts` y `packages/domain`, revisados pieza por pieza.
4. Primera tanda de imágenes: P00 aprobada y construida el 22-12-2026. El engrane de Configuración sale solo cuando una sección de `src/site/configuracion.ts` tenga su `abrir`. El modo automático ya prende y apaga la cocina y el salón simulados; con el motor, moverá ventas de verdad (Fase 4). Falta: que cada botón diga su nombre al mantener el dedo. P04 (ticket) aprobada y construida el 22-12-2026. Sigue P01 (portada de la configuración).

## Para poner a andar el repo en otra computadora

```
git config user.name  "Miguel"
git config user.email "118588634+M1gu3hb@users.noreply.github.com"
git config core.hooksPath .githooks
git config core.autocrlf false
npm ci
npm run build
```

`core.autocrlf false` importa en Windows: si Git cambia los finales de línea, la construcción deja de ser igual a la del laboratorio.
