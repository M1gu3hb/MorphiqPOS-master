# P00 · Los dos botones

**Qué resuelve:** que la configuración del negocio y la de demostración no se confundan. Es lo único que cambia en la cabecera.

Empieza por `lamina.jpg`. Es un boceto hecho con las piezas reales; no está construido. Los cambios exactos están en `boceto.patch`.

## Qué pasa al tocar
- **Engrane → Configuración.** Primero lo que se ajusta de la pantalla donde estás (en Mesas, «Zonas y mesas»; en Cobrar, «Propina y descuentos»; en Cocina, «Estaciones y tiempos»), luego lo más usado, y al final «Toda la configuración». Lo ven dueña y gerencia.
- **Deslizadores → Demostración.** El menú de hoy, completo, con su rótulo y «Modo automático» arriba. Sólo existe en el negocio de muestra.
- El botón se vuelve su menú, con el mismo movimiento de hoy (`momentos.jpg`).
- El aro que da vueltas en Demostración dice que el modo automático está prendido. Apagado, no hay aro. En Calma se queda quieto.
- Al pasar el cursor o con el teclado, cada botón dice su nombre.

## Decisiones
- El botón dice **Configuración** y no «Negocio», porque ya hay una pantalla que se llama Negocio.
- En teléfonos de menos de 360 px, el logo baja de 40 a 30 px de alto para que quepan los cuatro. Se comprobó a 320.
- Con la barra plegada y pantalla baja (1024 × 768) se aprieta el aire: sin eso, «Vitrina» quedaba fuera. Los botones no se achican.

## Piezas
`Menu`, `MenuBoton`, `MenuLista`, `MenuCasilla`, `MenuOpcion` de `src/ui/menus.tsx`; `src/site/herramientas.tsx`, `marco.tsx` y `navegacion.tsx`.

## Falta al construir
- Quién ve cada botón según su puesto, y que en un negocio real no exista Demostración.
- El nombre del botón al mantener el dedo, en pantallas táctiles.
- Oscuro, Calma y lector de pantalla: no se fotografiaron ni se probaron.
- Probarlo en un aparato real. El navegador de pruebas se cayó dos veces tomando fotos a doble resolución. A resolución normal, con el mismo uso, la versión de hoy y el boceto se portaron igual y no se cayeron.
