# Decisiones

Una por renglón: qué, por qué y cómo se deshace.

| # | Fecha | Decisión | Por qué | Cómo se deshace |
|---|---|---|---|---|
| 1 | 22-12-2026 | La primera copia va sin ningún arreglo, ni siquiera la dirección del laboratorio | Para poder comparar archivo por archivo | Los arreglos van en commits aparte |
| 2 | 22-12-2026 | `core.autocrlf false` en este repo | Git en Windows cambia los finales de línea y altera la construcción | Quitar el ajuste local |
| 3 | 22-12-2026 | La puerta usa un código nuevo y una clave nueva | El código del laboratorio está atado a la clave de allá y no se puede leer | Cambiar `GATE_PIN` en Vercel |
| 4 | 22-12-2026 | El repo se queda público, también con el motor adentro | Lo decidió Miguel: «Déjalo público» | Pasarlo a privado en GitHub; lo ya publicado pudo copiarse |
| 4b | 22-12-2026 | Cada pieza del motor se revisa antes de subirla: sin llaves, sin datos ni nombres de clientes | El repo es público | No se deshace |
| 5 | 22-12-2026 | El negocio que Miguel usa en el sistema viejo se trata como real | El encargo lo contaba como demostración | Sólo si Miguel lo pide por su nombre |
| 6 | 22-12-2026 | El motor se empaqueta con esbuild al construir (condición `react-server`) y la función de `api/` importa ese paquete | Probado en una vista previa: así respondió bien, con Argon2id, Kysely y zod. Dejar que Vercel compile los `.ts` por su cuenta termina en error 500 | Cambiar el paso de construcción |
| 7 | 22-12-2026 | Las funciones del motor van en `cle1` (Ohio) | La base está en `us-east-2`, Ohio; Vercel las pone en Virginia si no se le dice | `regions` en `vercel.json` |
| 8 | 22-12-2026 | Node 24 en Vercel y en `engines` | El motor se probó en la 24; sin fijarla, Vercel usaba la 26 | `engines` en `package.json` |
| 9 | 22-12-2026 | Los paquetes del motor son áreas de trabajo de npm (`packages/*`) y se prueban con vitest; la pantalla, con `node --test` | Conservan sus nombres y sus pruebas sin reescribirlas | `workspaces` en `package.json` |
| 10 | 22-12-2026 | Cada pantalla nueva trae dos versiones: completa (3D) y ligera. Se elige en el panel de la demostración, junto a los colores | Lo pidió Miguel: no todos los aparatos aguantan el 3D, y la completa tiene prioridad | Quitar el ajuste del panel; queda la completa |
| 11 | 22-12-2026 | El motor pide el mismo código de acceso que las páginas | El sitio es público y todavía no hay alta de aparatos | Quitar `pasaLaPuerta` de `api/motor/[accion].js` |
| 12 | 22-12-2026 | Las migraciones de este repo van de la 500 a la 899 y se anotan en su propia tabla | El sistema viejo usa la misma base y se detiene si ve un número que no conoce | No se deshace: los números ya usados no se cambian |
| 13 | 22-12-2026 | El ticket lleva dirección, teléfono y RFC desde que el negocio pone su primer dato; antes sale como siempre | La imagen aprobada de P02 los trae, y los de muestra no deben salir impresos solos | Quitarlos en «Ticket y folios» |
| 14 | 22-12-2026 | Abren caja la dueña y la caja; a los demás les pide gerencia. Traer la caja de otro siempre pide gerencia, y devolverla también | Es dinero ajeno, y así queda quién lo autorizó | Los puestos están en la acción `abrir-caja` y en `abrir-caja.tsx` |
| 15 | 22-12-2026 | El servidor se enciende al construir (`MOTOR=1`) y no desde la pantalla | Mientras se conecta por partes, lo publicado no debe mezclar datos de verdad con los de muestra | Construir con la variable encendida |
| 16 | 22-12-2026 | Después del último corte del día no se puede pedir hasta abrir una caja | Una venta sin caja abierta no entraría en ningún corte | El candado está en `packages/app/src/orden/` |
| 17 | 22-12-2026 | Al cancelar un cobro se devuelve también su propina, y no se redondea a 50 centavos | El cliente recupera lo que pagó, exacto | `packages/domain/src/caja/cancelar-cobro.ts` |
| 18 | 22-12-2026 | Cuatro cajas por sucursal como máximo | Es lo que aguanta la base que se comparte con el sistema viejo | Una migración que cambie los tres topes |
| 19 | 23-12-2026 | El IVA empieza apagado: no sale en Orden, Cobrar, papeles ni portal. Hay un interruptor en Ventas y cobro | Lo decidió Miguel: «normalmente el IVA en restaurantes no aplica… por default tiene que estar desactivado». Manda sobre docs/10, regla 5 | Encenderlo en Ventas y cobro; el total no cambia |
| 20 | 23-12-2026 | Las pantallas sin aprobar se terminan fuera del repo y se unen cuando Miguel las apruebe. Los motores entran apagados | Miguel no puede aprobar por ahora: «mientras no… hasta que yo te diga» | Unirlas con su ENTREGA.md |
| 21 | 23-12-2026 | Una diferencia de menos de 50 centavos en el corte cuenta como «Cuadra»; la exacta se guarda y sale en el papel | Nadie puede contar menos que la moneda más chica | `MONEDA_MAS_CHICA_CENTAVOS` |
| 22 | 23-12-2026 | La propina es de quien atiende la mesa, no de quien la cobra. El corte enseña las dos cosas | Quien atiende es quien se la gana; quien cobra sólo la recibe | Hacerlo ajuste del negocio si alguno usa bote común |
| 23 | 23-12-2026 | Lo que la caja puede sacar sin PIN ($500 de fábrica) suma los retiros y los gastos del turno, por caja. Con «Caja» en quién paga a proveedores no hay límite; con «Gerencia», siempre PIN | Varios retiros chicos brincaban el límite | «Retiros y corte», en Cajas |
| 24 | 23-12-2026 | Reabrir un corte pide siempre el PIN de la dueña y un motivo. Meter dinero es libre; deshacer una entrada pide PIN | Es cambiar un corte ya entregado | `HojaReabrir`, en `src/ui/caja.tsx` |
| 25 | 23-12-2026 | Lo contado al cerrar se reparte en este orden: propinas en efectivo del equipo, fondo de mañana y banco. Si no alcanza, dice qué falta | Las propinas se iban al banco y son del equipo | Un solo reparto en `src/data/caja.ts`; en el servidor, `packages/domain/src/caja` |
| 26 | 23-12-2026 | La propina que no se entrega al cerrar se queda en el cajón y se sigue debiendo al día siguiente, dicha aparte | Así no se paga dos veces | Entregarla antes de cerrar |
| 27 | 23-12-2026 | Abrir caja propone el monto fijo del negocio, no lo que dejó el último corte; si son distintos, lo dice | Lo pidió Miguel: la mayoría abre siempre con lo mismo | Cambiar el monto en Cajas; tocando una caja se le pone el suyo |
| 28 | 23-12-2026 | El teléfono del cliente se amarra a la cuenta, no al número de mesa. Sólo se sienta al leer el código: una página que quedó abierta nunca entra a la cuenta siguiente | Las mesas se unen, se mudan y se renumeran con gente sentada, y nadie cierra la página al irse | `src/portal/pos/mesas.ts` |
| 29 | 23-12-2026 | En una mesa libre, el primer pedido siempre lo confirma el mesero. Con 15 minutos sin tocar se borra lo juntado | Un código fotografiado no puede mandar comida a la cocina | `sinConfirmar`, en `src/portal/datos/esquema.ts` |
| 30 | 23-12-2026 | El pedido lo confirma el mesero, el nombre del cliente es opcional y la cuenta abre sin propina elegida | Evita pedidos de broma y que alguien sienta que se la cobraron | «Portal QR», en Configuración, cuando se apruebe |
| 31 | 23-12-2026 | Cocina se queda con sus tarjetas. La vista de papeles por estación (P29) es una opción apagada de fábrica, y con la versión ligera siempre son tarjetas | Miguel: «ya estaba bien… ahí sí actívalo o desactívalo… mejora el pasado… mantenerlo». Sus anuncios ya salieron con las tarjetas | «Vista por estación», en la configuración de Cocina, cuando entre P29 |
| 32 | 23-12-2026 | El teléfono del cliente ofrece los porcentajes de propina del negocio. Con la propina apagada o en «Sólo caja», ninguno. Lo que la mesa ya había elegido se respeta | Ofrecía siempre 10, 15 y 20, aunque el negocio tuviera otros | «Propina», en Ventas y cobro |
| 33 | 23-12-2026 | Con la propina en «Sólo caja», quien atiende la ve y no la cambia | Es lo que dice el ajuste. Se le dijo a Miguel | «La elige», en Ventas y cobro |
| 34 | 23-12-2026 | La última caja abierta no se cierra con bolsas para llevar sin pagar, igual que con las mesas. Se cobran o se cancelan antes | Nadie más las cobraría y no saldrían en ningún corte. Se le dice a Miguel | `porCobrar`, en `src/site/datos/estado.ts` |
