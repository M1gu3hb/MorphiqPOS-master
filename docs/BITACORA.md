# Bitácora

Qué se hizo y qué sigue. Lo más nuevo arriba.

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
