# Bitácora

Qué se hizo y qué sigue. Lo más nuevo arriba.

## 1 de enero de 2027 · El logo y las fotos se ven en todos los aparatos

Se nota sólo al construir con `MOTOR=1`, y sólo cuando el servidor tenga dónde guardarlas. Mientras no, todo se ve igual que antes. Migración 567, que sólo agrega.

- **La foto de un platillo se pone una vez, en Negocio → Carta,** y sale en Tomar orden de los demás aparatos y en la carta del comensal. Se ve al momento; la señal dice cuándo quedó guardada y se puede deshacer. Sin internet espera y sale sola. Quitarla sí pide internet: si no hay, lo dice y deja reintentar.
- **El logo también.** Se pone en «El negocio» y llega al ticket de cada aparato, al portal y a las reservas en línea. Cada aparato se queda con su copia, así el ticket lo lleva aunque se vaya el internet.
- **El comensal ve las fotos si el diseño de su portal las enseña:** se prende en Portal QR → Carta → «Fotos». De fábrica va apagado, como antes.
- **La portada del portal y la de las reservas en línea,** igual.
- **Cómo se enseñan las fotos en Tomar orden ya es de todo el negocio,** no de cada aparato.
- **El aparato las hace ligeras antes de subirlas,** y el servidor guarda sólo la imagen: no el lugar donde se tomó ni nada de lo que traiga escrito.
- **La foto que se cambia se queda guardada una semana,** por si alguien se arrepiente. Después se quita sola.
- **No hay preguntas nuevas al servidor.** Poner una imagen cuesta dos llamadas; verlas, ninguna: se piden directo al almacén y el aparato las guarda.
- Variables nuevas, todas del servidor: `IMAGENES_ESCRIBE`, `IMAGENES_SE_VEN`, `IMAGENES_REGION`, `IMAGENES_LLAVE_ID` e `IMAGENES_LLAVE`. Si falta una, las imágenes quedan apagadas.
- **La portada sólo puede ser una imagen que ese negocio subió,** o la que ya tenía. Un negocio que llegó a su tope de imágenes vuelve a tener lugar en cuanto se quitan las que ya no usa.

## 1 de enero de 2027 · Modo automático con ventas de verdad

Con `MOTOR=1` y en un negocio marcado como de demostración, el modo automático hace ventas de verdad. Sin el motor se ve igual que antes, y en cualquier otro negocio no existe.

- **Dos negocios en pareja**: en uno entran mesas, comandas y cobros solos; en el otro sólo cuenta lo que hace la gente. El interruptor del menú pasa de uno a otro sin volver a pedir el PIN, y antes los deja con la misma carta, configuración, mesas, personas y apariencia.
- **Lo mueve la pantalla abierta.** Si le toca se lo dice el pulso de siempre, y lo que toque va en una sola llamada. Lleva el turno una pantalla; si se cierra, sigue otra. Escondida o cerrada no corre nada.
- **Todo pasa por las acciones de siempre**: folio, caja, propina, almacén y Registros. No toca lo que alguien atendió a mano.
- **Su caja es sólo suya.** En la de una persona no entra nada inventado. Al marcar el negocio caben dos abiertas a la vez; si no le queda lugar, se detiene y lo dice.
- **Al volver después de horas**, o la primera vez, pone al día lo que falta por juegos. Guarda cinco semanas y quita lo de antes, por cajas completas.
- **Reiniciar ventas** dice cuántas y cuánto dinero, qué se queda, pide confirmar y el PIN de gerencia. La hace la dirección.
- **Lo que se decide del equipo y de los aparatos vale en los dos negocios en ese momento**: baja, puesto, PIN, aparato olvidado.
- **Ritmo** Demostración o Real, en el panel, sección «Modo automático».
- Ser de demostración se escribe a mano en la base, y se quita igual; uno que ya tiene cuentas no se marca sin decir cuántas, y uno que ya vende de verdad no se marca.
- **La migración 566 puede ir después del código.** Sin ella todo lo demás trabaja igual y el modo automático está apagado; al aplicarla se entera solo en un minuto. Está en `PUEDEN_FALTAR` (`necesarias.ts`), y `motor-pruebas.mjs` deja una segunda base sin ella para probarlo.
- Comparte el plan del día con el guion de la expo (`plan.ts`, `dia.ts`, `quienes.ts`, `cocinar.ts`).
- Pruebas: `packages/app/src/demostracion/viva/*.integracion.ts`, `plan.test.ts`, `decide.test.ts` y `conexion-demostracion.test.mjs`. En local: `node scripts/motor-demo.mjs --viva -- node scripts/dev.mjs`.
- **Al quitar lo de hace más de cinco semanas,** se queda completo el corte de quien se llevó a su aparato la caja del modo, o movió dinero en ella.
- **Las propinas que cobró el modo se entregan solas,** aunque a ese mesero también le hayan cobrado una a mano.
- **Un negocio que ya anotó desde cuándo vende de verdad** no recibe ventas inventadas ni se reinicia, y eso vale para los dos de la pareja.

## 1 de enero de 2027 · El ticket dice por qué costó eso

La mitad del servidor se nota sólo al construir con `MOTOR=1`. Sin migraciones y sin pantallas nuevas.

- **Lo que le cambia el precio a un platillo sale debajo de él:** «Con tocino +15.50 c/u». En el recién cobrado, en la cuenta que se lleva a la mesa, al reimprimir y en los dos de WhatsApp: el escrito y el dibujado. No se puede quitar desde «Ticket y folios».
- **Lo que es para cocina no sale en el papel del cliente:** ni la nota ni lo que no cuesta. Se lee en la venta, en un renglón que empieza con «Cocina:».
- **Registros dice cómo se pidió:** «Arrachera (Término: medio · «Alergia al cacahuate»)». Se puede buscar por esas palabras.
- **Al confirmar un pedido del teléfono, Registros ya dice qué se mandó.** Antes salía el renglón sin los platillos.
- **La alergia que un comensal anotó en su teléfono dura lo que su visita.** Con la cuenta cerrada, ahí queda sólo lo que escribió para su platillo.
- El dinero no cambia ni un centavo.

## 1 de enero de 2027 · Dinero: lo invitado al devolver, la historia al cancelar y los billetes de dos cajas

Sólo se nota al construir con `MOTOR=1`. Sin migraciones.

- **Devolver toda la venta desde Ventas pregunta también por lo invitado**, igual que cancelar el cobro: «¿Se puede volver a vender?». Con «Sí» vuelve al almacén al costo con que salió, una sola vez, y no mueve dinero. Va con lo último que se devuelve; una devolución de una parte no pregunta. Deshacerla lo vuelve a sacar. El premio y los sellos de Cliente frecuente no cambian.
- **La historia de Ventas al cancelar** dice qué volvió al almacén, igual que Registros. También en una cuenta de $0.
- **Cancelar lo que se pagó en dos cajas, con billetes anotados:** la hoja dice antes cuánto sale de esta caja y en cuál entró lo demás, y manda sólo los billetes de ésta. Los cortes de las dos quedan completos.
- Pruebas nuevas con base en `devolver-al-almacen`, `premio-en-cuenta`, `cancelar-y-almacen`, `billetes` y `del-dia`, y de pantalla en `devolver-preguntando`, `cancelar-preguntando`, `conexion-billetes` y `conexion-tickets`.
- **Falta:** al devolver desde Ventas no se dice con cuáles billetes: el corte lo cuenta en «sin anotar», como ya era.

## 1 de enero de 2027 · «Atender» le da la mesa al mesero que va

Se nota sólo al construir con `MOTOR=1`. Sin migraciones y sin pantallas nuevas.

- **Una mesa que se abrió sola desde un teléfono ya no se queda sin mesero.** Es del primer mesero que toca «Atender», confirma su pedido o toca «Ya les avisé»: con su cuenta, lo que tiene en cocina y su propina. Se le dice: «Ahora la atiendes tú».
- **Si la toca la caja, la gerencia, la administración o la dueña, sigue sin nadie.** La que ayuda de paso no se queda con la propina. Si sí la va a atender, está «Pasar a otro mesero».
- **Tampoco se la queda quien la abre al confirmar un pedido,** si no es mesero. Queda para quien la tiene de fijo o, si no hay, sin nadie.
- **Si dos la tocan a la vez, es del primero,** y al otro se le dice con quién quedó. La que ya tiene mesero no cambia de manos.
- **Registros lo cuenta:** «se quedó con la mesa 1, que llamaba».
- **«Qué sigue» dice las dos cosas** cuando una mesa pidió la cuenta y su comida está lista. Antes la comida tapaba la cuenta hasta marcarla servida. También con la demostración.
- **Al unir una mesa sin mesero con la de alguien,** la cuenta junta queda a nombre de ese alguien.
- **Negocio reparte la propina igual que el corte:** lo que se cobró sin mesero sale sin asignar.

## 1 de enero de 2027 · Una cuenta, una tarjeta a la vez

Sólo se nota al construir con `MOTOR=1` y con «Cobro con terminal» prendido. Sin migraciones.

- **Al recargar o al entrar, el cobro que está en la terminal se ve desde el primer cuadro**, aunque el servidor no conteste o conteste lo mismo que ya se recordaba. Antes podía tardar hasta que cambiara algo. Nunca se perdió: estaba guardado en el aparato.
- **Una cuenta, una tarjeta a la vez:** se revisa lo que el aparato guarda de esa cuenta antes de mandar un cobro.
- Pruebas nuevas en `conexion-cobro`. La que fallaba de vez en cuando con la máquina cargada era por esto.
- **Siempre hay dónde decir si la tarjeta pasó:** aunque otra caja ya haya cobrado esa cuenta, tarde en llegar o sea para llevar.

## 1 de enero de 2027 · El guion de los datos de ejemplo no se rinde

Sólo el guion; la app no cambia.

- **Una falla de conexión, las veces que sea, no lo detiene:** lo dice en una línea y vuelve a intentar cada minuto.
- **Sí se detiene a la primera cuando intentarlo otra vez no sirve:** no es el negocio de prueba o le falta equipo, carta o mesas. Si ya hay otra corrida, a la segunda vuelta.
- El detalle técnico va a `expo-detalle.log`, que no se sube.

## 1 de enero de 2027 · Un corte de internet ya no detiene al motor

- Si la conexión con la base se corta a media operación, falla sólo esa operación. Antes podía detenerse el proceso con todo lo que estuviera atendiendo.
- La base suelta lo que se quedó a medias a los 20 segundos. El límite viaja en el mismo mensaje que abre la transacción: no cuesta otra consulta y se acaba con ella.
- Lo que se quedó a medias contesta como corte y no como un «no»: la pantalla pregunta con la misma clave antes de ofrecer repetirlo.
- El guion de los datos de ejemplo sigue solo al volver el internet.
- Sin migraciones ni cambios en la base.
- Comprobado: 600 transacciones con cortes a propósito, ninguna escritura a medias y ninguna repetida. La operación más larga se quedó callada menos de un segundo, con una conexión muy lenta.
- **Falta:** verlo en el sitio publicado.

## 1 de enero de 2027 · «El día» cambia en cuanto se cobra

Se nota sólo al construir con `MOTOR=1`. Sin migraciones y sin más llamadas.

- **Un cobro o una devolución se ve en menos de 5 segundos** en la pantalla de la dueña. Antes tardaba hasta un minuto. Una cancelación también llega en la vuelta que sigue.
- **Mientras no se cobra nada, no cuesta más que antes:** el servidor sólo revisa si algo cambió, y no vuelve a leer el reporte.
- **Las pruebas de reservas en línea** ya no dependen de un tiempo fijo.

## 1 de enero de 2027 · Hoy siempre arriba de ayer, y un solo comando para el día de la visita

- **En el negocio de prueba, hoy nunca se ve abajo de ayer.** Las cuentas de hoy terminan al menos dos minutos y medio antes que las de ayer: alcanza aunque se pierda una vuelta del guion. Y ayer ya no trae cobros tan grandes que disparen lo de hoy. La prueba mira cada segundo de las 9:00 a las 22:30, en 21 fechas.
- **`node scripts/expo.mjs --todo-el-dia` lo deja corriendo solo.** Pone las ventas al día cada minuto, dice la hora y el porcentaje en una línea, sigue si se va el internet y se detiene a las 22:40, antes del corte.
- **Mesas ya no dice «Nadie ha reservado» cuando alguien viene más tarde.** Si hay reservas en línea para hoy y todavía no toca apartar su mesa, dice «Ninguna mesa está apartada todavía».

## 1 de enero de 2027 · La carta se actualiza sola mientras la dueña la edita

Se nota sólo al construir con `MOTOR=1`. Sin migraciones y sin más llamadas.

- **Lo que cambia otra persona se ve en 6 segundos o menos** (antes, de 7 a 16): un precio, lo que lleva un platillo, uno nuevo o uno que salió.
- **Lo que está escribiendo no se borra.** Si alguien cambió lo mismo, se le avisa y ella decide cuál queda.
- **Si otra persona saca el platillo que tiene abierto, su ficha no se cierra.** Le dice que ya no está en la carta y puede volver a ponerlo con lo que había escrito.

## 1 de enero de 2027 · Seis pruebas que ya no dependen del reloj

Sólo pruebas; la app no cambia.

- **Ya no fallan porque la computadora esté ocupada.** Esperaban un tiempo fijo; ahora esperan a que pase lo que van a mirar.
- **Con un servidor lento** (900 milésimas por respuesta) pasan las 82; antes fallaban 29.
- **La de reservas ya no falla de madrugada.** Usaba la hora de la computadora y, cerca de las cinco, sus reservas caían en otro día. Ahora en esa prueba siempre son las ocho de la noche.

## Los datos de ejemplo aguantan los cambios de la visita

- **Los datos de la expo aguantan que alguien quite o dé de baja cosas durante la visita.** Si falta el gerente, la caja o la cocina, suple alguien de gerencia. La cuenta de un cliente que se borró o se unió va sin cliente, y lo de un insumo unido sale del que se quedó.
- **Lo que no es vender ya no detiene el día.** Si una regla del negocio rechaza un gasto, una merma, un pago o una visita, se avisa y se sigue. Una falla de verdad sí detiene el guion. Al final siempre dice cuántas cosas no se hicieron, también cuando son cero.

## El plan del día de la expo queda fijo

- El guion que llena el negocio de prueba planea el día de la expo una sola vez, en su primera corrida, y guarda el plan con sus precios. Las demás corridas lo siguen, aunque durante la visita cambien un precio, la carta, un nombre o las mesas. Vaciar y volver a llenar (`--de-nuevo`) sí planea otra vez.
- Una cuenta que ya no alcanza con lo que hay en el almacén no se escribe, ni entonces ni después. Ninguna queda a medias y nada queda en negativo.
- Si la carta cambió después de hacer las compras, sólo se planea lo que alcanza con lo que hay.
- El descuento de 15 % del día de la expo siempre lo pide Ximena Tovar, y cae en una mesa que ella puede atender.
- Sin migraciones y sin nada nuevo en pantalla: el plan va donde el guion ya apuntaba sus pasos.

## 1 de enero de 2027 · Una respuesta perdida ya no deja esperando

Se nota sólo al construir con `MOTOR=1`. Sin migraciones y sin más llamadas.

- **Con internet flojo se ve antes lo nuevo.** Si se pierde una sola respuesta, el teléfono del comensal se pone al día en 7.5 segundos (antes 17) y los aparatos del negocio en 7.5 a 9.5 (antes 14 a 20).
- **Preguntar cómo va todo ya no espera diez segundos:** si en seis no contestan, se repite pronto. Pedir, pagar, llamar y guardar siguen con sus diez segundos y su clave.
- **No martilla.** Desde la segunda falla seguida se espera lo mismo que antes, y lo que falla al instante tampoco se repite de más.
- **Si el servidor está lento para todos, no se queda sin enterarse:** después de una perdida se le espera hasta diez segundos, y así sigue mientras tarde.

## 1 de enero de 2027 · Detalles que salieron al ensayar con varios aparatos

Sin migraciones.

- **El recibo conserva a su cliente.** El nombre va en el recibo, en el ticket que se manda y en el aviso de su premio, aunque la mesa se libere antes de que acabe el dibujo del cobro. Si otra caja lo cambió en ese momento, no se dice ningún nombre.
- **Los botones de vidrio** ya no se quedan con letras de la hoja que se acaba de cerrar. Es en la hoja de la casa, así que vale para todas las pantallas que la usan.
- **En tableta** ya caben la ficha del cliente, «Mandar por WhatsApp» en Ventas y el teclado de Contar en Almacén.
- **Los premios se dicen bien:** «Falta 1 para churros con chocolate», «Ya ganaste un mezcal espadín». Cada dibujo va con lo que le toca.
- **Los datos para enseñar el punto de venta** traen ventas un poco arriba de ayer a cualquier hora, la comida como hora fuerte, un equipo con nombres y cuentas por pagar del tamaño del negocio.

## 1 de enero de 2027 · Se siente que el cambio se guardó

Se nota también sin el motor. Sin migraciones.

- **La señal de que se guardó.** Es la misma en Portal QR, Reservas en línea, Cliente frecuente, Apariencia, Códigos y Ticket. Sale cuando el servidor ya contestó y dice qué cambió: «Diseño «Carta impresa», guardado». Es una gota de vidrio con su palomita que se dibuja, suena, y la muestra responde.
- **«Deshacer»** va en la misma señal. Muchos toques seguidos son una sola, y regresa a como estaba antes del primero.
- **Si no se guardó, lo dice igual de claro:** sin conexión, «Todavía no se guarda», y se guarda solo al volver; si el servidor dice que no, dice por qué, trae «Reintentar» y se queda hasta que se cierre.
- **No tapa botones.** Se pone abajo al centro, y si ahí hay algo que se toca, se sube a donde no estorbe.
- **Versión ligera:** lo mismo con material liso. Está en la Vitrina con sus cuatro respuestas.
- **Un nombre largo cabe en el portal.** «Tepalcate · Cocina mexicana» ya no se encima con «Mesa 5» ni con la lupa en ninguno de los cuatro diseños. Los nombres que ya cabían se ven igual.

## 1 de enero de 2027 · Un restaurante completo para enseñarlo, y lo que salió al ensayarlo

Casi todo se nota sólo al construir con `MOTOR=1`. Sin migraciones.

- **Datos para enseñar el punto de venta.** `node scripts/expo.mjs` llena un negocio de prueba con semanas de ventas, caja, almacén, compras, gastos, clientes, tarjetas y reservas, todo inventado y con las mismas acciones de las pantallas. Con `--ensayo` sólo dice qué haría. No viaja en el sitio, y se niega con un negocio que no sea el de prueba.
- **«Sin cebolla» se lee igual en todas las pantallas**: Orden, Cocina, Cobrar y el teléfono del comensal.
- **Traer una caja.** Si la caja quedó abierta en otro aparato, gerencia la trae con su PIN.
- **Una mesa que nadie atiende** avisa a todos los meseros cuando su comida está lista.
- **Recargar a media orden** regresa a la mesa que se estaba atendiendo, con lo capturado.
- **Con internet lento**, Orden y Cobrar dicen «Trayendo las mesas…»; antes, que no había ninguna.
- **Dos aparatos que se nombran a la vez** se forman y los dos quedan con su nombre.

## 1 de enero de 2027 · La carta se ve sola en todos los aparatos

Casi todo se nota sólo al construir con `MOTOR=1`. Sin migraciones.

- **Platillo nuevo, precio y «agotado»** se ven en unos 5 segundos en la orden del mesero, en Cocina y en el teléfono del comensal, sin tocar nada. Antes tardaban de 19 a 40.
- **No hay llamadas de más.** En la de siempre va una huella de la carta, y la carta completa viaja sólo cuando cambió.
- **Si no se alcanza a saber cómo está el negocio**, las mesas, la cocina y lo demás siguen llegando.
- **Portal apagado:** el teléfono que se quedó abierto deja de preguntar a la media hora. Si alguien lo toca, pregunta otra vez.
- **Lo que se pide cada minuto** ya no sale en una llamada aparte cuando la primera vez el servidor tardó en contestar.

## 31 de diciembre de 2026 · Lo que se cambia se ve solo en los demás aparatos

Casi todo se nota sólo al construir con `MOTOR=1`. Sin migraciones.

- **El portal.** Si se cambia el diseño, la letra, el color de una sección o lo que se puede hacer, el teléfono del comensal que ya está abierto lo enseña en unos 5 segundos. Antes tardaba hasta 47.
- **Apariencia.** La luz, los colores, el vidrio y los números cambian en los demás aparatos del restaurante en unos 5 segundos, sin volver a entrar ni tocar nada. Lo que alguien cambió a mano en su aparato se queda como lo puso.
- **El nombre del negocio** también llega solo.
- **Apagar y encender el portal.** El teléfono que estaba abierto se entera y, al encenderlo otra vez, vuelve a su carta y a su lugar. Antes se quedaba esperando hasta recargar.
- **No le habla más seguido al servidor.** En la llamada de siempre viaja una versión chica, y lo demás se pide sólo si cambió.
- **La curva de «Hoy contra ayer»** ya no baja de cero antes de la primera venta ni se dobla al empezar la hora. Los números son los mismos. Esto se nota también sin el motor.

## 31 de diciembre de 2026 · Cliente frecuente, segunda vuelta

Siete detalles que dejaron las revisiones. Sin migraciones, y sin `MOTOR=1` nada cambia.

- **Premio en otro platillo**: si lo que se regala no es el platillo del premio, lo autoriza gerencia. La hoja dice el premio y el platillo, y en Registros queda señalado.
- **Premio de una cuenta devuelta**: gerencia lo regresa desde la tarjeta, una sola vez. Se ofrece durante 30 días.
- **Cuenta en $0**: se puede cancelar recién cobrada, como cualquier otra. Su premio vuelve a la tarjeta.
- **Cancelar en dos cajas**: lo sumado se ajusta desde el primer paso a lo que sigue cobrado.
- **Puntos**: los vencidos ya no reviven al devolver y deshacer, y lo que se suma a mano después de devolver una parte queda por lo que sigue cobrado.
- **Teléfonos**: hacer una tarjeta o un cliente con un número que ya está cuenta en el tope del día.
- **Enlace del cliente**: se le puede cambiar sin borrar su tarjeta. El de antes deja de abrir en ese momento.
- Pruebas nuevas: `otro-platillo`, `regresar-su-premio`, `telefonos-de-nadie` y `ventas/su-tarjeta` (`.integracion.ts`) y `su-platillo.test.ts`.

## 31 de diciembre de 2026 · Lo que pide el cliente desde su teléfono puede salir directo a la cocina

En Portal QR, «¿Quién manda el pedido a la cocina?» ya hace lo que dice con «La mesa»: nadie del restaurante tiene que tocar nada. De fábrica sigue siendo el mesero.

- **También lo primero que pide cada teléfono.** Antes, ése lo mandaba siempre el mesero.
- **En una mesa libre, pedir la abre**, con cuántos teléfonos están sentados, y sale en Cocina. Queda a nombre de quien la tiene de fijo; si nadie la tiene, sin nadie a cargo, y se cobra como cualquiera.
- **Sigue esperando a alguien del restaurante** la reservada, la que está por limpiar o fuera de servicio, la de una sección cerrada, la que ya pidió su cuenta, la que trae descuento, y lo que pase de 60 piezas o de 6,000 pesos desde que pasó el mesero (antes, 20 y 2,000).
- Si no se pudo pedir (subió un precio, cerró la caja), la mesa tampoco se abre.
- En la demostración hace lo mismo.
- Prueba nueva: `portal/abre-sola.integracion.ts`.

## 31 de diciembre de 2026 · Las cuatro pantallas que faltaban ya leen del restaurante de verdad

Casi todo se nota sólo al construir con `MOTOR=1`. Sin migraciones. Las pantallas se ven igual que como se aprobaron.

- **El día.** Las ventas, lo que está abierto, lo que se invitó, lo que se devolvió, las horas, los platillos y el equipo salen de lo que hay en el servidor, con los mismos números que Corte, Ventas y Negocio. El día se corta a la hora del negocio, no a medianoche. Un restaurante que apenas abre no enseña ceros ni el ejemplo.
- **La meta del día** se guarda en el negocio (antes, sólo en el aparato) y se pone en El negocio. La ve quien lleva el restaurante.
- **La portada de Configuración.** La maqueta dice el nombre y la dirección del negocio, y lo que falta configurar está sin luz de verdad. El buscador encuentra sólo lo que esa persona puede abrir.
- **Catálogo e insumos.** Cómo se compra cada cosa es del insumo, el mismo de Almacén: se cambia en cualquiera de los dos y se ve en los dos. Los motivos para cancelar, descontar e invitar son del negocio y son los que se ofrecen en Tomar orden y Cobrar. Dicen cuántas veces se usaron este mes.
- **Apariencia.** Lo que ahí se escoge es del negocio y lo ven todos sus aparatos al entrar o al volver a la pestaña. La versión ligera y lo que alguien cambió a mano se quedan en su aparato.
- **La gerencia** ve Apariencia y los motivos, y no los cambia: los cambia la dueña o la administración.
- **Registros** cuenta quién cambió la meta, los motivos y cómo se ve el punto de venta.
- **«Deshacer» ya no tapa «Cambiar foto»** en la ficha del platillo (Negocio › Carta): va en la orilla de arriba del panel. Esto se nota también sin el motor.
- **No le habla más seguido al servidor.** Lo de estas pantallas va en la llamada que ya se hacía, o se pide sólo al entrar.
- **Todavía no está:** cambiar los motivos de merma (son los mismos para todos los restaurantes), escoger con cuántos días avisa el almacén, y que el logotipo se vea en los demás aparatos.

## 31 de diciembre de 2026 · Cliente frecuente, con el motor

Con `MOTOR=1`, la tarjeta de cliente frecuente se arma, se suma, se usa y se enseña con lo que dice el servidor. Sin él se ve igual que antes, y nace apagada.

- **Configuración**: la dirección la enciende y elige reglas, premios y diseño; gerencia la ve. Si un cambio mueve lo que la gente ya juntó, dice a cuántos y pregunta.
- **Cobrar**: con cliente en la cuenta, al terminar de cobrar suma sola, una vez. Antes de cobrar se puede usar su premio: ese platillo queda como cortesía y así sale en Corte y en Ventas. Devolver o cancelar quita lo sumado.
- **Tarjetas**: buscar a alguien, hacerle la suya, sumarle su cuenta, entregarle un premio con permiso de gerencia o darle su enlace.
- **El cliente** abre su tarjeta con un enlace, sin cuenta ni contraseña: lo que lleva, lo que le falta y sus últimas visitas.
- **Una sola persona**: la tarjeta y la ficha de Clientes van juntas por el teléfono. Al unir dos fichas se suma lo juntado; al borrar una, se va también su tarjeta.
- Lo que ha dejado cada cliente lo ven la dirección y gerencia; mesero y caja ya no lo reciben.
- Se pide al entrar, al volver a la pestaña y después de cada cambio. No hay consulta por reloj.
- Migración `565_una_sola_persona.sql`: de qué tarjeta venía cada movimiento, para poder juntarlas. Sólo agrega.
- Pruebas: `al-cobrar`, `premio-en-cuenta`, `por-enlace` y `su-tarjeta` (`.integracion.ts`), `conexion-frecuentes.test.mjs` y `fidelidad-enlace.test.mjs`.

## 31 de diciembre de 2026 · Dinero: dos cajas al centavo, un pago de varios y el almacén al cancelar

Sólo se nota al construir con `MOTOR=1`. Sin migraciones.

- **Corte: cuántos billetes entraron y cuántos salieron** de cada montón, además de los que quedan: «+3 −1 = 2». Sigue plegado, y sólo con «Anotar billetes» prendido.
- **Ventas: regresar un pago de una cuenta abierta.** «Lo que ya pagó» abre los pagos de esa cuenta; el que se regresa se vuelve a deber. Sale de la caja donde entró, y si no es la de este aparato, lo dice.
- **Ventas: corregir uno de varios pagos.** Primero se dice cuál y luego cómo fue. El otro no se toca, y se deshace igual.
- **Devolver lo que se pagó en dos cajas abiertas** es un solo paso: de cada caja sale lo que entró en ella, también su propina, y el papel dice cuánto de cuál. Antes eran dos pasos, y si en la otra sólo quedaba propina, los platillos no se daban por devueltos. Si una de las cajas se quedó abierta de otro día, sigue siendo en dos: primero hace su corte.
- **Cancelar lo ya pagado pregunta «¿Se puede volver a vender?»**, igual que devolver: en el recibo de Cobrar y en una bolsa. Con «Sí» vuelve al almacén al costo con que salió. Si la cuenta se vuelve a cobrar no se pregunta: ahí la comida se sigue vendiendo.
- **«Devolver» siempre a la vista**, con cualquier número de platillos: mientras su botón no cabe en la pantalla, lo trae una píldora como la de Cobrar. Si falta contestar algo, lleva a eso.
- Registros dice qué volvió al almacén al cancelar y cuánto salió de cada caja.
- Pruebas nuevas: `devolver-de-dos-cajas.integracion.ts`, `cancelar-y-almacen.integracion.ts`, `cancelar-preguntando.test.mjs`.
- Con esto se cierran tres «Falta» de abajo: el almacén al cancelar el ticket recién cobrado, cancelar un pago de una cuenta abierta y corregir una venta pagada de varias formas.
- **Falta:** cancelar un platillo que la cocina ya empezó, en una cuenta o una bolsa sin pagar, lo sigue dando por perdido sin preguntar.

## 31 de diciembre de 2026 · Reservas en línea: pausa, consultas y llaves

Con `MOTOR=1`. Sin él, nada cambia. Sin migraciones ni archivos nuevos.

- **En pausa**, quien ya tiene su reserva la sigue viendo y la puede cancelar. No se aparta ni se cambia. Quien no tiene ninguna ve lo de siempre: «Ahora no se puede reservar en línea.» Si la dueña nunca la publicó, no se abre nada.
- **La página del cliente pregunta menos.** Sólo consulta su reserva mientras espera que el restaurante le conteste. Ya confirmada, una vez al volver a la pestaña. Escondida o sin internet, nunca. Una visita completa baja de 22 consultas a 12.
- **La llave de una reserva deja de abrir 30 días después de su hora** y contesta lo mismo que una que no existe. El restaurante conserva la reserva el tiempo que haya dicho.
- Pruebas: siete nuevas en `conexion-reservas-publica.test.mjs`; en `sin-comprobar.integracion.ts`, una nueva y la de la pausa ampliada.

## 31 de diciembre de 2026 · Las pantallas abiertas le preguntan mucho menos al servidor

Sólo se nota al construir con `MOTOR=1`. Sin migraciones. En el restaurante no cambia nada a la vista.

- **Una llamada por vuelta.** Todo lo que una pantalla abierta pregunta sola (mesas, comandas, cajas, lista de espera, carta, almacén, corte, personas…) va junto en `pulso`, cada 4.5 segundos. El servidor contesta completo sólo lo que cambió.
- **Con los permisos de siempre.** El pulso sólo junta lecturas que ya existían; cada una se revisa igual que pedida sola. No cuenta como uso de la sesión si nadie tocó nada.
- **Todos a la misma hora.** Los aparatos se acomodan al reloj del servidor y preguntan en el mismo momento.
- **El teléfono del comensal** pregunta por su mesa y por la carta en la misma llamada.
- **La conexión a la base se suelta a los 0.5 segundos** sin uso; antes, a los 10. Mientras hay una abierta, Vercel cobra la función como encendida.
- **De noche, casi nada.** Con el negocio cerrado según su horario, sin nada abierto y cinco minutos sin que nadie la toque, la pantalla se duerme: pregunta una vez cada diez minutos, por si su sesión ya terminó. Al tocarla, al regresar a ella o una hora antes de abrir, despierta y se pone al día. Cocina no se duerme. Sin horario puesto, o con el de fábrica, ninguna se duerme.
- **Tras un rechazo espera más.** Si el servidor falla, la pantalla espera el doble en vez de pedir cada cosa por su lado; si contestó que no, un minuto. El teléfono espera lo que le digan, o 20 segundos.
- Pruebas nuevas: `pulso.test.mjs`, `conexion-pulso.test.mjs`, `pulso.test.ts`, `pulso.integracion.ts`, `cliente.test.ts` y `cliente.integracion.ts`.
- **Al salir una persona** se olvida todo lo que su pantalla tenía a la mano, aunque otra entre enseguida.
- **La huella que se guarda de cada acción** lleva el sello del servidor.
- **Falta:** comprobar en el panel de Vercel cuánto bajó de verdad, cuando se publique.

## 30 de diciembre de 2026 · Reservas en línea, con el motor

Las pantallas ya aprobadas funcionan con datos de verdad al construir con `MOTOR=1`. Sin él, nada cambia. Sin migraciones.

- **Configuración:** se guarda sola en el servidor y la ven las demás computadoras. Si dos la cambian a la vez, cada quien conserva lo que tocó; si se va la red a la mitad, se guarda al volver.
- **La página de los clientes** vive en `/r/<nombre del negocio>`, en una dirección distinta de la del punto de venta. Enseña las horas de verdad, aparta y da su folio. Desde esa misma página se consulta, se cambia y se cancela.
- **En Mesas** llegan solas con lo demás, sin preguntar por su cuenta: se aceptan, se sientan, se mudan o se cancelan, y la mesa queda apartada en el mapa hora y media antes.
- Dos personas por la misma mesa a la misma hora: sólo una la aparta; a la otra se le dice y se le propone algo parecido.
- **Apagadas de fábrica.** Además de publicarlas, el servidor necesita `CLIENTES_URL`, `CLIENTES_SECRET` y, nuevo, `RESERVAS_ABIERTAS=1`.
- **Anticipo:** apagado, y la configuración dice que todavía no hay con quién cobrar en línea. Tampoco se mandan mensajes: el cliente ve en su página qué le contestaron.
- El teléfono que escribe el cliente sirve para que el restaurante le llame. Con él no se abre ninguna reserva.
- Con el motor, el logotipo y la foto de portada todavía no salen en la página: falta dónde guardarlos.
- Pruebas nuevas: `conexion-reservas.test.mjs`, `conexion-reservas-publica.test.mjs`, `sin-comprobar.integracion.ts`.

## 30 de diciembre de 2026 · Clientes, con el motor

Con `MOTOR=1`, la pantalla Clientes de Negocio y el botón «Cliente» de Cobrar leen y guardan en el servidor. Sin él se ven igual que antes.

- **Lista**: se busca por nombre o por teléfono y llega de treinta en treinta. Cada quien con sus visitas, lo que ha dejado y lo último que pidió.
- **Ficha**: además, lo que más pide y sus últimas visitas. Los números salen de sus cuentas pagadas, menos lo devuelto y sin propina; ningún contador se guarda aparte.
- **Alta y corrección**: si el teléfono ya es de otra ficha, se dice de quién y se elige: usar la que está, unirlas o dejar las dos. Nada se une solo.
- **En la cuenta**: se pone, se cambia y se quita mientras no se cobre, y esa venta cuenta para su historia. Al juntar dos mesas, la que queda conserva al cliente.
- **Borrar**: se van el nombre, el teléfono y la nota; las ventas se quedan completas y sin nombre. Pide confirmación y lo hace la dirección.
- El teléfono completo lo ve gerencia; los demás, los últimos cuatro.
- Se pide al entrar, al volver a la pestaña y después de cada cambio. No hay consulta por reloj.
- Pruebas: `clientes.integracion.ts`, `en-la-cuenta.integracion.ts` y `conexion-clientes.test.mjs`.

## 30 de diciembre de 2026 · Juntar, probar y corregir, sin desplegar

Miguel pidió no gastar Vercel: los cambios suben a GitHub y el sitio se despliega una sola vez, cuando lo autorice. Lo de abajo, del 26 en adelante, está en el repo y todavía no en el sitio.

- **El Portal abre con las cuatro cartas de muestra.** Con las tres nuevas decía que la cuenta ya se había cerrado. Al cambiar de carta, el teléfono que ya estaba abierto también cambia.
- En la ficha del Portal las opciones largas van de dos en dos.
- **Devolver al almacén** también una pieza que se canceló, se regresó y se juntó con otra mesa.
- Pruebas nuevas: `devolver-lo-partido.integracion.ts`.

## 26 de diciembre de 2026 · Tarjetas en la terminal, cambio de billetes y nombre de la cuenta

Sólo se nota al construir con `MOTOR=1`.

- **Tarjetas en la terminal.** Al mandarla, el servidor ya sabe de qué mesa, cuánto y quién. Corte enseña en cualquier caja las que nadie ha aclarado, y quien puede cobrar firma las que no pasaron.
- **Lo que cobró cada persona** sale en el resumen del día.
- **Un billete por otros**, en lo que entra y sale de la caja, con su «Deshacer». Pide «Anotar billetes al cobrar» encendido.
- **La cuenta de una mesa lleva nombre.** Quien viene de la lista de espera ya lo trae.
- **Sentar desde la espera se deshace** mientras no hayan pedido.
- Pruebas nuevas: `conexion-cierre`, `conexion-nombre-y-espera` y `conexion-tarjeta-en-terminal`.

## 26 de diciembre de 2026 · Devolver pregunta, billetes y terminal con su interruptor

Tres decisiones de Miguel. Sólo se nota al construir con `MOTOR=1`. Sin migraciones.

- **Al devolver se pregunta siempre «¿Se puede volver a vender?»**, por cada platillo que salió del almacén. Ninguna respuesta sale puesta, y sin contestar no se devuelve. Con «Sí» vuelve lo que había salido por lo devuelto, al mismo costo; con «No» no se mueve nada. Lo que no tiene receta ni existencia no pregunta. Queda en la historia de la venta, en Registros y en los movimientos del insumo («Se devolvió»). Si se deshace la devolución, sale otra vez.
- **Billetes al cobrar:** se anotan sólo si alguien tocó un montón, o si no hubo cambio que dar. El cambio propuesto ya no se anota solo. La opción sigue en Ventas y cobro, apagada de fábrica.
- **«Cobro con terminal»**, nuevo en Ventas y cobro, apagado de fábrica. Apagado, la tarjeta se cobra de un toque. Prendido, se dice «Ya pasó» o «No pasó». Apagarlo no esconde lo que quedó por decir ni lo que está por aclarar en el corte.
- Pruebas nuevas: `devolver-al-almacen.integracion.ts`, `devolver-preguntando.test.mjs`, `cobro-con-terminal.test.mjs`.
- **Falta:** cancelar el ticket completo recién cobrado todavía no pregunta ni regresa nada al almacén.

## 26 de diciembre de 2026 · Tres cartas más para enseñar el punto de venta

La demostración ya no enseña siempre el mismo restaurante. En **Personalización** hay una sección nueva, **Carta de muestra**, con cuatro: el restaurante de brasa de siempre, que sigue siendo el de fábrica, y tres nuevas.

- **Taquería y cantina:** 83 platillos en 12 categorías.
- **Trattoria italiana:** 77 platillos en 12 categorías.
- **Mariscos y nikkei:** 78 platillos en 12 categorías, con cinco que se cobran por peso.

Todo es inventado y sin fotos todavía. Cada platillo trae descripción, precio, estación, marcas y opciones; lo que lleva alérgenos lo dice en su ficha del Portal («Contiene pescado, soya.»). Los precios no llevan IVA.

- Al cambiar, el turno de ejemplo vuelve a empezar con la carta elegida: mesas, cocina, para llevar, ventas, reportes, clientes y almacén. Los totales de ejemplo son los mismos con cualquiera.
- Si hay cuentas abiertas, avisa cuántas y pide cerrarlas o reiniciar.
- Con el motor encendido la sección no sale y las cartas no viajan en el archivo.
- Una función traduce cada carta a lo que pide `crearCarta`, para darla de alta después en un negocio de verdad.
- 29 colores de categoría nuevos, legibles en claro y en oscuro.
- **Falta:** las fotos.

## 26 de diciembre de 2026 · Datos y Aparatos, con el motor

Con `MOTOR=1`, las dos pantallas leen y guardan en el servidor. Sin él se ven igual que antes.

- **Datos**: sacar la carta, los clientes y las ventas; traer una carta de Excel viendo antes qué cambia; y dejar el negocio en ceros, que pide escribir su nombre y el PIN de quien lo hace.
- **Aparatos**: cada tableta, teléfono o computadora se cuenta solo al entrar. Desde aquí se le pone nombre y caja, se le cierra la sesión, se quita o se prueba su impresora, aunque esté en otro lado.
- La caja que le toca a un aparato es la primera que se ofrece ahí al abrir.
- El código de seis cifras para agregar un aparato sigue sólo en la demostración: falta su parte en el servidor. Tampoco se pone la impresora desde aquí; la elige la app de cada uno.
- Pruebas: `conexion-datos.test.mjs` y `conexion-aparatos.test.mjs`.

## 26 de diciembre de 2026 · El comensal pide desde su teléfono, con el motor

Sólo se nota al construir con `MOTOR=1`. El portal nace apagado y se enciende en Portal QR. Para que un teléfono entre sin el código del sitio hace falta `PORTAL_ABIERTO=1`; viene cerrado.

- **Códigos de las mesas** enseña, imprime y cambia el código que guarda el servidor. Al cambiarlo, el anterior deja de abrir.
- **El teléfono** abre la carta de ese negocio con su diseño, precios, medidas, opciones y agotados. Pide, ve cómo va, llama al mesero, pide la cuenta con su propina y califica al pagar.
- **En Mesas** sale «Quieren pedir», con lo que eligió cada persona. Se abre la mesa y se manda a la cocina de un toque, o entra solo si así se puso.
- **Las medidas** ya se eligen desde el teléfono, y se cobra la que se eligió.
- **Si un precio subió**, no sale nada hasta que el comensal lo acepta.
- **Doble toque, sin internet y recargar** no duplican el pedido.
- **El comensal ve sólo su mesa**: ni costos ni otras cuentas. Del personal, sólo el nombre de quien lo atiende.
- Pruebas nuevas: `conexion-portal`, `conexion-portal-negocio`, `medida` y `medida.integracion`.

## 25 de diciembre de 2026 · Tarjetas de cliente frecuente

Cada negocio arma su propia tarjeta y sus clientes la traen en el teléfono. **Sale apagada**: mientras no se encienda, nadie la ve ni suma nada.

- **La tarjeta** (Configuración → Cliente frecuente): **veinte diseños en cinco familias** (de la casa, México, cocina y barra, de papel y con estilo). Cada uno cuenta a su modo: papel picado que se cuelga, cartas de lotería que se voltean, el trompo que se llena, carbones que se prenden, la marea que sube, el coctel que se sirve. En el panel quedan los cuatro de su familia y «Ver los 20» abre todos en grande; en el teléfono se recorre toda la página y la tarjeta se queda arriba, a la vista. Todos se siguen personalizando: material, colores, logo, frase, letra, sello y lo que pasa al sellar. Ahí mismo se sella, se llena, se canjea y se voltea. Los colores se ajustan solos para que siempre se lea.
- **Las reglas:** por visitas o por puntos, con el ejemplo en pesos al lado y lo que cuesta en dinero. Qué cuenta y qué no, cuándo vence y quién entrega los premios. Cambiarlas no le quita nada a nadie.
- **Cómo va:** cuántos volvieron, cuánto se regaló, el registro completo y lo que conviene revisar.
- **El cliente** (hecho de nuevo): una sola pantalla que toma el carácter de su tarjeta. Su tarjeta, cuánto le falta y sus premios dibujados en una repisa. La hace con su nombre, su teléfono y un código. Para enseñarlo, la tarjeta se voltea y su reverso blanco casi llena el teléfono. El código cambia cada 30 segundos.
- El nombre del negocio se lee completo aunque sea largo, y las tarjetas aguantan hasta 20 visitas. El premio que no tiene dibujo sale servido bajo una campana o como regalo.
- **En la cartera:** cada diseño tiene su imagen a la medida de Google Wallet y de Apple Wallet, y sale la del teléfono que trae el cliente.
- **El personal** (Tarjetas): lee el código o busca por teléfono, suma la cuenta y entrega el premio. Todo se deshace.
- **Al cobrar**, si el negocio quiere: el botón «Su tarjeta» junto al ticket, y el código del ticket suma esa cuenta. Cobrar sigue siendo un toque.
- Una cuenta pagada suma una sola vez, completa aunque traiga anticipo. Si se cancela o se devuelve en Ventas, lo que sumó regresa solo; si la devolución se deshace, vuelve.

**Falta:** en la demostración todo vive en el aparato y guardar la tarjeta en Google o Apple es una muestra. Lo de verdad necesita el servidor, las cuentas de Google y Apple y quién manda los mensajes con el código.

## 25 de diciembre de 2026 · Cobrar: agregar, varias formas de pago y el cambio de propina

**Cobrar** se ve igual y hace tres cosas más.

- **Agregar:** un café o un postre sin salir de Cobrar. Entra a la cuenta al mandarlo a cocina.
- **Con varias:** mil con tarjeta y lo demás en efectivo. La cuenta sigue abierta hasta que suma completa, y el recibo dice cuánto fue con cada forma.
- **Dejarlo de propina:** si no quieren su cambio, un toque lo pasa a la propina.
- Pruebas: un archivo nuevo, `cobro-varias-formas`: dos, tres y cuatro pagos con centavos y propina, con anticipo, con la tarjeta en camino y al cancelar el ticket.
- Con `MOTOR=1`, «Con varias» se guarda como abonos de la misma cuenta y «Agregar» manda a cocina sólo lo que se agregó. Prueba nueva: `conexion-varias-formas`.
- **Falta:** probarlo con una terminal de verdad.

## 25 de diciembre de 2026 · Sin cortes, de una pantalla a otra y adentro de cada una

Pasar de una pantalla a otra, entrar a un ajuste o cambiar de opción ya no deja nada vacío ni parpadea.

- La pantalla que se va se queda a la vista hasta que la nueva está puesta, y entonces se cruzan. Entrar, regresar y brincar de sección se mueven distinto.
- La primera vez que se entra a un ajuste, su pieza en 3D ya está ahí como imagen fija, y la viva se funde encima.
- Atrás y adelante contestan igual de rápido que antes, ahora sin pasar por vacío.
- El dedo manda: al tocar o deslizar a medio cruce, el cruce se acaba en ese instante.
- En Ventas, el ticket nuevo se imprime a la altura del renglón que se tocó. En el teléfono, el renglón crece hasta ser su ticket y al volver se guarda en su lugar.
- En Ticket, el papel anterior se corta y se va mientras sale el nuevo.
- En Orden, al cambiar de categoría siempre hay platillos a la vista, y la comanda del teléfono crece desde su botón.
- En Mesas, los pisos se cruzan sin que lo demás parpadee.
- Una regla de estilo, la del color al seleccionar texto, hacía recalcular la página entera en cada cruce. Ya no.
- El color del fondo ya no brinca al cambiar de pantalla: el rato en que la página se detiene a montarla no cuenta para su fundido.
- Recién abierta, mientras el vidrio se prepara, los menús salían un cuadro enteros, se borraban y volvían a aparecer. Ahora aparecen una vez.
- Siguen las transiciones «líquida» y «gradiente», los momentos de sonido y la entrada con PIN.
- Ocho pruebas nuevas: `sentido`, `paso`, `cambia`, `ultima`, `por-llegar`, `quieta`, `tickets-paso` y `fondo-tiron`.

## 25 de diciembre de 2026 · P13, Aparatos

En **Configuración → Aparatos** están las computadoras, tabletas, teléfonos y terminales de tarjetas del negocio: cuál está en línea, quién la trae, qué caja usa y su impresora.

- **Se escoge en el riel de vidrio.** Cada uno lleva su luz: verde si está en línea, hueca si no. El que se cortó con alguien adentro va adelante. El aparato de la mesa cambia de forma hasta ser el elegido; nada aparece de golpe.
- **Agregar** son tres toques: qué es, cuál y «Listo». Una tableta o un teléfono se da de alta escaneando un código o escribiendo seis cifras. Las impresoras y las terminales salen en una lista y se tocan.
- **Se ve cómo entra:** el nuevo es de vidrio y está ladeado, porque todavía no es del negocio. Cuando contesta, el líquido cruza el tubo, lo llena, y se endereza ya con su material.
- **Probar** manda el líquido por el tubo y sale el papel. Si algo falla, el líquido se queda donde se atoró y se dice qué hacer: «Se quedó sin papel. Ponle un rollo nuevo».
- **¿Se perdió?** Se quita con autorización y nadie puede volver a entrar desde ahí. Antes dice lo que se pierde. Se puede deshacer.
- **Cada aparato lleva su caja:** al abrir el turno en él, ya viene propuesta.
- Tiene su versión ligera, de noche y en teléfono.
- Pruebas: 14 de esta pantalla; con las de los archivos que toca, 30 de 30. Tipos y armado sin error.
- **Falta:** el servidor de «Agregar», y que las apps de Windows y Android busquen impresoras; una impresora, un cajón y una terminal de verdad. Los otros cinco aparatos son de muestra.

## 26 de diciembre de 2026 · Registros

En **Registros** la dueña ve qué pasó, quién lo hizo y a qué hora. Arriba, el día dibujado por cuartos de hora; abajo, cada cosa como se diría: «Itzel abrió la mesa 16».

- **Tocar un hecho** enciende los que son de lo mismo y al lado cuenta su historia. De ahí se abre su ticket en Ventas.
- **Filtrar y buscar** por mesa, persona, platillo, folio o monto, y **bajar en Excel** lo que se está viendo.
- **Para mirar**: lo que conviene revisar primero y por qué.
- Se llega desde el menú, en Administración. Nada se borra ni se edita desde aquí, y nunca enseña un PIN.
- **Con `MOTOR=1`** enseña lo que anotó el servidor, hoy y ayer, y lo nuevo entra solo. Bajar la hoja queda anotado. Sin red se queda lo que había.
- **Clientes** sigue sólo en la demostración: falta su parte en el servidor.
- Pruebas: `registros.test.mjs` y `conexion-registros.test.mjs`.

## Conexión 7, segunda parte: lo que le faltaba a Catálogo (sólo con MOTOR=1)

- Las secciones se administran donde se leen. El nombre se corrige en su cabecera; su menú la sube, la baja o la quita; al final de la lista está «Otra sección». Todo con Deshacer.
- Quitar una sección con platillos pregunta a cuál pasan, con las palabras del servidor. Al regresarla vuelven los suyos, menos los que alguien ya movió, y dice cuáles.
- Quitar una pregunta dice antes qué platillos la usan. Se quita de todos y se puede regresar.
- «Fuera de la carta» también guarda las secciones y las preguntas quitadas.
- «Para llevar» es el tercer lugar donde se ve un platillo. Quien atiende una bolsa ve la carta de para llevar; quien atiende una mesa, la de siempre. Cada una se recuerda aparte.
- Al cambiar varios precios, el platillo con medidas dice cuántas más cambian («y 2 medidas más»).
- Dos personas a la vez no se pisan: a la segunda se le dice y ve cómo quedó. Sin conexión nada se queda pintado como guardado.
- Sin MOTOR=1 nada cambia.

## 26 de diciembre de 2026 · Avisos y Cada sonido con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor. Ningún sonido cambió.

- **A quién se avisa, la familia y el sonido de cada cosa** se guardan en el servidor y valen en todos los aparatos del negocio. El volumen, el silencio, el teclado y la vibración siguen siendo de cada aparato.
- **Se oye al instante y se guarda solo.** Dos personas pueden cambiar cosas distintas a la vez, y «Deshacer» no le regresa a nadie lo suyo.
- **Mientras nadie elija**, cada aparato suena como sonaba. La voz de quien haga el primer cambio pasa a ser la del negocio.
- **«Entra una comanda» y «Platillo listo»** ya hacen caso de la regla. Las otras cuatro se guardan; falta quien las mande.
- **Sin red** se queda como se dejó y sale al volver.
- Lo cambia gerencia.
- Prueba nueva: `conexion-avisos.test.mjs`.
- Dos personas guardando sonidos a la vez ya no se borran nada, y cada aparato avisa si otro cambió lo suyo.

## 26 de diciembre de 2026 · Personas con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **El equipo** es el del servidor, y lo que se cambia en un aparato se ve en los demás.
- **Añadir, cambiar de puesto, renombrar, dar otro PIN, dar de baja, que vuelva y deshacer.** Lo que toca a quien manda pide el PIN de quien lo hace.
- **A quien se da de baja se le cierra** en todos sus aparatos. Lo que vendió o anotó conserva su nombre, y sus mesas quedan para todos.
- **El PIN** se ve unos segundos y se tapa. No se queda en el aparato.
- **Personas es de la dueña y la administración**: al gerente de turno no se le ofrece.
- **Sin red** lo dice antes de tocar, y nada queda a medias.
- El regreso de Cajas lleva a donde lleva el de las demás pantallas.
- Prueba nueva: `conexion-personas.test.mjs`.
- Quien cambia su propio PIN sale de sus otros aparatos.

## 26 de diciembre de 2026 · Motor: lo que faltaba para cerrar el día y para editar la carta

Apagado: ninguna pantalla lo llama todavía.

- **El resumen para el dueño** se guarda solo al cerrar cada caja, y el del día al cerrar la última: venta, efectivo, tarjeta, transferencia, propinas, diferencia, lo pendiente y quién firmó. Está para leerse; no se manda a ningún lado.
- **Lo que cobró cada persona**, con su propina, sale también en el día. En el corte ya salía.
- **Corte enseña lo de la terminal:** lo que se firmó que no pasó y las tarjetas que nadie ha dicho si pasaron.
- **Las secciones de la carta** se crean, se les cambia el nombre, se ordenan y se quitan. Si tienen platillos, hay que decir a cuál pasan; se puede deshacer, y lo vendido y las comandas no cambian.
- **Quitar una pregunta** de la biblioteca de opciones dice qué platillos la usan. Lo ya pedido la conserva, y se puede regresar.
- **«Para llevar» es el tercer lugar** donde se ve un platillo, junto a Orden y la carta de la mesa. De fábrica, igual que Orden.
- **Donde sólo cobra la caja,** decir que una tarjeta no pasó también es de la caja.
- **Un billete por otros:** se anota en la caja y el total no cambia. No deja dar billetes que la caja no tiene, tampoco entre dos aparatos a la vez.
- **Deshacer haber sentado a un grupo** suelta su mesa y los regresa a su lugar en la lista, o no hace nada.
- **La cuenta de una mesa puede llevar nombre.** Nunca es obligatorio.
- Migraciones 560 (resúmenes y cambios de billetes) y 561 (secciones, opciones y para llevar); sólo agregan.
- **Pendiente:** al quitar una sección, avisar si cambia qué platillos suman en la tarjeta de cliente.

## 26 de diciembre de 2026 · El toque que se perdía al cobrar

- **«Cobrar» respondía «El total cambió» con el mismo total** cuando se tocaba antes de que llegara la cuenta, y no cobraba. Con tarjeta no decía nada. Ahora compara lo que la pantalla sí enseñó: si de verdad cambió, lo dice; si no, cobra.
- **«Empezar a cobrar» ignoraba el primer toque** si llegaba muy pronto. Ahora sólo se detiene el segundo toque de un doble toque en el mismo lugar. Éste también se arregla en la demostración.
- **Una cuenta pagada en efectivo en dos cajas** ya se puede cancelar aunque se anoten billetes.
- Prueba nueva: `un-toque.test.mjs`, y cinco en `conexion-cobro.test.mjs`.

## 26 de diciembre de 2026 · Con qué billetes pagaron y qué cambio se dio

Sólo se nota al construir con `MOTOR=1` y con «Anotar billetes al cobrar» encendido; viene apagado de fábrica.

- **El interruptor de Ventas y cobro se guarda en el servidor** y vale para todas las cajas del negocio.
- **Al cobrar en efectivo** sale la gaveta «Billetes y monedas», cerrada, con los billetes ya propuestos. Cobrar lleva los mismos toques que antes; se abre sólo para corregir.
- **Se suman antes de mandarlos.** Si no cuadran, la gaveta dice cuánto falta o sobra y que así no se anotan. Se cobra igual.
- **Cada parte** de una cuenta dividida anota los suyos, y la propina que sale del cambio va incluida.
- **Al deshacer, regresar un pago o cancelar**, también en Para llevar, los billetes se regresan. Si la caja recuerda con cuáles pagaron, propone esos mismos; si no, los que juntan esa cantidad. Se pueden corregir.
- **En Corte**, al desplegar los montones, cada uno dice cuántos quedaron de más o de menos por lo que se anotó en esa caja.
- Prueba nueva: `conexion-billetes`.

## 26 de diciembre de 2026 · Almacén y recetas con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- Qué hay, Contar, Comprar y Por pagar son los del servidor. Un negocio nuevo empieza vacío, y la primera compra da de alta lo que trae.
- Una nota pagada con efectivo sale de la caja de quien la paga, una sola vez, aunque se toque dos veces o se pierda la respuesta. Al deshacerla, el efectivo vuelve a su caja.
- Un folio del mismo proveedor que ya está anotado, o un gasto que ya se anotó, se pregunta antes de meterlo.
- Lo que se compra más caro dice cuánto subió y a qué platillos les pega.
- Contar guarda lo que hay de verdad y dice cuánto faltó. Si dos personas contaron distinto, se dice, y vale lo último.
- Lo que se tira, lo que come el equipo y lo que llega sin nota se anota con quién y cuándo, y se puede deshacer.
- Pagarle a varios proveedores son varias operaciones: si una no pasa, se dice a quién sí se le pagó.
- La receta de cada platillo se escribe en su ficha, en Negocio, con ingredientes y preparaciones del almacén. Lo que se manda a cocina baja solo.
- Dos personas en el mismo insumo, proveedor o receta no se pisan: a la segunda se le dice y ve cómo quedó.
- Sin conexión nada se queda pintado como guardado. Si entra otra persona, lo que faltaba no sale con su sesión.
- «Por acabarse» de Día lee el almacén. Se verá cuando Día se conecte.
- **De madrugada**, una nota o un pago cuentan en su día y en su mes desde que entran, también en fin de mes.
- **En el motor:** costo y vencimiento ya avisan si otra persona los cambió antes; al deshacer compras en desorden, el costo queda en el de la última que sigue en pie.
- Prueba nueva: `conexion-almacen.test.mjs`.
- **Falta:** una nota que vence a más de 60 días suma en lo que se debe, pero no sale en la lista.

## 26 de diciembre de 2026 · Catálogo (Negocio → Carta) con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- La carta que se edita es la del servidor. Nombre, descripción, precio, sección, medidas, opciones, estación, dónde se ve, agotado, quitar y volver a poner, y el orden se ven al instante y se guardan uno por uno, en fila, cada uno con su clave.
- Antes de guardar se mira cómo está el platillo en el servidor. Dos personas pueden cambiar cosas distintas del mismo platillo; si las dos cambian la misma, la segunda no pasa por encima: se dice y se ve cómo quedó.
- Lo que no se guardó no se queda pintado: regresa a como estaba y se dice por qué. Si entra otra persona, lo que faltaba no sale con su sesión ni se le avisa.
- Cambiar precios en lote pregunta primero al servidor cómo quedaría cada uno. Si alguno ya no es el que se veía, no se mueve ninguno. «Deshacer» los regresa de una vez, menos los que alguien cambió después, y dice cuáles.
- Un precio nuevo no toca las cuentas abiertas: lo que ya salió a cocina conserva el suyo.
- Lo agotado se ve en todos los aparatos, en Orden, en Negocio y en Cocina. Se puede marcar desde cualquiera de los tres.
- Las medidas (chico y grande) se escriben en la ficha, con piezas de la casa.
- La foto sólo se ve en este aparato mientras no se cierre la página, y la ficha lo dice: falta decidir dónde se guardan.
- El puesto de cocina ya puede leer la carta (nombres, opciones y precios de venta) para marcar lo agotado.
- Prueba nueva: `conexion-carta.test.mjs`.
- **Falta:** en el motor, crear, renombrar y quitar secciones, y quitar una pregunta de la biblioteca. Mientras, esos botones no salen con el motor.

## 26 de diciembre de 2026 · Ventas y el reporte con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **La lista** es la del servidor: hoy y ayer, de cuarenta en cuarenta, y lo que se cobra en otra caja sale solo. La búsqueda (folio, mesa, monto, persona, platillo o forma de pago) cubre todos los días; la caja busca sólo en los de hoy.
- **Devolver** una parte o todo, con o sin su propina. La hoja dice cuánto regresa y de qué caja sale, y es lo mismo que devuelve el servidor, al centavo. Si no lo hace alguien de gerencia, pide su PIN.
- **Deshacer** una devolución mientras su corte no se haya firmado, **corregir cómo se pagó** y decir que **la terminal ya regresó** lo de tarjeta.
- **Si se corta la red**, no se devuelve dos veces: se pregunta antes de dejar repetir. Si otra persona ya le hizo algo a esa venta, lo dice y enseña cómo quedó.
- **Si una cuenta se pagó en dos cajas abiertas**, unas piezas salen de la que alcance; si de ninguna salen completas, lo dice. Toda se devuelve en dos pasos, uno por caja.
- **Quien cuenta a ciegas** ve la lista con palabras, sin montos, hasta que dice cuánto contó. Si necesita ver el de un ticket antes, puede, y queda anotado quién lo vio.
- **Devolver tarjeta desde un aparato sin caja** dice en el corte de cuál caja sale.
- **Ventas, el corte y el reporte** dicen lo mismo. Lo que se devuelve hoy de una venta de otro día baja la venta de hoy.
- **Negocio → Reportes** sale del servidor: por día contra una semana antes, por platillo, por mesero, por forma de pago y lo que no se cobró.
- Prueba nueva: `conexion-tickets.test.mjs`.
- **Falta:** cancelar un pago de una cuenta que sigue abierta, y corregir una venta que se pagó de varias formas.

## 26 de diciembre de 2026 · Corte y Cajas con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **Entra y sale dinero**, deshacerlo, y pasar la caja de un aparato a otro. Un retiro grande pide el PIN de gerencia y dice quién autorizó.
- **Contar y cerrar:** el corte se firma una sola vez. Si se corta la red al firmar, la pantalla no lo da por cerrado: pregunta antes de dejar firmar otra vez, también si se recarga.
- **Quien cuenta a ciegas** no recibe lo que debe haber, ni con qué sacarlo, hasta que dice «Ya conté». Lo decide el servidor.
- **El corte del día** junta todas las cajas, y se reabre sólo con el PIN del dueño.
- **Propinas:** a quién se le deben, entregarlas y deshacerlo, y lo que falta por aclarar de la terminal.
- **Billetes y monedas:** si el negocio anota con qué le pagaron, sale debajo de cada montón al desplegarlos. Si lo tiene apagado, no aparece nada.
- **Configuración → Cajas:** añadir, nombrar, ordenar, quitar, con cuánto abre cada una y las reglas de caja, iguales en todos los aparatos.
- **Si la caja se reabre en otro aparato,** esta pantalla lo dice. Dos personas editando Cajas no se regresan los cambios.
- **El anticipo de una reserva** sale aparte en el corte del día, para que la venta y los cortes cuadren.
- Pruebas nuevas: `conexion-corte.test.mjs` y `conexion-cajas.test.mjs`.
- **Falta:** el resumen que se le manda al dueño al cerrar, que todavía no tiene motor.

## 26 de diciembre de 2026 · Ventas y cobro se guarda en el servidor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **Propina, formas de pago, descuentos, cómo se divide, quién cobra e IVA** se cambian en Configuración → Ventas y cobro y quedan para todas las cajas del negocio, no sólo para ese aparato.
- Lo que se toca seguido viaja en un solo envío, y sólo lo que cambió: dos personas pueden cambiar cosas distintas sin pisarse.
- **«Guardado» sale cuando el servidor contestó.** Sin red dice «No se guardó» y se puede reintentar; si se sale de la pantalla, vuelve a verse lo que de verdad hay.
- **El IVA y quién cobra piden el PIN de administración**, y lo revisa el servidor. Las cuentas ya abiertas no cambian de IVA.
- «Deshacer» regresa el último cambio, también en el servidor.
- En Cobrar, la propina que sale puesta es la que el negocio tiene en ese momento.
- Prueba nueva: `conexion-ventas`.

## 26 de diciembre de 2026 · Cobrar ya cobra con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **Cobrar una mesa o una bolsa** en efectivo, tarjeta o transferencia, con propina, en partes iguales o cada quien lo suyo, con descuento y cortesía. El total lo pone el servidor: se pide al abrir Cobrar y otra vez justo antes de recibir el dinero. Si cambió, se dice cuánto es ahora y no se cobra lo viejo.
- **Un solo cobro por cuenta**, aunque se toque dos veces, se pierda la respuesta, se recargue, entre otra persona a la mitad o dos cajas cobren la misma mesa.
- **Tarjeta:** la pantalla dice cuánto pasar y pregunta si pasó. Nada queda cobrado hasta que el servidor lo anota. «No pasó» queda firmado con quién, cuándo y cuánto; si el banco dice después que sí, ese dinero no se abona solo: sale en el corte, por aclarar.
- **Regresar un pago** de una cuenta a medias: el efectivo de esa caja, de un toque; lo demás, con motivo y PIN de gerencia. **Cancelar un cobro** completo, desde el recibo, con motivo y PIN.
- Sin caja abierta no se cobra, y se ofrece abrirla. Lo que nadie ha mandado a cocina se pregunta antes de cobrar, como siempre.
- El ticket dice lo que cobró el servidor.
- En el motor: `tarjeta-no-paso`, y un sí tardío del banco ya no entra a la cuenta.
- **Dos pestañas de la misma caja** se avisan entre ellas: si una cuenta ya tiene una tarjeta en la terminal, la otra lo dice y no manda otra. Si lo guardado en el aparato no se entiende, pide revisar la terminal.
- **Registros** ya no dice que falta un cobro cuando el segundo intento sí entró.
- Pruebas nuevas: `conexion-cobro` y, en el motor, `tarjeta-no-paso`.

## 26 de diciembre de 2026 · Con el motor, lo que llega ya no se queda esperando de más

Sólo se nota al construir con `MOTOR=1`.

- Mientras alguien toca la pantalla, lo que llega del servidor espera para no moverle nada bajo el dedo. Los menús de vidrio mandan un toque suyo al abrirse, y se contaba como un dedo todavía puesto: lo que llegaba podía tardar hasta 15 segundos. Ahora sólo cuentan los toques de verdad.
- «¿Qué se cobra?» se mantiene al día mientras está abierto: una mesa que apenas pidió ya se puede tocar.
- Piezas nuevas: `datos/dedo.ts` y `datos/menu-abierto.ts`. Prueba nueva: `conexion-menu`.
- En el motor, pasada la medianoche una nota o un gasto ya entra con la fecha del calendario. El día de trabajo sigue siendo el de ayer hasta las 5:00, y la rechazaba.
- Dos pruebas dependían del día o de cuál petición llegara antes. Ya no.

## 25 de diciembre de 2026 · Mesas, segunda parte: quién atiende de fijo, secciones, lista de espera, horario y datos del negocio

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **Quién atiende cada mesa de fijo** se guarda con el mapa y se ve en todos los aparatos. Si la caja abre una mesa sin escoger a nadie, queda a nombre de quien la tiene.
- **Cerrar una sección:** sus mesas libres dejan de ofrecerse y las que tienen gente siguen hasta que se van. El aviso dice cuáles son.
- **El mapa de siempre:** en el editor, el botón de tres puntos deja marcarlo y volver a él. Antes de cambiar el que ya estaba, pregunta. Volver se puede deshacer.
- **Lista de espera:** anotar, quitar, regresar y sentar, iguales en todos los aparatos. Los nombres no se guardan en el aparato.
- **Horario:** al reservar a mano a una hora en que el negocio no abre, pregunta «¿Reservar fuera del horario?».
- **El negocio y Ticket:** nombre, dirección, teléfono, mensaje final y ancho del rollo son de todo el negocio. Sin conexión lo dice, y se manda solo al volver.
- **Por puesto:** el gerente de turno cierra secciones; los datos del negocio, el rollo y el mapa los cambia la dirección, y la pantalla lo dice antes de escribir.
- **Si cambia la persona** antes de que conteste el servidor, ni el aviso ni el «no» de la anterior le llegan a la siguiente.
- Pruebas nuevas: `conexion-mesas-2.test.mjs` y `conexion-negocio.test.mjs`.
- **Falta:** decidir dónde se guardan las imágenes. Mientras, el logo se queda en cada aparato, igual que el RFC, el correo y el horario escrito para el ticket.

## 25 de diciembre de 2026 · Motor: lo que faltaba para Mesas, Orden y Cocina

Todo apagado: la pantalla publicada no lo llama.

- **Quién atiende cada mesa de fijo** se guarda con el mapa. Si la abre la caja o la gerencia, queda a su nombre; si la abre alguien del piso, es suya.
- **Una sección se cierra completa** y se abre igual. Cerrada no recibe gente nueva; quien ya estaba, sigue. Puede el gerente de turno; el mapa sigue siendo de la dirección.
- **El mapa de siempre:** el negocio marca uno y vuelve a él sin perder ninguna cuenta.
- **El horario del negocio es uno solo,** el mismo de las reservas en línea. Fuera de él, quien reserva a mano lo confirma.
- **Una comanda con algo agotado no sale:** se dice qué se acabó y no se manda nada. En para llevar, si ya entró dinero, la venta se guarda.
- **Los datos del negocio** (nombre, dirección, teléfono, mensaje y tamaño del ticket) ya tienen dónde guardarse. El logo espera a decidir dónde van las imágenes.
- Migraciones 558 (secciones cerradas) y 559 (mapa de siempre); sólo agregan.

## 25 de diciembre de 2026 · Billetes al cobrar

Apagado de fábrica: mientras el negocio no lo encienda, cobrar es igual que siempre, no se pide ni se guarda nada. Migración 556. Aquí van sólo las reglas que quedan.

**Se enciende por negocio**, en «Ventas y cobro»: `anotarBilletes`. Lo cambia la dirección, sin PIN: no mueve dinero.

**Encendido, siempre se puede no decir**
- Al cobrar en efectivo se puede anotar con qué billetes pagaron y qué se dio de cambio. Sin anotar se cobra igual, y esa venta cuenta como «sin anotar».
- Si se anota, lo que dieron suma lo recibido y lo que se dio suma el cambio. Si no, no se cobra y se dice cuál de los dos no suma. Los centavos que nadie puede dar no cuentan: de $3.67 se dan $3.50.
- Lo mismo al abrir la caja con su fondo, al sacar o meter dinero, y al devolver una venta, cancelar un cobro o quitar un pago.
- Con el ajuste apagado, lo que mande un aparato que no se ha enterado no se revisa, no se guarda y no queda en el registro.

**En el corte**
- `corte.billetes` dice de cada denominación cuántas debería haber y cuántas se contaron. Sale sólo de lo anotado.
- **No cambia lo que debe haber.** El efectivo esperado es el de siempre; esto dice en qué piezas. Lo anotado, lo que quedó sin anotar y los centavos sueltos suman justo ese esperado.
- Dice cuánto quedó sin anotar y de qué: fondo, propina que se guardó en el cajón, cobros, movimientos y devoluciones.
- Una denominación puede ir en negativo: se dieron de cambio las que ya estaban y nadie anotó.
- Lo contado sale nulo si no se sabe: se contó de un jalón, o las monedas juntas. No se inventa.
- Si nadie anotó nada, no hay nada que decir: va nulo.
- A quien cuenta a ciegas no le llega hasta que dice cuánto contó, igual que lo demás del corte.

**Lo que cambia después**
- Deshacer un movimiento o una devolución deja los billetes como estaban.
- Si se corrige un pago (otra forma de pago u otra propina), lo que se anotó ya no vale y cuenta como sin anotar.
- Si el ajuste se apaga a medio turno, lo ya anotado se queda.

**Se guarda** en una columna nueva, `billetes`, en `pagos`, `movimientos_caja`, `devoluciones` y `sesiones_caja`. El motor anterior no la lee, y el respaldo de dejar en ceros se la lleva.

**De paso:** Cocina ya dice «1 comanda en curso».

## 25 de diciembre de 2026 · Mesas, Orden y Cocina ya trabajan juntas con el motor

Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **Cada comanda es una sola**, desde que se toca «Enviar» hasta que se sirve: aparece y suena una vez en cada aparato, aunque el mesero la mande desde Orden y Cocina la reciba por su lado.
- **Lo que se toca en Cocina se ve al instante en la comanda de la mesa** si es el mismo aparato, y en la siguiente vuelta en los demás. Al mandar, Cocina se pone al día sin esperar.
- Las comandas se piden **una vez por vuelta**, no dos. A quien no le toca ver Cocina, sus mesas le siguen diciendo en qué va cada una.
- **«Deshacer» al cancelar algo ya enviado:** regresa a la cuenta y a Cocina, con el descuento que se hubiera llevado. Quitar algo sin mandar o quitar una cortesía también regresa el descuento que se fue con eso.
- Si la mesa se cambia de lugar, su comanda va con ella y no vuelve a sonar. Lo que quedó en el fuego de una mesa ya cobrada no se le pone a quienes se sientan después.
- Incluye los arreglos de la revisión de Mesas y Orden.
- Prueba nueva: `conexion-juntas`.

## 25 de diciembre de 2026 · Cocina ya se guarda en el servidor

Cuarta de las entregas que unen las pantallas con el motor. Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- Las comandas llegan solas cada 5 segundos. Mientras nada cambie, la pantalla sólo manda su huella y el servidor contesta «igual». Quien atiende también las recibe, y si a Cocina le falla algo, sus mesas siguen llegando.
- Empezar, terminar una pieza, sacar, servir y regresar se ven al instante y se guardan en el aparato antes de mandarse, con su clave y con la hora del servidor en que se tocaron. Sin red se sigue marcando: al volver va todo en orden y una sola vez. De lo tocado, en el aparato sólo quedan ids y horas. Al recargar sin red se siguen leyendo las alergias y las notas; de quién es una bolsa llega con la respuesta.
- Lo mismo de varias mesas va en un solo envío. Si una no se pudo, se dice cuál y por qué, y se ve como estaba. Si otro aparato ya la llevaba más adelante, se dice y no se regresa.
- Una ficha es un pedido: junta lo de una mesa y una ronda aunque lo preparen varias estaciones. Al terminar su última pieza se queda unos segundos, con «Deshacer», y sale sola.
- Viendo por estación, cada una mueve sólo lo suyo. Que un papel esté a la vista no lo empieza, porque lo empezado no vuelve al almacén si lo cancelan: empieza al terminar algo de él o con «Empezar».
- Lo cancelado se queda tachado con quién lo quitó hasta que lo tocan, aunque lo demás ya haya salido. Lo cobrado que sigue en el fuego no desaparece; al terminarse queda servido.
- Las estaciones, qué prepara cada una, los minutos y «Por estación» (apagado de fábrica) son del negocio y se guardan en el motor. Si otra persona cambió lo mismo, se dice. La voz sigue siendo de cada aparato.
- Regresar un platillo cancelado y un descuento ya saben pedirse al motor (comandos/regresar.ts); los usa Orden.
- **Falta:** conectar el teléfono de una estación; va el día de encender.

## 25 de diciembre de 2026 · Orden y Para llevar ya se guardan en el servidor

Tercera de las entregas que unen las pantallas con el motor. Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- **La carta llega del servidor** con sus precios, medidas, peso, opciones y lo agotado, y se pone al día sola. El precio lo pone siempre él; la pantalla lo enseña y da lo mismo, al centavo.
- **La orden se anota al tocar y se guarda sola, en orden.** Sin conexión se sigue tomando y lo dice una vez; al volver sale todo, sin repetir nada. Dos aparatos pueden llevar la misma cuenta.
- **A cocina** sale una comanda aunque se toque dos veces. Si algo se acabó a media orden, dice cuál y no manda nada hasta que se quite.
- **Cancelar lo enviado, cortesía y descuento** los autoriza el servidor con el PIN de gerencia.
- **Para llevar:** abrir, corregir, pedir, seguir en cocina, cancelar y entregar. Sin cobrar no se entrega. El nombre y el teléfono no se quedan en el aparato.
- **Desde el teléfono del cliente**, lo que juntó antes de que cambiara la carta (ahora hay que elegirle algo, o se cobra por peso) ya no sale así: lo dice y lo demás sí se pide.
- **Merma:** lo que se vende por peso se anota en gramos, no como un kilo entero.
- Pruebas nuevas: `conexion-orden`, `conexion-llevar` y `conexion-orden-traduce`.
- **Falta:** cobrar y devolver (entrega 5), y agregar aparte lo que pide el cliente desde su teléfono.

## 25 de diciembre de 2026 · Las mesas y su mapa ya se pueden guardar en el servidor

Segunda de las entregas que unen las pantallas con el motor. Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- Con el servidor encendido: abrir, liberar, limpiar, cambiar de mesa, pasar a otra persona, unir y separar (también arrastrando), atender a quien llama, pedir y llevar la cuenta, reservar, mover y sentar una reserva del salón, y sacar una mesa de servicio.
- Si dos personas abren la misma mesa, gana una y a la otra se le dice quién la abrió. Lo que hace un aparato se ve en los demás en unos segundos, sin mover lo que alguien está tocando.
- El mapa se guarda en el servidor con cada cambio. Si dos lo editan a la vez, quedan los dos cambios si caben juntos; si no, se queda lo que ya estaba guardado y se dice. Sin red dice «No se guardó» y se manda solo al volver.
- Las mesas que venían del sistema anterior se ven donde estaban; se acomodan en el mapa nuevo con el primer cambio.
- En el motor: abrir una mesa a nombre de otra persona, deshacer un cambio de mesa y decir quién tiene la que ya está abierta.
- Pruebas nuevas: `conexion-mesas.test.mjs` y `mapa-del-motor.test.mjs` (pantalla), y tres en `mesas.integracion.ts` (motor, contra la base).
- **Falta:** la lista de espera y las reservas en línea. Quién atiende cada mesa de fijo y cerrar una sección todavía no se guardan en el servidor.

## 25 de diciembre de 2026 · Lo devuelto, la tarjeta de cliente y tres reglas chicas

Todo apagado: la pantalla publicada no lo llama. Migración 557. Aquí van sólo las reglas que quedan.

**Vender, cortar y reportar dicen lo mismo**
- Un día vendió lo que se cobró ese día menos lo que se regresó ese día, aunque lo regresado sea de una venta de antes.
- `ventas` trae aparte lo regresado ese día (`regresadoEseDia`). Lo cobrado menos eso es la venta del corte y del reporte. Lo que cada venta de la lista tiene devuelto sigue diciéndose igual.
- Buscando, con filtro o de todos los días no se dice: ahí no hay un día completo que cuadrar.

**Lo que se regresa sin ninguna caja abierta**
- Sólo puede ser por la terminal o el banco. Sale una vez, en el primer corte que se cierra después en esa sucursal, sin importar de cuál caja, marcado (`sinCaja`) y sin tocar el efectivo. Es la regla de lo que se queda de quien no llegó a su reserva.
- Mientras nadie corta, se ve en las cajas abiertas. Se puede deshacer, también otro día, y entonces no sale en ninguno.
- Ya firmado ese corte, no se deshace: se cobra otra vez. Reabrir la caja no lo suelta.
- Esto cambia la regla del lote-1, que sólo dejaba deshacerla el mismo día.

**La tarjeta de cliente frecuente, al devolver**
- La visita se quita si lo que queda cobrado ya no llega al mínimo; sin mínimo, si se devolvió todo.
- Quedan los puntos que daría lo que queda cobrado, con la regla de ese día. Las secciones que el negocio dejó fuera se reparten parejo.
- Deshacer la devolución regresa lo mismo que quitó, una sola vez, a la misma tarjeta, con la regla y el día en que se sumó.
- No regresa lo que quitó una persona, ni lo de un cobro cancelado que ya se volvió a cobrar. Lo que ya venció no se mueve.
- La tarjeta nunca detiene una devolución, ni apagada ni borrada.
- El cliente y gerencia lo ven como puntos que se regresaron, con cuántos.

**Unir mesas**
- Si la mesa que se junta dejó anticipo, se pregunta antes aunque no haya pedido. Con el sí, el anticipo pasa a la cuenta que queda. Es la misma pregunta que cuando las dos ya pidieron.

**Dar de baja**
- A gerencia, administración u otra dueña, con el PIN de quien lo hace, igual que cambiarles el puesto. A los demás, sin PIN.

**La lista de espera en los registros**
- Dice que se anotó, se sentó o se quitó a un grupo y cuántos son. El nombre no se guarda en el registro ni sale en el archivo.

## 25 de diciembre de 2026 · La voz de Cocina se queda encendida

Si nadie había cambiado las estaciones, encender la voz o los avisos de Cocina se perdía al recargar. Ya se queda como se dejó, en cada aparato. Prueba nueva en `estaciones`.

## 25 de diciembre de 2026 · Motor de personas, aparatos, datos, avisos y registros, apagado

Todo apagado: la pantalla publicada no lo llama. Migraciones 553 y 554. Lo de «el viejo» está leído en su código. Donde la pantalla ya existe, manda su regla.

### Personas y permisos

**Añadir a alguien**
- El viejo: un formulario con nombre, puesto, teléfono, color y estación. El PIN lo inventa quien lo llena, y es opcional.
- Le falla: alguien puede quedar en la lista sin poder entrar.
- Aquí: nombre y puesto. El PIN lo pone el servidor, libre y que no se adivine, y se enseña una vez. También se puede escribir uno.

**Cambiarle algo a alguien**
- El viejo: guarda la ficha completa. Al cambiar el puesto cierra lo que esa persona tenga abierto.
- Le falla: si dos la abren, la segunda pisa lo de la primera.
- Aquí: el nombre, el puesto y el PIN se cambian cada uno por su lado. Lo de cerrar lo abierto se conserva. Dar o quitar un puesto que manda pide el PIN de quien lo hace.

**Ver un PIN olvidado**
- El viejo: la dueña, uno por uno, con su PIN cada vez, y queda anotado.
- Aquí: igual, con la misma clase de copia cifrada, y también administración, de quien puede cambiar. Es la regla de la pantalla.

**Darse de baja**
- El viejo: cierra lo que tenga abierto y suelta sus mesas asignadas.
- Le falla: no revisa si tiene una caja abierta, y esa caja se queda sin quien la corte.
- Aquí: primero su corte. Lo que ya vendió sigue siendo suyo. Al regresar recibe un PIN nuevo.

**Equivocarse**
- El viejo: hay que volver a poner a mano lo de antes.
- Aquí: el último cambio se deshace durante una hora, sólo por quien lo hizo. Lo que llevó PIN se vuelve a cambiar con PIN.

### Aparatos

**Saber qué aparato es cuál**
- El viejo: enseña los que alguna vez abrieron una caja, con su nombre y si la tienen abierta. Se les cambia el nombre.
- Le falla: no salen los teléfonos ni la tableta de cocina, y no dice quién lo está usando, si está prendido ni si tiene impresora.
- Aquí: salen todos. Cada uno cuenta de sí mismo qué es, qué tiene conectado y cuánto le falta por mandar. Se ve quién está en él.

**A qué caja le toca**
- El viejo: la caja ya es un lugar aparte del aparato, y se escoge al abrirla.
- Le falla: hay que acordarse de cuál es la de cada quien.
- Aquí: a cada aparato se le asigna la suya, y es la que abre si no se escoge otra. Si está abierta en otro aparato, lo dice y no la mueve.

**Se quedó abierto o se perdió**
- El viejo: no se puede cerrar desde otro aparato. La única forma es cambiarle el puesto o dar de baja a la persona.
- Aquí: se cierra desde la lista, y en su siguiente toque pide PIN. Si se perdió, se olvida: lleva el PIN de quien lo hace, y lo que se hizo desde él lo sigue diciendo.

**Probar la impresora de otro**
- El viejo: se prueba parado frente a ella.
- Aquí: se pide desde la lista y el otro aparato contesta. Si en 20 segundos no contestó, se dice. Abrirle el cajón a otro lleva PIN de gerencia siempre.

### Datos

**Sacar a Excel**
- El viejo: saca seis registros por fechas (cortes, ventas, propinas, compras, movimientos y gastos), hasta 5,000 renglones; si hay más, entrega los primeros y avisa que está cortado.
- Le falla: no saca la carta ni los clientes juntos con las ventas.
- Aquí: carta, clientes y ventas, una venta por renglón, hasta 20,000. Si son más lo dice, y no entrega una lista a medias. Queda anotado quién sacó qué.

**Traer la carta**
- El viejo: en un restaurante no se puede; se captura platillo por platillo.
- Aquí: se manda sólo lo nuevo y lo que cambia de precio. El servidor lo vuelve a comparar al guardar; entra todo o nada, y se deshace. Lo que no viene en el archivo no se toca.

**Dejar en ceros después de las pruebas**
- El viejo: lo corre Morphiq con un guion, en varios pasos: borrar lo vendido, y luego regresar los folios. Marca aparte el día en que el negocio ya opera de verdad.
- Le falla: son varios pasos, no guarda lo que había y alguien tiene que acordarse de marcar el día.
- Aquí: la dueña, con su PIN y el nombre del negocio, en un solo paso. Primero se guarda todo; si no se pudo guardar, no se borra nada. Lo que gastaron esas ventas regresa al inventario. El
  primer corte después lo marca solo, y ya no se puede otra vez. Si en las pruebas se usaron tarjetas de cliente o reservas en línea, contesta que no y no borra nada.

### Avisos y sonido

**Avisos y sonido (P11)**
- El viejo: deja escoger el sonido del teclado y si suena el teléfono del cliente.
- Le falla: no se puede escoger qué suena en cada momento, ni a quién le toca cada aviso.
- Aquí: el negocio guarda a quién le toca cada aviso, cuándo sube a gerencia y qué suena. Si el teléfono del cliente ya sonaba, sigue sonando. Todavía nadie usa la regla para avisar: es otra pieza.

### Registros

**Ver qué pasó (`registros`)**
- El viejo: una lista de la auditoría tal como se guarda: el nombre técnico de la acción, su fecha y un botón para ver los datos crudos.
- Le falla: nadie del restaurante la entiende, y para saber qué pasó con una mesa hay que juntar renglones a mano.
- Aquí: cada hecho se dice en una frase, con quién, quién autorizó, desde qué aparato y cuánto dinero movió. De una acción sólo sale lo que su frase dice; lo demás de lo
  guardado nunca viaja. Lo que se deshizo se une con lo que lo deshizo. Se sigue el hilo de una cuenta, una caja, una compra, un insumo, una persona o un aparato.

**Lo que conviene mirar (`ojo`)**
- El viejo: hay que saber qué buscar.
- Le falla: lo que conviene revisar se pierde entre lo normal.
- Aquí: se marca lo cancelado ya preparado o después de impresa la cuenta, el cobro cancelado, el descuento que pidió PIN, el corte que no cuadró, el cajón abierto sin cobrar, el papel
  que no salió, la terminal que cobró sin que entrara la venta y varios PIN malos seguidos. Dice qué pasó; no acusa a nadie.

**Quién lo ve**
- El viejo: quien tenga el permiso ve todo el negocio.
- Le falla: sale más de lo que cada puesto necesita para trabajar.
- Aquí: gerencia ve su sucursal. La caja, sólo lo de su caja de hoy, y nunca cuánto faltó o sobró. Los demás puestos no entran.

**Sacarlo a una hoja (`exportar-registros`)**
- El viejo: un archivo con las mismas columnas técnicas.
- Le falla: no queda dicho quién se lo llevó.
- Aquí: un día por petición, hasta 31, y queda anotado quién lo sacó y de qué días. La hoja la arma la pantalla.

**Abrir el cajón sin cobrar (`abrir-cajon`) y los papeles (`anotar-impresion`)**
- El viejo: el cajón pide su motivo; un papel que no sale no queda en ningún lado.
- Le falla: si la impresora falló, sólo lo sabe quien estaba ahí.
- Aquí: el cajón se anota antes de abrirse, con caja abierta y motivo. El papel se anota al intentarlo, salga o no, también sin red: dice cuándo pasó y cuándo llegó.

#### Cómo quedó
- Las tarjetas de cliente y las reservas en línea también se cuentan, sin decir nunca de quién son.
- Sin migración: todo sale de `auditoria`, que ya existe. No se escribe ni se cambia nada de lo ya anotado.
- Cada acción nueva tiene que decir cómo se cuenta (`FRASES`) o por qué no (`NO_SE_CUENTAN`): si falta, una prueba falla.
- Lo que anotó el motor viejo con los mismos nombres se cuenta con lo que trae. Lo que sólo él hace no sale.
- Salir ya queda anotado (`sesion.salir`); antes sólo entrar.

#### Cuánto tarda
Medido en local el 24-12 con 500 mil hechos guardados, la máquina cargada:

| Qué | Tiempo |
|---|---|
| Hoy, la primera vez y la segunda | 146 ms y 32 ms |
| Ayer; hace 300 días | 48 ms; 43 ms |
| Buscar «mesa 40»; una persona; lo de la caja | 40 ms; 31 ms; 38 ms |
| Sacar un día a la hoja (417 hechos, 214 KB) | 54 ms |

La sucursal que no tiene nada tardaba 1.9 s en buscar su día más cercano, porque leía el negocio entero. Ahora busca hasta 60 días por lado; con eso **no se volvió a medir**.

### Lo que arregló su revisión
- Un negocio con más de 30 días desde su primer corte ya no se puede dejar en ceros, aunque nadie lo haya marcado. Si era de pruebas, se quita a propósito.
- Cerrar un aparato cierra también las sesiones abiertas antes de este cambio.

### Falta
- Dar de baja a quien manda debe pedir PIN, como cambiarle el puesto.
- En los registros, la lista de espera se cuenta sin el nombre.
- «Dejar en ceros» es de todo el negocio, con todas sus sucursales: la pantalla tiene que decirlo.

## 25 de diciembre de 2026 · Motor de ventas, lista de espera y cocina con estaciones, apagado

Todo apagado. Migraciones 515 a 518, 550 y 551. Las reglas son las de la pantalla publicada.

### Ventas

**La lista y la búsqueda (`ventas`)**
- El viejo: trae las últimas 200 y busca ahí adentro, por folio o cajero.
- Le falla: la de hace un mes «no existe»; por mesa, platillo o monto no se encuentra.
- Aquí: busca el servidor en todo el historial, con lo que la gente recuerda. De dos mesas unidas dice las dos, primero la de la cuenta, también ya cobrada.

**La venta entera (`venta`)**
- El viejo: el ticket por un lado, las devoluciones por otro, y las correcciones en ninguno.
- Le falla: no se sabe por qué un ticket dice una cosa y el corte otra.
- Aquí: una sola lectura con el ticket, cuánto le queda por devolver, por dónde, de cuál caja y todo lo que le ha pasado con quién y quién autorizó.

**Devolver (`devolver-venta`)**
- El viejo: cancelar el cobro es todo o nada; hay una devolución por renglón que no dice de cuál pago sale.
- Le falla: por un refresco mal cobrado se cancela la cuenta y se cobra otra vez, y de lo devuelto por renglón no se sabe qué queda de cada pago. Una venta con algo así no se
  devuelve desde aquí: se dice y se termina allá.
- Aquí: por platillo y por pieza, con su descuento y su IVA repartidos al centavo; sale por donde entró; la propina aparte. El corte ya firmado no se mueve. Lo de tarjeta se regresa aunque no haya caja abierta; el
  efectivo sale de una caja de hoy que lo tenga. Si la pagó en parte su anticipo, eso sale al último y lo resuelve gerencia.

**Deshacer una devolución (`deshacer-operacion`)**
- El viejo: no se puede.
- Le falla: hay que cobrar otra vez, con otro folio.
- Aquí: dos minutos sin PIN para quien la hizo; después con gerencia, mientras nadie haya firmado un corte con ella ni la haya hecho en la terminal. Lo que se regresó sin caja abierta, sólo el mismo día. Lo que se hizo y quién lo
  deshizo se quedan escritos.

**La terminal (`terminal-regresada`)**
- El viejo: da por hecho que la tarjeta se regresó.
- Le falla: nadie sabe si de verdad se hizo.
- Aquí: queda «falta» hasta que la caja dice que ya, con quién y cuándo. Si se marcó por error, se quita la marca. El sistema no mueve dinero de tarjetas.

**Corregir el pago (`corregir-pago`)**
- El viejo: no se puede; se cancela y se cobra de nuevo.
- Le falla: el corte sale con ventas de más.
- Aquí: se cambia en su sitio mientras su caja siga abierta, y queda escrito cómo estaba. El total no se toca.

#### Cómo quedó guardado
- `devoluciones.pago_id` sigue diciendo «este pago se devolvió entero». Lo que se regresa en parte lleva `de_pago_id`: así todo lo que ya lee devoluciones no cambia.
- `en_parte`: la venta siguió cobrada, y el corte no la cuenta como cancelada.
- La propina regresada primero es la que no se le había entregado al equipo; si ya la tenían, la pone el negocio. La de cocina baja en la misma proporción.
- Al deshacer se borran las filas de `devoluciones` y sus renglones. En `operaciones` y en la auditoría queda todo; de ahí no se borra nada.
- Devolver no regresa nada al inventario: la pantalla no lo pregunta. Queda escrito qué se podía guardar.
- Las visitas o puntos de una venta devuelta completa se quitan de su tarjeta, igual que al cancelar el cobro. Lo parcial está por decidirse, en una sola función: `ventas/su-tarjeta.ts`.
- `mandar-ticket` no se hizo: la pantalla ya manda el ticket escrito.

### Mesas y negocio

**Lista de espera**
- El viejo: pide teléfono y calcula cuánto falta. Tiene tres pasos: registrar, avisar y sentar.
- Le falla: pide un dato personal que la pantalla nueva no usa, y al que se marcó como ido por error hay que anotarlo otra vez, al final.
- Aquí: nombre y cuántos son. Al sentarlos se abre la mesa a su nombre en el mismo paso, o no pasa nada. Si la mesa la reservaron en línea, se dice antes. Quitar y sentar se deshacen y conservan su hora. Se vacía sola al cambiar el día.

**Unir mesas y sacar una (`unir-mesas`, `sacar-del-grupo`)**
- El viejo: junta dos cuentas sin preguntar, une mesas vacías y separar deshace todo el grupo.
- Le falla: dos cuentas quedan en una por un toque de más, y para quitar una mesa hay que separar y volver a unir las demás.
- Aquí, igual que en la pantalla: dos vacías no se unen, primero se abre una. Si las dos ya pidieron, contesta cuál queda y cuál se suma, y espera a que alguien diga que sí. Sacar una deja
  libre sólo ésa.

**Reporte entre dos fechas (`reporte`)**
- El viejo: el tablero suma ventas y gastos de hoy, la semana, el mes o el año.
- Le falla: no deja escoger dos fechas, y no reparte la misma venta por platillo, mesero y forma de pago.
- Aquí: días, platillos, meseros y formas de pago salen de las mismas ventas y suman lo mismo. Lo devuelto se resta el día en que se devolvió, igual que en el corte. Lo que no se cobró va
  aparte, con su motivo.

**Por atender**
- El viejo: avisa cuando un insumo baja de su mínimo.
- Le falla: el mínimo lo puso alguien una vez y no sabe si hoy se vende más.
- Aquí: avisa de lo que no llega a mañana, según lo que se ha gastado cada día.

### Cocina

**La pantalla de cocina (`cocina`)**
- El viejo: lee toda la cocina cada pocos segundos, cambie algo o no; lo cancelado sólo desaparece.
- Le falla: se sigue preparando lo que ya se canceló, y nadie sabe quién lo quitó.
- Aquí: con su `huella`, si nada cambió contesta casi nada. Lo cancelado se queda tachado, con quién lo quitó, hasta que la cocina diga «enterado».

**Mover platillos (`mover-platillos`)**
- El viejo: uno por uno, y si dos tocan el mismo gana el último.
- Le falla: el mismo platillo sale en dos rondas en dos pantallas y hay que tocarlo dos veces.
- Aquí: varias cuentas en un toque; cada cuenta, todo o nada, y dice cuál no se pudo. Sin red guarda la hora en que de verdad pasó.

**Las estaciones (`ajustes-de-cocina`, `fijar-cocina`)**
- El viejo: se llenan en un formulario, y a cuál va cada parte de la carta se elige en otra pantalla.
- Le falla: al quitar una, lo suyo se queda sin estación y no sale en ninguna pantalla.
- Aquí: quitarla pasa sus partes de la carta a la general en la misma operación, y deshacerlo la regresa igual. Viaja sólo lo que se tocó: dos personas no se pisan. También guarda si se ve por estación.

**El teléfono de una estación (`conectar-telefono`, y tres rutas sin PIN)**
- El viejo: no lo tiene; para otra pantalla hay que entrar con el PIN de alguien.
- Le falla: hay que darle un puesto y un PIN a un teléfono que sólo mira la barra.
- Aquí: un código de un solo uso que vence en cinco minutos. Ese teléfono sólo ve su estación, no sirve ni cobra, y se apaga solo al acabar el día o cuando alguien lo desconecta.

**Regresar un renglón cancelado (`regresar-renglon`, `regresar-descuento`)**
- El viejo: no se puede; se vuelve a pedir.
- Le falla: sale otra comanda, la cocina lo prepara dos veces y el descuento autorizado se pierde.
- Aquí: diez minutos para arrepentirse. Vuelve a cobrarse, regresa a la cocina en donde iba y recupera el descuento que su cancelación se llevó.

### Lo que arregló su revisión
- El teléfono de una estación ya no recibe precios, tampoco los de las opciones, y mirar tiene su tope.
- En el Reporte, los platillos de un día pasado ya no cambian cuando hoy se cancela el resto de esa cuenta.
- Con el IVA aparte, un platillo devuelto queda en cero, no en negativo.

### Falta
- Que Ventas diga aparte lo devuelto ese día, como Corte y Reporte.
- Que lo regresado sin caja abierta salga en el siguiente corte de esa sucursal, marcado y sin tocar el efectivo.
- Preguntar antes de unir la mesa de quien dejó anticipo.

## 25 de diciembre de 2026 · Una hora adelantada ya no borra sesiones de clientes

Al pedir un código se quitan los teléfonos vencidos. Lo vencido se medía sólo con la hora del servidor; ahora también tiene que estar vencido según la base, que es la misma para todos.

- Salió en la pasada completa: una prueba con la fecha en 2027 le borraba la sesión a otra que corría al mismo tiempo.
- Prueba nueva en `publico/telefono.integracion.ts`: lo vigente se queda y lo vencido sí se borra.

## 25 de diciembre de 2026 · El fondo de caja se lee con sus centavos

Con un fondo de $1,500.50, la cifra grande decía «$1,500.5» y su botón «$1,501». Se guardaba bien; sólo se leía mal.

- Abrir caja, Cajas y Corte dicen «$1,500.50». Las cantidades cerradas siguen igual: «$1,500».
- Prueba nueva en `cajas-en-pantalla`.

## 25 de diciembre de 2026 · Quien abre por primera vez ya no espera 11 segundos

Con un navegador nuevo, Mesas y Día tardaban 11 segundos en verse. Casi todo era una sola espera: la tarjeta de video compila el vidrio la primera vez, y la página se detenía hasta que acabara.

- La pantalla sale con el cristal de la versión ligera y se usa de inmediato. Se ve a los 2.5 a 2.9 segundos, en computadora y en 390.
- El vidrio vivo llega cuando está listo, entre los 10 y 13 segundos, y se funde en su lugar.
- El cristal se copia un momento antes de que el vidrio dibuje. Copiado en ese instante, faltaba dos o tres cuadros y parpadeaba.
- La segunda vez ya está compilado y se ve final desde que aparece, como antes.

Queda un tirón de hasta medio segundo al llegar, una sola vez por navegador. La entrada con PIN no se tocó. Prueba nueva: `primera-carga`.

## 25 de diciembre de 2026 · Abrir la caja ya se puede guardar en el servidor

Primera de las entregas que unen las pantallas con el motor. Sólo se nota al construir con `MOTOR=1`; lo publicado sigue igual y no le habla al servidor.

- Con el servidor encendido se entra con PIN, se abre la caja con el monto fijo de cada una, y la caja abierta se ve al recargar y en los demás aparatos.
- Si la conexión falla a la mitad, la pantalla dice si no se pudo o si no se sabe; en ese caso pregunta antes de ofrecer repetir. Tocar dos veces no abre dos cajas.
- Las demás acciones ya tienen su lugar, un archivo por tema en `site/datos/comandos/`, y mientras no se conecten contestan que falta conectarlas.
- Quien lleva la caja ve en cualquier aparato con cuánto abrió cada una.
- Pruebas nuevas: `conexion-caja.test.mjs` (pantalla) e `intento.integracion.ts` (motor, contra la base).
- **Falta:** conectar mesas, orden, cocina, cobro y corte.

## 25 de diciembre de 2026 · Motor: reservas en línea con su anticipo, apagado

El servidor ya sabe recibir reservas, ponerles mesa, cobrarles un anticipo y meterlo a su cuenta. **Nace apagado, no hay página abierta, no se manda ningún mensaje y no se cobra nada: falta contratar con quién.**

- **Una mesa, una reserva.** Si dos la quieren al mismo tiempo, gana una y a la otra se le dice qué hay.
- **El restaurante decide:** qué días, cuántos lugares, si contesta cada una o entran solas, y si pide anticipo o garantía.
- **Un pago se confirma sólo cuando avisa el proveedor,** una vez y por el monto que puso el servidor.
- **El anticipo entra a la cuenta al sentarlos.** Si sobra, no se regresa solo: gerencia dice qué se hizo.
- **Cancelar tarde no cuesta,** salvo que el negocio lo elija y se avise al reservar.
- **Con dinero dentro, nada se queda en el aire:** un cambio que necesite respuesta se arregla hablando, y lo vencido ya pagado lo ve gerencia para devolverlo.
- **Devolver dinero pide PIN de gerencia.**
- **Abierto 24 horas también se cuida la mesa,** aunque una reserva se alargue hasta el día siguiente.
- **La dueña, si es la única de gerencia, suma y canjea en su tarjeta con su PIN,** y queda anotado.
- **Lo que se queda de quien no llegó sale en un solo corte,** el primero que se cierra después, sin sumarse al efectivo.
- **Quien pagó y nadie dijo si llegó sale por revisar** desde el día siguiente, hasta que alguien lo marque.
- **Con las mesas juntas no se levanta una reserva:** primero se separan, y entonces sale con su anticipo.
- **Bloquear a alguien vale en todo el negocio;** su nombre sólo se ve en la sucursal donde se bloqueó.
- **Migraciones 532 a 534.** Sólo agregan.

## 25 de diciembre de 2026 · El primer toque ya no se atora

Con el navegador recién abierto, el primer toque se quedaba parado. Eran cinco esperas distintas, y ninguna era de dibujar.

- El vidrio leía su propia foto para saber si algo cambió a su alrededor, y la pantalla se detenía hasta que la tarjeta de video acababa. Ahora le pregunta a la tarjeta y sigue.
- El lienzo del vidrio crecía unos pixeles al levantarse la gota, y crecer también esperaba. Ahora tiene espacio de sobra desde el principio.
- El audio se abría en el primer toque. Ahora se despierta un segundo después de entrar, sin sonar y sin pedir permiso.
- En Día rodaban también las cifras que nadie ve, abajo de la pantalla. Ésas ya cambian sin rodar.
- En el teléfono, una regla del mapa de mesas hacía recalcular la página entera en cada toque de cualquier pantalla. Se cambió por una marca en la barra.

El vidrio se ve igual, no se quitó ninguna animación que se vea y la entrada con PIN no se tocó. Pruebas nuevas: `vistazo`, `despierta`, `a-la-vista` y `estilo-barato`.

## 25 de diciembre de 2026 · Reservas en línea

Cada negocio puede tener su página de reservaciones: un enlace para sus redes, con su cara, donde la gente aparta. **Publicar viene apagado.** Hoy todo es de ejemplo y corre en el aparato de quien la abre: no hay ninguna ruta pública.

- **La página:** cuántos, qué día, a qué hora, dónde y quién eres. Al final da un folio con su código, para el calendario y para llegar, y desde ahí se cambia o se cancela. Trae los cuatro diseños del portal del comensal.
- **El lugar:** el mapa con lo libre y lo ocupado, sólo la zona, o lo asigna el restaurante. En el teléfono, si la zona no cabe, el mapa se recorre con el dedo.
- **Cómo se confirma:** sola, la contesta el restaurante, con anticipo o con tarjeta en garantía. Se combinan con una regla, como «de 6 en adelante, con anticipo».
- **La configuración:** en Configuración, «Reservas en línea». Empieza por cuatro formas de trabajar ya armadas, con la página viva al lado.
- **En Mesas:** un renglón, «En línea», con su libro: quién viene, cuántos, si pagó y si ya ha faltado. Las confirmadas de hoy caen solas en el mapa. Sin publicar, Mesas queda igual.
- **El anticipo:** al sentarla, lo que dejó entra a su cuenta como «Anticipo», una sola vez por folio. No cuenta como efectivo en el corte.
- **Cuando llegan:** si su mesa está ocupada, «Sentar» deja escoger otra o decir en cuál ya están. Si otros se sentaron en la mesa apartada, el anticipo no entra hasta que alguien toca «Son ellos».
- **Devolver dinero:** cancelar, rechazar o devolver un anticipo pide el PIN de gerencia, como un retiro. Lo que no se pudo devolver sale en «Dinero por revisar», con su botón.
- **Quien no llegó:** lo que se queda sale una sola vez, en el primer corte que se cierre, junto a los anticipos y sólo para gerencia. No se suma al efectivo.
- **Si pasó el día y nadie dijo si llegaron**, su dinero sale en «Dinero por revisar» hasta que alguien lo marca.
- **Con mesas unidas:** el anticipo entra a la cuenta del grupo. Una mesa que espera una reserva en línea no se une arrastrando: primero se pasa a otra.
- **Para que nadie juegue:** no se aparta nada sin comprobar el teléfono con un código, lo que no se paga se suelta solo, y hay topes por teléfono, aparato, red y negocio. La lista completa, con su prueba, está en `SEGURIDAD.md` de la entrega.
- **Falta:** conectarla al servidor (el motor ya está escrito, con los mismos nombres y reglas), quien mande los códigos, la cuenta de pagos de cada negocio, el reto contra robots y el dominio aparte.

## 25 de diciembre de 2026 · Portal del cliente, motor: quién sigue en la mesa y quién confirma

Migración 555. Nada en la nube; de fábrica, el portal sigue apagado.

**Quién está en la mesa**
- «Sacar los teléfonos» deja la mesa sin nadie; lo hace quien atiende el piso. Lo que ya está en la cuenta se queda; lo que se juntaba o esperaba, no. Quien esté ahí vuelve a leer el código.
- Cambiar el código de una mesa hace lo mismo.
- En una mesa sin abrir, un lugar dura 30 minutos desde que se leyó el código. Ya cobrada, tres horas: para ver la cuenta y decir cómo estuvo.

**Quién confirma lo pedido**
- Con «confirma la mesa», el mesero confirma de todos modos lo primero de cada teléfono, lo de una cuenta con descuento y lo que pase de 20 piezas o $2,000 desde la última vez que el restaurante mandó algo a la cocina.
- Al unir mesas, lo que esperaba en una sigue esperando si la otra ya pidió su cuenta.
- Pedida la cuenta, mientras se divide o se paga, lo que mande un teléfono espera aparte: no entra ni cambia el total hasta que el mesero lo acepte.
- La cuenta se pide cuando ya no falta nada por mandar. La propina en pesos no pasa de lo que suma la cuenta.
- Si algo subió de precio desde lo que se vio, no sale nada: primero se enseña el nuevo.

**Qué se ve, qué se cuenta y qué se guarda**
- A los teléfonos les llega la nota que escribió el cliente; la de la comanda es entre el mesero y la cocina.
- Cada cosa lleva su propia cuenta: por teléfono, por mesa y por red.
- Una clave de intento sirve para una sola cosa.
- Quedan en la auditoría sentarse, pedir, llamar, la alergia (sin decir cuál), la cuenta y la calificación.
- La alergia y las claves se borran al acabarse la visita. Nombre, comentario y notas, a los 90 días (se cambia en «Portal QR»). Las estrellas se quedan.

## 25 de diciembre de 2026 · Orden: medida, peso, para llevar y lo que falta elegir

En **Orden**, «Personalizar» hace más. La pantalla no cambia de lugar nada.

- **Lo obligatorio se pide:** si un platillo necesita guarnición, el botón dice «Elige guarnición» y lleva ahí. También se puede decir cuántas como máximo.
- **Medida:** cada una con su precio. **Peso:** 500 g, 1 kg o lo que marcó la báscula, cobrado al centavo.
- **Para llevar, por platillo:** sale primero en la comanda y en Cocina.
- La comanda dice cuántos platillos faltan por servir.
- El teléfono del cliente tampoco deja pedir algo sin lo obligatorio.
- **Al mudar una cuenta de mesa**, Reportes muda con ella su descuento y su cortesía; antes se quedaban con el número viejo.
- Pruebas: un archivo nuevo, `orden-opciones`: lo obligatorio, medidas y pesos al centavo, el precio que queda fijo al mandar, y lo que gasta el almacén. En `mesas-grupos`, una más: al mudar una cuenta.
- El ticket, «Cada quien lo suyo», Reportes y lo que autoriza gerencia dicen la medida y el peso, igual que Ventas.
- El peso se puede teclear completo, tecla por tecla, y se redondea igual que en el motor. Pruebas: `peso-tecleado`.
- **Falta:** que el portal ofrezca las medidas (hoy toma la de fábrica) y que Carta las edite.

## 25 de diciembre de 2026 · Mesas: unir arrastrando y lista de espera

En **Mesas**, el mapa se ve igual y hace más.

- **Unir arrastrando:** se lleva una mesa sobre otra. La que recibe dice qué va a pasar, o por qué no se puede. Se suman las que hagan falta, y todas llevan una sola cuenta.
- **Juntar dos cuentas:** si las dos ya consumieron, pregunta y enseña en cuánto queda. Sin ese sí nunca se juntan, y con una tarjeta en la terminal tampoco. Los descuentos de las dos se quitan, porque eran para una sola cuenta. El anticipo de una reserva pasa a la cuenta que queda; si las dos traen, no se juntan. Después ya no se separan.
- **Espera:** un botón con cuántos hay. Se anota el nombre y cuántos son; «Sentar» enciende las mesas donde caben.
- El teléfono del cliente sigue a su mesa cuando se une con otra.
- **Una mesa libre que llama ya no puede perder lo que pide:** si le toman el pedido sin abrirla, deja de contar como libre.
- Pruebas: dos archivos nuevos, `mesas-grupos` y `unir-arrastrando`: una sola cuenta, cobrar con tarjeta en camino, el anticipo, deshacer, y la que ya pagó y se abre otra vez.
- **Falta:** una tableta de verdad, y la lista de espera en la base cuando se conecte el motor.

## 25 de diciembre de 2026 · Motor de Orden: el precio sigue a la carta, y dos arreglos del almacén

- Lo pedido vale lo que diga la carta hasta que se manda a cocina o se cobra algo. Ahí se queda, también lo que cuesta hacerlo. Lo que la carta ya no sabe cotizar vale lo que valía.
- Se pone al día al tocar la cuenta y al mandarla, no cuando cambia la carta. Al cobrar no se mueve: se cobra lo que se vio.
- Un descuento en pesos que ya no cabe en su tope sólo porque la carta bajó se queda en lo que ese tope deja, y se dice. Al mandar también.
- Cobrar para llevar aparta la caja antes que el almacén, como una compra.
- Juntar dos insumos espera a lo que se está vendiendo, contando o mermando, y al revés.
- El empaque va entero por pieza o por pesada, en existencias y en costo. Lo de por kilo que dejó pedido el motor viejo se lee como una pesada.
- Sin migración y apagado, como todo el motor.

## 25 de diciembre de 2026 · Motor: arreglos de la tarjeta de cliente frecuente, apagada

Las cinco observaciones de la revisión. Sigue apagada, sin páginas abiertas y sin mandar mensajes.

- **Los datos de un cliente se guardan mientras tenga algo vigente.** Si el negocio baja los días que los guarda, nadie se olvida antes de 30.
- **En la tarjeta de alguien del equipo, sumar y canjear lo autoriza gerencia,** y nunca su dueño. La dueña, si es la única de gerencia, canjea en la suya con su PIN y queda anotado. Deshacer un canje sigue la misma regla.
- **Queda quién sacó el código de cada ticket,** y gerencia lo ve junto con lo demás que conviene revisar.
- **Al pedir menos visitas,** quien ya las llevaba gana un premio en la siguiente y empieza otra tarjeta. Si un cambio mueve lo que la gente ya juntó, la dirección ve a cuántos antes de guardar.
- **Un mensaje cuenta como mandado** salvo que el proveedor diga que no salió. Lo que cuida el gasto del negocio no se devuelve.
- **Quien trae un ticket tiene su propio lugar** para comprobar su teléfono, y gerencia ve cuántos códigos van en el día.
- **Migración 536.** Sólo agrega.

## 25 de diciembre de 2026 · Ventas: mesas unidas y cuentas que cambian después de un pago

- **Por cobrar** ya enseña las mesas unidas, una vez, en la que lleva la cuenta. Antes desaparecían al unirlas; Corte sí las contaba.
- Si la cuenta cambia después de un pago y el anticipo cubre lo demás, Ventas dice la cuenta como quedó al cerrarse. Antes decía la del último pago, y **devolver** regresaba esa cifra vieja.
- La propina sigue siendo de quien atendía al pagar.

- Pruebas: cuatro nuevas, en `tickets-en-la-caja` y `anticipo-en-ventas`.
- **Falta:** nada.

## 25 de diciembre de 2026 · Motor del portal del comensal, apagado

Es lo único del motor que se usa sin PIN. Nada en la nube; de fábrica, apagado. Migraciones 513 y 514; sólo agregan.

**La mesa en el teléfono (P26)**
- El viejo: un carrito por número de mesa y, aparte, «solicitudes» para que vaya el mesero.
- Le falla: al cambiar de mesa el teléfono se queda en la de antes; dos botones dicen cosas distintas; lo pedido y la cuenta no cuadran.
- Aquí: el teléfono es de la CUENTA. Lo pedido entra a la comanda del mesero, así que la cuenta del teléfono es la de la caja.

**Lo que ve el mesero (P27)**
- El viejo: una lista de avisos aparte; se confirma todo o nada.
- Le falla: si dos lo abren, sale doble; lo que el cliente pide se va junto con lo que el mesero traía a medias.
- Aquí: lo manda uno solo, por renglón. «Enviar» del mesero nunca se lleva lo que un teléfono pidió y él no ha visto.

**Encenderlo y configurarlo (P08)**
- El viejo: claves sueltas (`portal_qr_…`) que se guardan todas juntas.
- Le falla: si dos personas lo abren, la segunda borra lo de la primera; y no queda quién lo cambió.
- Aquí: se manda sólo lo que cambió, con la `version` que se leyó; si otro cambió lo mismo, se dice quién y cuándo. Los porcentajes de propina salen de «Ventas y cobro», no se
  guardan dos veces.

**Los códigos de las mesas (P28)**
- El viejo: el código lleva el número de la mesa (`/portal?mesa=5`).
- Le falla: al renombrar una mesa, lo impreso ya no sirve, y no se puede cambiar un solo código.
- Aquí: cada mesa tiene una llave al azar de 14 letras. Renombrarla o moverla no rompe lo impreso, se puede cambiar una sola, y se deshace. Queda anotado qué se imprimió.

**Cómo quedó pensado**
- **Partes:** 8a, el teléfono. 8b, el mesero. 8c, encenderlo y configurarlo (P08) y los códigos (P28).
- **Quién es:** dos llaves. La del código dice la mesa y no da permisos. La del lugar va en una cookie que la página no puede leer; en la base sólo queda su huella.
- **Visita:** la gente de una cuenta. Sin cuenta todavía, espera en la mesa; al abrirla, cambiarla o unirla, la visita la sigue. Se cierra sola con la cuenta: no hay que
  acordarse de cerrarla al cobrar.
- **Qué se guarda y qué se calcula:** la parada de un pedido, lo que falta y si el mesero cambió algo se leen de la comanda cada vez. No hay dos versiones.
- **Precio:** el de la carta en el momento de pedir. Mientras se junta se ve el de ahora y, si cambió, el que habían visto. Lo agotado se queda a la vista y no detiene lo demás.
- **Mesa sin abrir:** se guarda aparte y no toca ninguna cuenta. A los 15 minutos ya no vale.
- **Alergia:** se lee al mandar a cocina, no al pedir: si la escribe mientras el mesero confirma, llega.
- **Candados:** cuentas → mesas → caja → visita. Juntar platillos sólo aparta la visita: un teléfono no detiene al mesero ni a la caja.

**Antes de abrir sus rutas:** faltan los arreglos que pidió la revisión de seguridad. Mientras, sigue apagado y sin ruta pública.

## 25 de diciembre de 2026 · Ventas y Corte: deshacer una devolución de un turno ya cerrado

- Si se devolvió la propina de una venta y después cerró el turno que la cobró, esa devolución ya no se deshace, tampoco con tarjeta. Ese corte ya dijo a quién se le debe: la propina volvía a deberse sin estar a nombre de nadie.
- Con el turno abierto, o vuelto a abrir para corregirlo, se deshace igual que antes. También lo que se devuelve hoy de un turno que ya estaba cerrado: esa propina la puso el negocio.
- «Deshacer» avisa cuando ya no se puede. Antes no decía nada.

## 25 de diciembre de 2026 · Detalles de Día, Cocina y Para llevar

- **Día:** con la meta ya cumplida dice «Meta cumplida» y «Cierre estimado $X». Antes decía además «Va a llegar».
- **Cocina a 320 de ancho:** el botón de estaciones cabe completo. El nombre largo se recorta y el orden se lee al abrirlo.
- **Cocina:** los contadores de las pestañas de estación contrastan 4.7 o más, en las seis paletas, de día y de noche. Antes, 3.4.
- **Para llevar en teléfono:** al cancelar, la bolsa ya no tapa el título ni el monto. Se achica en su esquina con su propio movimiento.
- **Falta:** un teléfono de verdad.

## 25 de diciembre de 2026 · Motor: tarjeta de cliente frecuente y teléfono comprobado, apagado

El servidor ya sabe llevar la tarjeta: visitas o puntos, premios, canjes y su registro. **Nace apagada, no hay ninguna página abierta y no se manda ningún mensaje.**

- **El saldo es la suma de lo que pasó.** Nada se corrige encima: deshacer escribe lo contrario.
- **Una cuenta suma una vez y en una sola tarjeta.** Un premio se da una vez. También si dos lo intentan al mismo tiempo.
- **Cancelar un cobro quita lo que sumó.**
- **Nadie se suma a sí mismo,** y sumar a mano tiene tope, motivo y nombre.
- **El teléfono se comprueba con un código por mensaje:** diez minutos, cinco intentos, tres por hora. Del código sólo se guarda su huella.
- **La página del cliente entra por otra puerta,** con su propia lista: desde ahí no se llega a nada del punto de venta.
- **Migraciones 530 y 531.** Sólo agregan.

Los arreglos que pidió la revisión de dinero y seguridad entraron ese mismo día. Sigue apagado y sin página abierta.

## 25 de diciembre de 2026 · Motor de Orden: lo pedido con abono conserva su precio

**Un platillo al que le ponen medidas después de pedido**
- El viejo: no tiene medidas. Con la cuenta a medio pagar, para cambiar algo se quita y se vuelve a pedir, al precio de ese momento.
- Le falla: a quien ya dejó un abono le cambia el precio sin que haya pedido otra cosa.
- Aquí: lo que ya se pidió se queda como estaba, a su precio. Sólo cambia si alguien le pide una medida.

## 25 de diciembre de 2026 · El teléfono ya no culpa al mesero (BAJA 3 de P27)

Si quitaban todo lo que pidió la mesa, su teléfono decía «Itzel vació el pedido», aunque lo hubiera quitado la caja al cobrar. Ahora dice «Quitaron su pedido de la cuenta. Pueden empezar otro.» Si sólo cambió algo: «Cambiaron su pedido. Vean cómo quedó.»

- Pruebas: 26 de 26 en `cobrar-sin-mandar` y `portal-entrada`; una es nueva.
- **Falta:** nada.

## 25 de diciembre de 2026 · Ventas y Corte (P15 y P25)

**Ventas** encuentra una venta y la corrige sin salir de ahí. **Corte** ayuda a cerrar sabiendo qué falta, cuánto hay y por qué no cuadra. Las dos aprobadas por Miguel el 24-12-2026, con sus cambios.

**Ventas**
- A la izquierda, el día en un ticket de vidrio: su ranura, su orilla y el total de hoy arriba. Cada venta es una ficha de la casa.
- La que se elige se vuelve papel, y ese papel corre de una venta a otra hasta llegar a su ticket. El ticket es siempre la misma hoja: cambia lo impreso y su largo. En el teléfono el renglón crece hasta ser el ticket, y al volver se guarda en su lugar.
- **Buscar** por folio, mesa, bolsa, persona, monto, platillo o forma de pago. **Reimprimir**, **mandar por WhatsApp** (lo manda la persona), **corregir el pago** y **devolver** una parte o todo, con motivo y PIN de gerencia.
- Lo de tarjeta queda «por regresar» hasta que alguien dice que ya se hizo en la terminal: el sistema no mueve dinero de tarjetas.
- **Abiertas:** mesas y bolsas sin cobrar; se cobran desde ahí. Si alguien ya pagó su parte y se cobró mal, ahí mismo se cancela ese pago.

**Corte**
- Se escribe la cifra contada y ya. **Billetes y monedas** van plegados en el frente de un cajón; al jalarlo sale la charola. Cada montón dice cuántos hay y cuánto suman; tocarlo suma uno, su pie quita uno, y con el teclado se escribe cuántos. Al plegarlo se conserva y se dice en una línea. Cada aparato recuerda si lo dejaron abierto.
- Arriba, **lo que sigue abierto**, con lo que debe cada mesa o bolsa.
- Si un cobro, un movimiento, una propina o un cambio mal dado vale justo la diferencia, lo dice. Con diferencia pide un motivo, de un toque.
- **La propina, persona por persona**; la que no se entrega se sigue debiendo mañana. **Lo que no se cobró**, uno por uno. **Imprimir el día**, al cerrar la última caja.

**Dos ajustes, apagados de fábrica**
- **Contar sin ver cuánto debe haber** (Cajas → Retiros y corte).
- **Anotar billetes al cobrar** (Ventas y cobro): al cobrar en efectivo se anota con qué billetes pagaron y qué se dio de cambio. Ya viene propuesto y se corrige tocando; si no cuadra lo dice y se cobra igual. Entonces Corte enseña, abajo de cada montón, cuántos se anotaron.

**El dinero, después de la revisión**
- La propina que ya se entregó no se le descuenta a nadie al devolver, aunque la haya entregado otra caja o se haya entregado después de devolver.

- Pruebas: 31 de 31 roturas detectadas, toques en computadora y teléfono sin fallas, tipos en 0.
- **Falta:** el motor. Con él encendido, Ventas dice que todavía no llegan y no enseña las de muestra. En Corte, la propina por persona, el motivo, el día y los billetes anotados se guardan en este aparato. Y si una devolución con tarjeta se deshace ya con otro turno, su propina vuelve a deberse sin decir a quién.

## 25 de diciembre de 2026 · Anticipo de una reserva en Cobrar

Lo que alguien paga en línea al reservar baja lo que se le cobra en su mesa, una sola vez.

**Qué hace**
- `ponerAnticipo(mesa, { monto, folio, cliente })` (`site/sesion.ts`): lo llama Reservas después de sentar a la gente. `monto` en centavos enteros. Devuelve `false`, sin cambiar nada, si ese folio ya se usó, la mesa no tiene gente o ya trae otro anticipo, o el monto no es válido.
- Va con la cuenta: si la mudan, si unen mesas, si le cambian el número o si dividen la cuenta.
- Cobrar lo dice junto al consumo, en «Ver la cuenta», en el recibo y en el ticket (Total, Anticipo, Por pagar). Mesas lo dice en la ficha, y el portal del cliente lo cuenta como pagado.
- Si cubre la cuenta: «Ya está pagada», sin forma de pago, y el botón dice «Cerrar la cuenta».
- Corte lo dice en su propio renglón, en pantalla y en su papel, porque no entró a la caja.
- Lo que sobra no se regresa solo: queda dicho en el recibo y en el corte, y guardado para gerencia (`anticiposCerrados`).
- En Ventas, la venta vale completa y dice con qué se pagó, su anticipo incluido. «Por cobrar» ya lo resta.
- Al devolver, de la caja sale sólo lo que entró en ella. La parte del anticipo queda dicha en el corte, para que gerencia la resuelva; deshacer la devolución también la deshace.
- No es dinero de la caja: no entra en efectivo, tarjeta ni en lo que debe haber en el cajón.
- Cancelar una parte no lo pierde. Cancelar el ticket ya cerrado lo deja entero, por resolver.
- Si se van sin pedir nada, la mesa se libera y el anticipo queda por resolver. Con algo pedido, la mesa no se libera: se cobra.

**«No pasó», con nombre, y el banco que contesta tarde**
- Decir «No pasó» deja escrito quién, a qué hora, de qué mesa y cuánto. Sale en Corte y en su papel, junto a lo que quedó por aclarar.
- Al banco nunca se le deja de oír. Si contesta tarde que sí y nadie había dicho nada, el cobro se anota solo, una vez.
- Si alguien ya había dicho que no, ese dinero queda por aclarar con ese nombre y esa hora: no se le abona a la cuenta ni entra en la venta ni en el cajón. Si ese turno ya cerró, sale en el corte de una caja abierta o en el siguiente.
- La terminal de muestra tiene una respuesta más: «Contesta tarde».

**Dónde**: `site/datos/estado.ts`, `site/datos/memoria.ts`, `site/cobro.ts`, `site/sesion.ts`, `site/en-terminal.ts`, `site/ventas.ts`, `ui/papeles.ts`, `routes/cobrar.tsx`, `routes/mesas.tsx`, `portal/entrada.ts`. Lo de la terminal: `site/en-terminal.ts`, `site/terminal.ts`, `site/prefs.ts`, `site/panel/secciones.tsx`, `ui/cobro/por-aclarar.tsx` (nuevo), `ui/cobro/no-se-sabe.tsx`. Corte: `routes/corte.tsx`.

**Pruebas**: `pruebas/anticipo.test.mjs` (24, nueva), `pruebas/anticipo-en-ventas.test.mjs` (4, nueva), una más en `pruebas/portal-cuenta.test.mjs` y ocho más en `pruebas/cobro-sin-saberse.test.mjs`. Pasada completa: 980 de 980.

**Falta**
- Dónde resuelve gerencia lo que sobró: hoy sólo queda guardado y dicho.
- Con el motor encendido, el folio de una sola vez lo tiene que cuidar el servidor.
- «Por aclarar» no tiene cómo marcarse aclarado.
- Con el motor encendido, la respuesta tardía del banco la tiene que recibir el servidor: aquí se pierde si se cierra la página.

## 25 de diciembre de 2026 · Motor de Orden, apagado: medidas, peso, para llevar y el precio con algo ya pagado

Todo apagado: la pantalla publicada no lo llama. Migración 552.

**Medidas, peso y para llevar en un platillo**
- El viejo: vende por kilo y por porción (la copa de una botella), y «para llevar» es de toda la cuenta.
- Le falla: no hay chico y grande de un mismo platillo, y en una mesa no se puede decir «ésta va empacada».
- Aquí: cada renglón dice su medida, lo que pesó y si se empaca, y así lo ve cocina. El precio lo pone la carta al pedir; lo que mande el aparato no se lee.

**Cambiar algo cuando ya dejaron un abono**
- El viejo: las opciones de un platillo ya puesto no se cambian. Se quita y se vuelve a pedir, al precio de ese momento.
- Le falla: si la carta subió, a quien ya pagó una parte le sube la cuenta por cambiar de medio a bien cocido.
- Aquí: lo que ya llevaba conserva su precio. Sólo un extra nuevo, u otra medida, van al de hoy.

**Lo que costó cada venta**
- El viejo: lo calcula al cobrar, y lo que tiene receta usa el costo que esté guardado en la carta.
- Le falla: si ese costo está atrasado, la utilidad de ese día también.
- Aquí: el renglón guarda lo que costaba su receta al pedirlo, con su medida, su peso y su empaque. Si mañana sube el queso, lo de ayer no cambia.

**Falta antes de encenderlo:** el empaque debe descontarse entero, no en pedacitos, y a un renglón con abono no debe cambiarle el precio si al platillo le ponen medidas después. Se está corrigiendo.

## 25 de diciembre de 2026 · En el teléfono, el dedo siempre desplaza y las hojas se quitan jalándolas

**Lo que fallaba**
- En Cobrar, Códigos, Portal QR y Apariencia, si el dedo empezaba sobre la tarjeta grande la página no se movía. Esas tarjetas tenían su propio desplazamiento con la orden de quedarse con el dedo (`overscroll-behavior: contain`), y se lo quedaban aunque no les faltara nada por enseñar.
- Los controles que se arrastran de lado (deslizadores, bloque, perilla, regla) tomaban el dedo al tocarlos: al bajar la página cambiaban de valor.
- Los puntitos para ordenar (la carta en Negocio, Cajas y las secciones del portal) van en la orilla, justo por donde baja el pulgar, y ahí la página no se movía.
- La comanda en teléfono sólo se quitaba tocando afuera, y casi no queda «afuera».

**Lo que cambia**
- La página se desplaza empiece donde empiece el dedo. Sólo lo que va encima de todo (una hoja, un menú, el panel de Personalización) se queda con él, para que atrás no se mueva nada.
- Un control de lado toma el dedo cuando el gesto ya va claramente de lado. Si va de paso, no cambia. Un toque sigue siendo un toque, y con mouse todo es igual que antes.
- Los puntitos se toman dejando el dedo quieto un momento (0.18 segundos). Con mouse, al presionar.
- La comanda trae un asa arriba y se quita bajándola con el dedo, desde el asa, el título o la lista si está hasta arriba. Se va si pasa de un tercio o con un tirón; si no, regresa con su resorte. No se pierde nada de lo capturado, y el asa también es un botón que dice «Cerrar la comanda».
- Lo mismo hacen todas las hojas que salen de abajo: las de cobro, mesas, caja, almacén y negocio, el panel de Personalización, la de El negocio y la del platillo en el portal del cliente. El fondo se aclara conforme bajan.
- El nombre de la estación, en Cocina, ya no detiene el dedo.
- En Mesas, los estados se deslizan desde el agarre de en medio; en el resto del renglón el dedo desplaza la página.
- Con una tarjeta despegada, deslizar el dedo la regresa a su lugar; antes la página se quedaba detenida.

**Piezas nuevas**
- `ui/jalar.ts`: jalar una hoja para quitarla. `<Hoja>` ya lo trae; un desplegable lo pide con `asa="Cerrar la comanda"`.
- `ui/de-lado.ts`: arrastrar de lado sin estorbar a la página.
- `ui/mantener.ts`: dejar el dedo quieto para ordenar una lista.
- Las medidas del gesto están en `JALAR` (`tokens.ts`).
- `pruebas/dedo.test.mjs` revisa los tres gestos y también las hojas de estilo: si alguien vuelve a poner una lista que se queda con el dedo, la prueba lo dice con el nombre de la regla.

## 25 de diciembre de 2026 · Cada sonido, a mano, y la familia «Lanzamiento»

Aprobada por Miguel el 24 de diciembre.

En **Avisos y sonido → Sonido** hay una familia nueva, «Lanzamiento», y un renglón, «Cada sonido», para elegir qué suena en cada cosa.

- Los sonidos de hoy no cambiaron: una prueba falla si se mueve uno solo.
- **Cada sonido:** los 53 momentos de un lado y los 166 sonidos del otro. Se elige un momento, se tocan los sonidos hasta que uno guste y se pone. Hay buscador, «Como estaba», deshacer y «Regresarlos todos». Se puede hacer todo con el teclado.
- Lo elegido a mano manda sobre la familia, y cambiar de familia no lo borra.
- «Copiar mis sonidos» da un texto corto; «Pegar» lo revisa y sólo toma lo que existe.
- **Lanzamiento:** 60 sonidos con el estilo del video: aire, golpes, gotas, vidrio y tics. Están hechos aquí, en código. Los del video no entran al repo porque su licencia no deja repartirlos sueltos.
- Los nombres de Seda y Sound Lab, y los que no son propios de Cine, van en español. Con el nombre original también se encuentran.
- Se guarda en el aparato. En el servidor, cuando el motor se encienda.
- En el teléfono, la lista ya no se dibuja encima de la barra al entrar, y en la versión ligera el cambio es directo.

## 24 de diciembre de 2026 · P27, lo que pide la mesa

Cuando una mesa pide desde sus teléfonos, su mesero lo confirma en **Mesas**. La mesa pulsa como siempre que llama; al tocarla se lee «Quieren pedir» y qué pidió cada quien.

- **Cada platillo sale enfrente de quien lo pidió**, en la misma mesa vista desde arriba que ve el cliente.
- **Un toque manda todo a la cocina.** La mesa sigue llamando mientras quede algo suyo por confirmar. Si se despalomea un platillo, se queda en la orden como «va después» y ya no cuenta como pedido nuevo.
- **Cambiar** abre Orden con todo puesto; cada renglón lleva la inicial de quien lo pidió.
- **Si nadie había abierto la mesa**, un solo botón la abre y manda. Si estaba apartada, la ficha dice la hora, el nombre y cuántos vienen, y la reserva no se pierde.
- **Si además llamaron, la ficha lo dice**, y mandar el pedido no apaga esa llamada.
- Las alergias salen arriba de todo. Lo que se acabó mientras pedían no sale ni se cobra, y se le dice al mesero y al cliente.
- Lo que el mesero tenía a medias en Orden va en su renglón y no se va con lo de la mesa.
- Con mesas unidas, el pedido llega a la que lleva la cuenta.
- En el teléfono, el segundo toque sobre un botón que cierra una hoja ya no le pega a lo que queda debajo. Vale para todas las hojas.
- **Antes de cobrar una cuenta con algo que la mesa pidió y nadie mandó, se pregunta:** «Mandarlo y cobrar» o «Quitarlo y cobrar», cada uno con su total. Igual en la bolsa para llevar. Lo que sale así sigue en Cocina aunque la mesa ya haya pagado.
- Si piden justo mientras se cobra, el teléfono les dice que la cuenta ya se cobró y que llamen a su mesero.
- Lo agotado no se quita solo si ya hay dinero de por medio: se queda a la vista, «Se acabó; ya está cobrado».
- El teléfono enseña siempre lo mismo que cobra la caja, y de dos mesas unidas, la que ya pagó no le carga a la otra.
- Pruebas: 72 nuevas, y 494 con las de los archivos que toca. Tipos y armado sin error.
- **Falta:** dos aparatos distintos, que necesitan el servidor (hoy son dos pestañas del mismo navegador); avisarle al mesero en su aparato; que lo guardado para después no se mande solo al recargar el punto de venta; un teléfono de verdad y otros navegadores.

## 25 de diciembre de 2026 · Motor: vender gasta del almacén (P18 y P20), apagado

Mandar un platillo a cocina ya saca del almacén lo que lleva su receta. **La pantalla publicada todavía no lo llama.**

- **Sale al mandarse, no al cobrarse.** Lo que está en la lumbre ya no está en el estante.
- **Si se cancela antes de que la cocina empiece, vuelve justo lo que salió**, aunque la receta haya cambiado entre tanto. Ya empezado, no vuelve.
- **Nunca detiene una venta.** Si falta, queda en negativo y se arregla al contar.
- **Lo que en el motor viejo se vende por kilo o por copa** ya enseña su costo, su margen y para cuántos alcanza, sin escribirle una receta.
- **Migración 535:** cada renglón de la cuenta guarda lo que gastó.
- **Falta:** que el precio siga a la carta hasta mandarse, y descontar por kilo al vender. Esperan a los añadidos de Orden.

## 24 de diciembre de 2026 · P30, Abre tu restaurante

Pantalla para un negocio que empieza de cero, en `/morphiqpos/arranque`. Al centro está el restaurante en miniatura, vacío; lo que se contesta cae en su lugar.

- **Cinco pasos:** nombre, carta, mesas, gente y practicar. Se entra a cualquiera y se deja para después; al regresar abre donde iba.
- **Carta:** se elige qué se vende y sale una carta corta con precios, que se corrige en el renglón.
- **Mesas:** un número, o sólo mostrador. **Gente:** nombre y puesto; su PIN se le pone solo y no se ve hasta que se pide.
- **Practicar** es una venta completa con esa carta: pedir, cocina, cobrar y ticket. No toma folio ni entra a la caja; el ticket dice PRÁCTICA.
- Arriba se lee siempre qué falta. Con la carta ya se puede vender: las mesas y la gente no son obligatorias.
- Es un negocio aparte: no toca el restaurante de muestra.
- Pruebas: 10 de esta pantalla; con las de los archivos que toca, 51 de 51. Tipos y armado sin error.
- **Falta:** que un negocio nuevo llegue solo a esta pantalla y que la práctica use Orden, Cocina y Cobrar de verdad, que necesitan el servidor; un teléfono de verdad, otros navegadores y lector de pantalla.

## 25 de diciembre de 2026 · Motor: la carta (P17), apagado

El motor ya sabe editar la carta: platillos, precios, medidas, opciones, su orden y lo que se acabó. **La pantalla publicada todavía no lo llama.**

**Lo que cambió respecto del viejo**

| Tema | En el viejo | Aquí |
|---|---|---|
| Platillo nuevo | Un formulario largo | Nombre y precio. Estación, opciones y dónde se ve salen de lo que comparten los de su parte de la carta |
| Guardar | Todo el formulario; el último gana | Sólo lo que cambió. Si alguien lo cambió antes, avisa y no se le encima |
| Precios | Uno por uno, sin regreso | Varios a la vez, en % o en pesos, cerrando en $1, $5 o $10, con vista previa y deshacer |
| Opciones | Un grupo cambia en todos los platillos que lo usan | Igual, o sólo en uno. Y cada opción dice qué gasta del inventario |
| Se acabó | Sólo el platillo; lo marcan cocina y gerencia | También una opción. Si era la última de un grupo obligatorio, el platillo se detiene y dice cuál. También lo marcan caja y piso |
| Tamaños | Presentaciones de tienda, con código de barras | Medidas con su precio y su parte de la receta |

- **Se queda la regla del viejo:** ninguna opción deja un platillo sin precio. Se revisa al cambiar opciones, precios, medidas o el peso mínimo.
- **También se queda:** si dos acomodan la carta a la vez, el segundo se entera.
- **Cambiar un precio no toca lo ya pedido.** Las cuentas abiertas conservan el suyo.
- **Dos personas suben lo mismo:** la segunda se entera y no sube dos veces. Se acepta justo lo que se vio.
- **Deshacer un cambio de precios** respeta el que alguien cambió después, y dice cuáles se quedaron.
- **Archivar no borra:** la cuenta que trae el platillo lo sigue cobrando.
- **Se prepara en:** un platillo puede ir a otra estación que su parte de la carta, y Cocina ya lo respeta.
- **Migración 523.** Sólo agrega. **11 acciones nuevas.**

- Pruebas: 970 sin base y 611 con base, todas juntas; tipos en 0. Las 11 acciones por HTTP con el motor empaquetado.
- **Falta:** decidir dónde se guardan las fotos, vender por medida y por peso en Orden, crear y ordenar las partes de la carta, y conectar la pantalla.

## 24 de diciembre de 2026 · Carta, recetas y Almacén (P17 a P22)

**La carta**, en Negocio. A la izquierda, la lista con el precio a un toque; a la derecha, la tarjeta tal como sale en Tomar orden.

- **Se corrige donde se lee:** nombre, lo que lleva, precio, foto, sección, estación, extras y dónde se ve (Tomar orden, el menú de la mesa, Para llevar).
- **Varios precios juntos,** en % o en pesos. Se ve antes y después; nada cambia hasta el botón.
- **La receta va al reverso:** se escribe «80 g cebolla» y Enter. Dice cuánto cuesta, cuánto deja, para cuántos hay y qué se acaba primero.

**Lo ya pedido conserva su precio.** El de cada línea se fija al mandarla a cocina o al cobrar la primera parte, lo que pase primero. Un extra que se quita de la carta sigue con su nombre y su precio en lo ya pedido, y cocina lo sigue leyendo.

**Almacén**, pantalla nueva de la dueña, con cuatro pestañas:

- **Qué hay:** los insumos en su repisa, que se vacían conforme se vende. «Falta comprar» trae la nota de cada proveedor ya hecha.
- **Contar:** uno a la vez. Lo que debía haber se dice después, con su dinero. El primer conteo de un insumo dice lo que había: ni falta ni sobra. Aquí también se anota lo que se tiró.
- **Comprar:** una nota sube lo que hay, pone al día los costos y anota el pago. Aquí van renta, luz, agua y gas.
- **Por pagar:** un calendario con lo que vence. Se paga completo o en parte, y un pago equivocado se deshace desde su nota mientras su turno siga abierto.
- **«De la caja» saca el efectivo del turno** y sale en Corte; nunca más de lo que debe haber.

**El almacén cuadra:** lo que se manda a cocina baja su receta y al cancelar regresa exactamente eso, aunque la receta haya cambiado. Lo contado manda: deshacer una compra de antes de contar no mueve lo contado.

Nada aparece ni se va de golpe: lo que se abre o se quita hace su lugar y lo devuelve.

- Pruebas: tipos 0, armado 0 y 193 de 193 sueltas, ya encima de `dinero`. La completa la corre principal al unir.
- **Falta:** guardarlo en el servidor; por ahora vive en memoria. En un teléfono de 320, los días del calendario miden 38 de ancho; la lista de abajo hace lo mismo.

## Personas y permisos (P10)

En **Configuración → Personas y permisos** se ve quién entra, en dónde está y qué puede hacer. Cada persona es una credencial que cuelga de su cinta; el color es su puesto y abajo se encienden las pantallas que abre.

- **Añadir** es escribir el nombre: el puesto sale en Mesas y el PIN lo pone el sistema, libre y que no se adivine.
- **El PIN** se cambia con un toque. La credencial se voltea diez segundos para poder decírselo y se tapa sola. Lo ve sólo la dueña o administración, con el suyo; administración no ve ni cambia el de la dueña.
- **Hasta dónde llega** (descuenta, cobra, saca efectivo, cancela lo enviado) se lee de Ventas y de Cajas, y al tocarlo lleva a su ajuste.
- **Dar de baja** no borra nada y se deshace. Con su caja abierta, primero su corte. Quien vuelve, vuelve con otro PIN.
- Nadie se cambia de puesto ni se da de baja a sí mismo, y la última dueña no se puede quitar: siempre queda alguien con todo.
- Todo cambio se ve seguido: lo viejo se va mientras llega lo nuevo.

- Pruebas: 20 nuevas, tipos en 0. Vista de día en computadora y teléfono; las láminas llevan también la de noche.
- **Falta:** conectarla al servidor. Se guarda en este aparato; las reglas para el servidor están en `firmas\P10.ts`.

## 24 de diciembre de 2026 · P14, Apariencia

En **Configuración → Apariencia** se elige una vez cómo se ven las pantallas, para todos los aparatos del negocio. Al centro, una terminal y un teléfono enseñan el cambio en ese momento.

- **Estilo:** cuatro ya hechos (De siempre, Papel, Vidrio y Noche) y, aparte, la luz y el color.
- **Vidrio:** qué tan sólidas son las tarjetas, el fondo y si la carta va por colores.
- **Números:** ocho formas de escribir las cantidades, vistas con un total de verdad.
- **Animación:** Calma, Normal o Viva.
- **De fábrica, «De siempre»:** quien no toque nada no ve ningún cambio.
- **Un aparato que se cambió a mano va aparte** y la pantalla lo dice. «Igualarlo a los demás» lo regresa de un toque. El sol y la luna de arriba siguen siendo de cada aparato.
- Todo se guarda solo y se deshace ahí mismo. Las otras ventanas abiertas cambian sin recargarse.
- El buscador de Configuración lleva directo a cada parte. El panel de la demostración sigue igual.
- Pruebas: 711 de 711 junto con el reporte de Negocio; 10 son de esta pantalla. Tipos y armado sin error.
- **Falta:** que llegue a los otros aparatos, que necesita el servidor (hoy vale para las ventanas de este navegador); un teléfono de verdad, otros navegadores y lector de pantalla.

## 24 de diciembre de 2026 · Negocio: otro periodo, lo que deja cada platillo y exportar

En **Negocio → Reportes** se suman tres cosas.

- **Otro periodo:** de un día a otro, hasta tres meses. Si pasa de un mes, la gráfica se junta por semana.
- **Lo que deja** cada platillo después de sus insumos. Al que le falta receta dice «sin costo».
- **Exportar:** baja un archivo para Excel con la venta por día, los platillos, los meseros, las formas de pago y lo que no se cobró.
- Pruebas: tipos 0, armado 0, 711 de 711 junto con Apariencia y ocho vistas en navegador (computadora, teléfono y 320; día, noche y ligera), sin nada en rojo.
- **Falta:** los costos son de ejemplo hasta que estén las recetas.

## 24 de diciembre de 2026 · Cobro con tarjeta que no se pierde, y lo que falta devolver

- **Si te sales mientras el banco contesta, el cobro sigue.** Si lo aprueba, se anota solo en su mesa y un aviso dice «Se cobraron $X en la mesa N». Si lo rechaza, avisa que no se cobró nada.
- **Si la terminal no contesta, el cobro queda guardado con su mesa** hasta que el banco conteste o una persona diga que no pasó. Aunque al reintentar ya no haya red, sigue siendo el mismo cobro: no se cobra dos veces.
- **Cambiar a otra forma de pago pregunta primero** «No se sabe si pasó el cobro»: «No pasó» lo suelta; «Dejarlo pendiente» lo conserva.
- **Antes de salir se pregunta,** con lo que va a pasar con ese cobro. Al cerrar o recargar la página pregunta el navegador.
- Mientras no se sepa si pasó, esa mesa no se libera, su bolsa no se cancela y su caja no se cierra. **Mesas** lo marca en «Qué sigue» y en su ficha; **Corte** lo dice y lleva a ese cobro.
- **De dos mesas unidas, cobrar una no toca lo que debe la otra.** Siguen juntas hasta que paga la última. La ficha de la que ya pagó dice cuál falta, y el teléfono de sus comensales también las distingue.
- **Lo que el banco aprueba nunca se calla.** Si su cuenta ya no está, se avisa y queda en el corte como dinero por aclarar, en pantalla y en el papel. No se suma a la venta.
- La terminal es una: si está con otra mesa, «Cobrar» lo dice y espera.
- **Con «Sólo caja cobra»,** al mesero que estaba en Cobrar se le dice por qué salió. Si dejó un cobro sin saberse, se lo deja a la caja, que lo ve y lo termina.
- **Una cuenta pagada en dos cajas y cancelada sólo en una** ya no dice «pagada»: dice cuánto falta devolver y en qué caja, en los tickets de Corte y en Para llevar.
- Para llevar: una bolsa con su tarjeta en la terminal no se puede cancelar, y su ficha dice cómo va el pago.
- Pruebas: 696 de 696 de pantalla, 963 de 963 del motor, tipos y armado en 0. Quien lo revisó hizo 600 cobros simulados y no encontró dinero perdido ni doble. El motor no se toca.
- **Falta:** con el motor encendido, que el servidor guarde el cobro en camino. Hoy vive en la página: si se cierra de todos modos, se pierde.

## 24 de diciembre de 2026 · Datos

En **Configuración → Datos** la dueña saca su información, trae su carta de Excel y deja todo en ceros después de practicar. Las carpetas de una caja de archivo suben, entran o se van según lo que se elige.

- **Sacar:** la carta, los clientes o las ventas, cada una lista para Excel; o todo, en un respaldo. Un nombre que empieza con «=» no se ejecuta como fórmula.
- **Traer:** se elige el archivo o se pega lo copiado de Excel. Antes de entrar dice qué es nuevo, qué cambia de precio, qué queda igual y qué no entra y por qué. Lo que no viene en el archivo no se toca, y se deshace.
- **En ceros:** enseña qué se va y qué se queda. Pide escribir el nombre del negocio y después el PIN de administración.
- Se encuentra desde el buscador de Configuración, con cuatro ajustes. En la versión ligera va la misma caja, de frente.

- Pruebas: 649 de 649 de pantalla (9 nuevas), tipos en 0. Vista en computadora, tablet y teléfono, de día y de noche.
- **Falta:** es de ejemplo. «En ceros» sólo se cuenta, no borra nada; tampoco se guarda todavía el respaldo de antes; las ventas salen por día. Lo de verdad lo hace el servidor, y ahí se decide desde cuándo ya no se ofrece.

## 24 de diciembre de 2026 · Motor: almacén, recetas, compras y gastos (P18 a P22), apagado

El motor ya sabe llevar el inventario, contar, anotar lo que se echó a perder, costear recetas, recibir notas, anotar gastos y pagar a proveedores. **La pantalla publicada todavía no lo llama.**

**Lo que cambió respecto del viejo**

| Tema | En el viejo | Aquí |
|---|---|---|
| Corregir | Se captura otro ajuste | Todo es una operación y se deshace completa con el movimiento contrario. Quien la hizo, solo, en media hora; después, con el PIN de gerencia |
| Contar | Se abre una toma y se aplica al final | Cada insumo contado ya vale, y se compara contra lo que había en ese instante |
| Receta | Un renglón por insumo, sin salsas | Preparaciones que se usan en muchos platillos, también dentro de otra |
| Costo | Sin costo se guarda cero, y parece gratis | El mismo promedio exacto; sin costo es «falta», no cero |
| Mínimo | Se teclea insumo por insumo | Sale de lo que se gasta y de cuándo vuelve el proveedor. Si se escribe a mano, manda ése |
| Compra | Se llena desde cero y la deuda va aparte | La nota llega propuesta; existencia, costo, caja y deuda van en una sola transacción |
| Por pagar | El pago en efectivo no salía de la caja | Sale de la caja elegida. Con deuda, un proveedor no se archiva |
| Gastos fijos | Una plantilla que hay que acordarse de abrir | Aparecen el día que tocan, siempre se confirman y no se anotan dos veces |

- **Las cuentas viven una sola vez**, en `packages/domain/src/inventario`: las usan el motor y la pantalla.
- **Pagar del cajón cuenta para el límite de la caja** (de fábrica, $500 por turno), junto con los retiros. Pasado eso, PIN de gerencia.
- **Donde se cuenta a ciegas**, Por pagar y la nota propuesta ya no dicen cuánto efectivo hay.
- **Dos insumos que eran el mismo** se unen y se separan. El nombre del que se fue ya es el del que se quedó, en notas y recetas. Si ya se contaron juntos, primero se deshace ese conteo; `insumos-unidos` dice qué está unido y qué hay que deshacer.
- **El primer conteo de un insumo** dice lo que había: nunca sale como faltante ni como sobrante.
- **Una operación, un conteo y un pago no se cambian ni se borran**: la base no se lo permite a la app.
- **Caja:** nadie cobra ni regresa dinero en la caja de otra sucursal, tampoco la dueña sin aparato (`caja/elegir.ts`).
- **Las pruebas con base entran con el rol de la app**, no con el dueño: si a una tabla le falta un permiso, se ve.
- **El rol de la app** (migración 519): el permiso para las sesiones se había dado a mano en la base de verdad y no estaba escrito. Una base hecha sólo con las migraciones no dejaba entrar a nadie. Ahora queda escrito, y si falta, el motor lo dice al arrancar.
- **Migraciones 520, 521 y 522.** Sólo agregan. Van antes de publicar un motor con este código: el arranque avisa si faltan.
- **37 acciones nuevas**, cada una con permiso, transacción, clave de intento y auditoría.

- Pruebas: 963 sin base y 556 con base; tipos en 0. Las 37 acciones por HTTP con el motor empaquetado, 15 comprobaciones.
- **Falta:** descontar el inventario al mandar a cocina, dónde guardar las fotos de las notas, y conectar las pantallas.

## 24 de diciembre de 2026 · Día dice qué hay por atender

En **Día**, una línea bajo el titular dice lo que espera a alguien: el corte de otro día sin hacer, las cajas abiertas y los insumos que se acaban. Si no hay nada, no sale.

- Las cajas llevan a Corte. Los insumos se despliegan con lo que queda y hasta cuándo alcanza.
- En «Ayer» no sale.
- Pruebas: cuatro nuevas en `por-atender.test.mjs`; con todo lo demás, 644 de 644 de pantalla y 912 del motor. Vista de día en computadora, 390 y 320; de noche en computadora y 390; ligera en computadora.
- **Falta:** los insumos son de ejemplo hasta que esté Inventario.

## 24 de diciembre de 2026 · Avisos y sonido

En **Configuración → Avisos y sonido** se dice quién se entera de cada cosa y con qué suena. Al tocar un aviso, la campana de recepción lo hace sonar y sale el gafete de quien se entera.

- **Seis avisos:** una mesa llama, piden la cuenta, platillo listo, entra una comanda, se acaba un insumo y falta dinero en un corte. Cada uno sólo se puede dar a quien le toca, o a nadie.
- **Y si no va:** en 2 o 5 minutos se entera también gerencia.
- **Sonido:** la voz (Seda, Cine o Sound Lab) es una para todo el negocio; qué tan fuerte suena es de cada aparato. «Así suena un turno» toca ocho sonidos seguidos.
- Todo se guarda solo y se deshace. Se encuentra desde el buscador de Configuración, con cinco ajustes. En la versión ligera va la misma campana, de frente.

- Pruebas: 640 de pantalla (5 nuevas) y 912 del motor, tipos en 0. Vista en computadora, dos terminales, tablet y dos teléfonos, de día y de noche: nada se sale de lado y todo se lee.
- **Falta:** se guarda en este aparato y todavía no decide a qué aparato le llega cada aviso, ni sube a gerencia, ni calla el celular del cliente: eso lo hace el servidor.

## 24 de diciembre de 2026 · P28, Códigos de las mesas

En **Portal QR → Códigos de las mesas**, o tocando el acrílico, cada mesa tiene su acrílico con su código, listo para imprimirse.

- **El código no dice el número de la mesa:** lleva una llave de 14 letras y números. Es de la mesa y no de su número: si a la 5 le ponen 30, su código abre la 30.
- **Una mesa nueva ya trae el suyo.** El botón negro sabe cuáles faltan por imprimir.
- **Cambiar el código** cierra el de antes en ese momento. Se puede deshacer.
- Se elige el color, la forma, la medida y qué más va impreso. El color se oscurece solo si no se alcanzaría a leer.
- **Se imprimen en hojas carta**, varios por hoja, según la medida.
- Los códigos de antes, con el número, siguen abriendo.
- La dirección de los códigos va tras la misma puerta que lo demás del sitio.
- La versión ligera lleva los acrílicos planos, sin 3D.
- Pruebas: 11 propias, 635 de pantalla y 912 del motor, tipos en 0. El motor no se toca. Los 22 códigos de la hoja se leyeron con el lector del punto de venta. Vista en computadora y teléfono (390 y 320), de día, de noche y en ligera.
- **Falta:** el servidor. Mientras tanto las llaves viven en este navegador y **un código impreso no le abre todavía a un cliente**. También una impresora de verdad, un teléfono de verdad y otros navegadores.

## 24 de diciembre de 2026 · Cocina: las tarjetas trabajan mejor, y la vista por estación queda como opción

**Las tarjetas de comanda se ven igual que siempre.** Lo que cambia es lo que hacen cuando alguien elige su estación:

- **Recuerda la estación:** el aparato abre donde se quedó, con su orden.
- **«Todo listo» se puede deshacer.** Marcar un platillo sigue siendo un toque, y otro toque lo regresa.
- **La mesa que se completa sale sola** a los cinco segundos, con aviso y «Deshacer». En «Todo» se sigue sacando con «Sale».
- **Primero lo que falta:** lo que una estación ya terminó pasa detrás de lo que todavía debe.
- **Lo cancelado se quita con un toque.** Si se canceló la comanda entera, se cierra y nadie la espera en el pase.
- **Voz, sonido y aviso** sólo de lo que le toca a esa estación.

**Vista por estación, apagada de fábrica.** Se prende en **Configuración → Cocina → Vista**. Prendida, quien elige Brasa, Línea o Barra ve sus papeles en un riel, con el pase a un lado; quien elige «Todo» sigue en tarjetas. En la versión ligera siempre son tarjetas. Se encuentra desde el buscador de Configuración.

- Pruebas: 624 de pantalla (16 nuevas) y 912 del motor, tipos en 0.
- **Falta:** con el motor encendido no sale todavía la vista por estación; las tarjetas sí tienen lo demás.

## 24 de diciembre de 2026 · Catálogo e insumos

En **Configuración → Catálogo e insumos** se dice cuánto trae lo que se compra, con qué motivos se cancela o se descuenta, y cuándo avisar que algo se acaba. Lo que se elige cae en una báscula y los números corren.

- **Medidas:** se escribe como se dice, «costal de cebolla 20 kg», y la báscula lo marca. Se cambia escribiendo encima.
- **Motivos:** merma, cancelar, descuento y cortesía, cada uno con los suyos y cuántas veces se usó. Lo que se escribe aquí ya es lo que se ofrece al **cancelar**, **invitar** y **descontar**, con los más usados primero. El último de cada uno no se quita.
- **Avisos:** uno para todo, «avisa cuando quede para 2 días», con lo que de verdad se gasta.
- Todo se guarda solo y se deshace. Se encuentra desde el buscador de Configuración, con seis ajustes. En la versión ligera va la misma báscula, de frente.
- El movimiento de los objetos en 3D queda en una pieza (`maqueta/escenario.ts` y `ui/en-tres-d.tsx`), que también usarán Avisos y Datos.

- Pruebas: 608 de pantalla (11 nuevas), tipos en 0. Vista en computadora, dos terminales, tablet y dos teléfonos, de día y de noche: nada se sale de lado y el peor texto queda en 5.4:1.
- **Falta:** se guarda en este aparato; al servidor le toca «Motor». La merma todavía no tiene dónde usarse (Inventario), y el aviso y «Lo que se acaba sale de la carta» se guardan, pero no hacen nada hasta que haya existencias.

## 24 de diciembre de 2026 · P08, Portal QR, su configuración

En **Configuración → Portal QR** se decide cómo se ve y qué deja hacer el portal del cliente. El teléfono del centro trae adentro el portal de verdad: lo que se cambia a la derecha se ve ahí en ese momento.

- **Diseño:** los cuatro diseños, su color, su letra y su fondo. En «Lo demás» están las esquinas, el logo y la portada. Si un color no se alcanza a leer, la letra se aclara o se oscurece sola.
- **Carta:** el saludo, el orden de las secciones, el color de cada una, cuáles salen y qué se enseña de cada platillo.
- **Pedido:** si el cliente sólo ve la carta o también pide, quién manda el pedido a la cocina y si puede llamar a su mesero.
- **Cuenta:** pedirla, propina y opinión. La propina se decide en **Ventas y cobro**; aquí sólo se lee cómo quedó.
- **Apagar el portal** deja una sola frase: «Pide la carta a tu mesero». Lo elegido se conserva.
- Todo se guarda solo y se deshace ahí mismo. Un portal que ya está abierto cambia sin recargarse.
- La versión ligera lleva el teléfono plano, sin 3D.
- Pruebas: 597 de pantalla, tipos en 0. El motor no se toca. Vista en computadora y teléfono (390, 360 y 320), de día, de noche y en ligera.
- **Falta:** el botón «Códigos de las mesas», que llega con P28; un teléfono de verdad y otros navegadores; y el servidor: hoy lo elegido vive en este navegador.

## 24 de diciembre de 2026 · Pestañas claras

De día, las pestañas que van sobre el fondo llevan un carril claro: Mesas, Día, Negocio, Cocina, Retiros y corte, y Ventas y cobro. Las que van dentro de una tarjeta y las de noche no cambian.

- **Se conservan las dos.** Vienen claras; en el panel de la demostración, **Tarjetas y vidrio → Pestañas**, se regresa a las de color.
- **La animación es la misma:** la gota de vidrio se desliza igual, y se comparó contra la versión publicada.
- «Abierto», en Día, y «Todo en tiempo», en Cocina, pasan a un verde casi negro.

- Pruebas: 593 de pantalla y 912 del motor, tipos en 0. Medido en pantalla en las seis paletas, computadora y teléfono: 244 textos de pestañas, el peor queda en 6.0:1 (antes, 2.8).
- «Abierto» pasa de 1.9 a 4.8:1 en Uva, que es la más difícil.

## 23 de diciembre de 2026 · Textos chicos más oscuros

De día, las letras chicas de todo el punto de venta pasan a un gris más oscuro. De noche no cambia nada.

- **La entrada con PIN conserva su gris:** se comparó pieza por pieza, de día y de noche, y es la misma.
- El portal del cliente usa sus propias tintas y tampoco cambia.

- Pruebas: 591 de pantalla y 912 del motor, tipos en 0. Medido en pantalla en las seis paletas, computadora y teléfono: de 564 textos chicos, los que quedaban abajo de 4.5:1 pasan de 179 a 8.
- **Falta:** esos ocho son las pestañas de arriba a la derecha («Salón, Terraza, Barra» en Mesas y «Ayer» en Día) con las paletas Uva y Eléctrico. Ahí el fondo es muy vivo y no lo arregla ningún gris: hay que aclarar el riel de las pestañas.

## 23 de diciembre de 2026 · El reloj de las reservas

En **Mesas → Reservar**, la hora se elige girando un reloj de ruleta. Antes eran cinco botones con horas fijas.

- **Se gira dos veces:** primero la hora y, al parar, pasa sola a los minutos, de 5 en 5. La hora completa se lee al centro.
- Abre con una hora ya puesta: la siguiente media hora que dé tiempo. Lo que ya pasó o cae fuera del horario de «El negocio» va apagado y la rueda no se detiene ahí.
- La última hora es cinco minutos antes de cerrar. Si ya cerró, el botón dice «Hoy ya no hay horas».
- También se tocan las casillas y se usa con el teclado. Con calma no hay vuelo.
- Es una pieza nueva de la Vitrina, «Reloj de ruleta».

- Pruebas: 588 de pantalla y 912 del motor, tipos en 0. En navegador: computadora, noche, 390, 320, ligera y con calma.
- **Falta:** un aparato de verdad, lector de pantalla y otros navegadores. La reserva es para hoy: todavía no lleva fecha.

## 23 de diciembre de 2026 · P23, Para llevar

Pantalla nueva en el menú: cada pedido para llevar es una bolsa con su número, su nombre y su hora. Al frente queda la que más urge.

- **Se toma, se cocina y se cobra con lo de siempre:** Orden, Cocina y Cobrar la tratan como una cuenta más. En Cocina su comanda trae la bolsa, el nombre y la hora.
- **Sale sin propina puesta** y con el IVA como esté el negocio; de fábrica, apagado. Quién cobra y con qué sale de Ventas y cobro.
- **Se entrega** desde la repisa o desde el recibo, con «Deshacer».
- **Cancelar una ya pagada cancela su ticket:** sale del corte y del cajón con su propina. Con una parte pagada no se cancela la bolsa: primero su ticket. Si una parte se cobró en otra caja, primero se cancela allá.
- **La última caja abierta no cierra con bolsas por pagar**, aunque nadie las haya abierto. Corte dice cuántas faltan y lleva a ellas.
- Una bolsa abierta no cuenta como mesa en Mesas ni en Inicio, y mover el mapa no la toca.
- En teléfonos de menos de 386 de ancho, la barra de abajo ya son seis botones: el elegido va sin nombre.

- Pruebas: 583 de pantalla y 912 del motor, tipos en 0. Dinero, con cuentas al azar: 699 con 1,519 cobros en la revisión, y 480 con 1,029 cobros ya corregida; nadie paga dos veces ni de menos. La revisión encontró cinco fallas y las cinco se corrigieron con su prueba antes de publicar.
- **Falta:** un aparato de verdad, otros navegadores, la voz de cada estación con una bolsa y el servidor. Si una bolsa se cobró entre dos cajas y sólo se cancela lo de una, sigue diciendo pagada, con lo que queda. Los pedidos son de muestra y viven en memoria.

## 23 de diciembre de 2026 · P07, Cocina, su configuración

En **Configuración → Cocina** se deja puesto una vez a dónde llega cada platillo, a qué minuto se atrasa una comanda y si el aparato la lee en voz alta.

- **Estaciones:** se añaden, se nombran, se pintan y se quitan, hasta seis. Una parte de la carta se cambia de estación con un toque o arrastrando su platillo. Lo que nadie prepara va a la general, que no se puede quitar.
- **Tiempos:** el ámbar y el rojo se arrastran sobre los minutos. De fábrica, 8 y 14, como estaban.
- **Voz:** es de cada aparato y viene apagada. Sólo lee con Cocina abierta.
- Todo se guarda solo y se deshace ahí mismo.
- **La Cocina de diario no cambia:** sigue en tarjetas. Sus estaciones y sus minutos salen ahora de aquí. Una comanda conserva la estación con la que se mandó, aunque después se mueva la carta o se quite la estación.
- Los papeles por estación (P29) no van en esta entrega.

- Pruebas: 564 de pantalla y 912 del motor, tipos en 0. Cocina de diario comparada contra la publicada en 35 vistas: mismo texto en todas; 33 idénticas punto por punto y 2 con un tono de diferencia que no se ve. Repetida aparte en 27 vistas: 22 idénticas y 5 con diferencias que no se ven; la publicada contra ella misma varía igual en 8 de 27.
- **Falta:** un aparato de verdad, la voz en un aparato de verdad, lector de pantalla y otros navegadores. El gris de los textos chicos de día queda bajo de contraste en todo el sistema, no sólo aquí. En un teléfono de 320, el botón de estaciones de Cocina se sale 33 puntos, igual que antes.

## 23 de diciembre de 2026 · La meta del día, sin límite

La barra de la meta, en **El negocio**, ya no se topa en $100,000. Es una regla que se desliza bajo una marca fija y no se acaba.

- Despacio va de $500 en $500. Con prisa se aleja y cada raya vale más. Tocando la cifra se escribe exacta, hasta ocho cifras.
- Lo más bajo deslizando es $500. Un alfiler marca lo que se vendió ayer.
- Es una pieza nueva de la Vitrina, «Regla sin fin». Con calma o en la ligera se queda donde la deja el dedo.

- Pruebas: 551 de pantalla y 912 del motor, tipos en 0. En navegador: computadora, terminales, tableta, 390, 360 y 320, noche y ligera, con metas de $5,000, $250,000 y $2,000,000, también en el medidor de Día.
- **Falta:** un aparato de verdad, lector de pantalla y otros navegadores. En Día, con la meta ya cumplida, el texto de abajo todavía dice que va a llegar.

## 23 de diciembre de 2026 · P03, Ventas y cobro

Cómo se cobra, visto en una cuenta de $100: propina, descuentos, quién cobra y el IVA. Se abre en Configuración → Ventas y cobro.

- **El IVA viene apagado.** Encenderlo, cambiarlo o quitarlo pide el PIN de administración. Se ve en el papel antes de guardarse, y las cuentas abiertas no cambian.
- **Propina:** con cuánto sale puesta, qué tres porcentajes se ofrecen y quién la elige. El teléfono del cliente ofrece los mismos, y ninguno si está apagada o en «Sólo caja». Lo que la mesa ya eligió se respeta.
- **Descuentos:** hasta cuánto da cada puesto sin PIN. Lo que estaba en el panel de la demostración se pasó aquí.
- **Aviso con «Deshacer»:** en teléfono quedaba detrás de la comanda. Ya queda encima, también el de una cortesía.
- La tarjeta «Primera vez en…» ya cabe en teléfonos de 320 y 360.
- **Cobrar con un pedido a medio camino.** Desde el portal (P26), un pedido del teléfono que llegaba durante el cobro cerraba la mesa sin cobrarlo o, con tarjeta, anotaba de más en el Corte. Ahora se cobra lo que había al tocar Cobrar; si falta algo, la mesa sigue abierta y dice cuánto. Si se salen de la pantalla con el pago ya recibido o la tarjeta ya aprobada, se anota igual.
- De la revisión: la hoja de descuento dice el total con IVA, el teléfono muestra lo que falta según la caja, y con «Sólo caja» el mesero que ya estaba en Cobrar sale a Mesas.

- Pruebas: 547 de pantalla y 912 del motor, tipos en 0. En navegador: día, noche, 390, 360, 320 y ligera; propina de fábrica en Cobrar, propina en vivo del cliente e IVA. Abrió 16 de 16 veces, sin la caída que se vio una vez de noche y que sigue sin explicación.
- **Falta:** un aparato de verdad. Antes de conectar una terminal real: si se salen mientras el banco contesta, el cobro debe guardarse y retomarse al volver.

## 23 de diciembre de 2026 · Servidor, entrega 7: pagos en partes, propinas y corte

**Está apagado.** El sitio publicado no tiene la base conectada y las migraciones 509 a 512 no se han aplicado en la nube.

- **Pagar en varias veces.** Cada pago se guarda cuando ocurre y el servidor sabe cuánto falta. Si la terminal cobró y el pago no entró, queda anotado para regresarlo.
- **Devolver un pago** vuelve a repartir lo que falta entre quienes no han pagado. Ninguna cuenta se cierra si lo pagado no suma su total.
- **Propina de cada quien:** cuánto se le debe, qué se le dio y quién lo hizo. Al cerrar se aparta la que está en efectivo en ese cajón, y si no alcanza lo dice.
- **Cerrar la caja** con 50 centavos o más de diferencia pide el motivo.
- **Permisos:** el límite de retiro, quién paga y quién cancela piden el PIN de la dueña o de administración.
- **Ventas y cobro:** guarda la propina, los topes de descuento, quién cobra y el IVA de cada negocio. Una cuenta conserva el IVA con el que empezó.

- Del viejo: guardaba todos los pagos juntos al final, no sabía de quién era cada propina y cerraba con faltante sin preguntar. Se rescataron sus reglas; esas tres partes se hicieron de nuevo.
- Revisión de dinero: tres fallas, una grave (devolver un pago después de dividir cerraba cobrando de menos). Corregidas y vueltas a revisar: 88 historias al azar con dos cajas, sin fallas.
- Pruebas: 912 sin base y 463 con base, tipos en 0.
- **Falta:** que el sistema viejo abra una caja cerrada aquí, y que la pantalla de Cajas mande el PIN y muestre si falta para el equipo. Van al conectar.

## 23 de diciembre de 2026 · P32, la carta con foto

Los platillos de Orden pueden llevar su foto. Se elige una vez para todo el negocio en **Negocio → Carta**, «Fotos en Tomar orden»: Con foto, Desenfoque (sólo sus colores) o Sin foto.

- **La muestra abre con foto.** Un negocio de verdad empieza sin ellas y las enciende cuando tenga las suyas. El que ya era suyo no cambia solo.
- La foto se deshace antes de llegar al texto, así que nombre y precio se leen sobre cualquiera. El platillo sin foto lleva el color de su sección, sin dejar hueco.
- La caja de «Personalizar» también la lleva. Si la foto no llega, se queda su color.
- Son 14 fotos con licencia libre. Autores y licencias, en `docs/FOTOS.md`.

- Pruebas: 458 de pantalla y 859 del motor, tipos en 0. En navegador: día, noche, 390, 360, 320 y ligera; sumar, personalizar y las tres maneras. Contraste con foto: 4.84 el menor.
- La primera corrida del motor dio una falla por tiempo: una prueba que lee las migraciones pasó de 5 segundos. Sola tarda 0.1, y la suite completa pasó al repetirla.
- **Falta:** un aparato de verdad. Subir las fotos propias llega con P17. En desenfoque y sin foto, las marcas de Betabel de noche quedan en 4.57, como ya estaban.

## 23 de diciembre de 2026 · P26, el portal del cliente, construido con cuatro diseños

El cliente lee el código de su mesa y desde su teléfono ve la carta, pide con los demás, llama a su mesero, pide la cuenta y dice cómo estuvo. En la muestra se abre en `/morphiqpos/portal?mesa=7`.

- **Cuatro diseños:** «A color» (de fábrica), Carta impresa, En grande y De barra. Se elige con `&diseno=`; la pantalla para personalizarlo es P08, ya aprobada y en construcción.
- **Sigue a la cuenta, no al número de mesa.** Con mesas unidas se cobra en la que lleva la cuenta. Si la mudan, el teléfono va con ella y lo dice. Un código que ya no existe no deja pedir.
- **Nadie recibe lo de otros.** Sólo se sienta quien lee el código. Una página que quedó abierta se queda en «Esta cuenta ya se cerró» y no recibe nada de los siguientes. En una mesa que nadie ha abierto, con 15 minutos sin tocar se borra lo juntado.
- **En Mesas:** la mesa late cuando quieren pedir. Si está libre, ofrece abrirla. **En Cobrar:** la propina que eligió el cliente llega puesta, aunque Cobrar ya esté abierto, y la caja la puede cambiar.
- **Un pedido no se da por recibido si el punto de venta no lo tiene.** Lo agotado o con precio nuevo se dice antes de enviar.
- El portal es una página aparte: al punto de venta le suma 9.5 KB comprimidos.

La revisión de quien no lo construyó encontró once fallas, cinco graves (mesas unidas, mesa libre, código viejo, cuenta mudada y alergia sin guardar). Están corregidas. Al cerrarlas salieron otras de privacidad: tres en la misma vuelta y una más en la segunda revisión, la de la página que se queda abierta. Todas llevan prueba.

- Pruebas: 450 de pantalla y 859 del motor, tipos en 0. En navegador, sobre la copia que se publica: la cuenta completa, sentarse, pedir entre dos teléfonos, letra al doble, contraste y teclado en los cuatro diseños, y 24 aperturas seguidas del punto de venta.
- **Falta:** un teléfono de verdad, Safari y otros navegadores. **En la muestra, el teléfono sólo se conecta con el punto de venta abierto en el mismo aparato;** entre aparatos llega con el servidor. La calificación se guarda, pero todavía no hay dónde leerla.

## 23 de diciembre de 2026 · Servidor: monto fijo de cada caja, IVA por cuenta y quién cobró

**Sigue apagado.** Nada se aplicó en la nube: las migraciones 505 a 508 sólo agregan columnas.

| Pieza | Qué se trajo y qué cambió |
|---|---|
| Cajas | Cada una guarda su monto fijo; lo pone el servidor al abrir. Cambiarlo no toca un turno abierto |
| IVA | Sin nada guardado es 0. Quien ya tenía 16 % lo conserva. Cada cuenta guarda el suyo al abrirse |
| Para llevar | Se cobra y sale a cocina en la misma operación, o no pasa ninguna de las dos |
| Cobros | Cada pago guarda quién lo cobró. El corte lo dice por persona |
| Permisos | El puesto se revisa antes que los datos. Lo de otra sucursal contesta como si no existiera |

- Pruebas: 859 sin base y 333 con Postgres desde cero. Se descompuso el código en 46 lugares para ver si las pruebas lo notaban: 44 a la primera, y las otras 2 ya tienen la suya.
- Lo revisó quien no lo escribió, también con base: dos aparatos cobrando a la vez el mismo pedido, 12 vueltas, siempre entró un solo cobro.
- **Encontró cuatro fallas que se corrigen en la siguiente entrega, antes de conectar Ventas y cobro:** una cuenta sin IVA anotado cambia si se mueve el ajuste; un corte ya hecho cambia su renglón de IVA; con dos cajas abiertas, el mesero no puede cobrar solo; y bajar el tope recorta un descuento ya dado.
- **Al encenderlo:** primero las migraciones y luego el código. Mientras viva el viejo, no tomar para llevar aquí donde se cierre con él: no los ve al cerrar.

## 23 de diciembre de 2026 · P05, «Cajas», construida, y el IVA apagado de fábrica

**Cajas** (Configuración, Cajas)
- **Con cuánto abren, puesto una vez.** Un monto para todas, o el suyo a cada una. Abrir caja lo trae puesto; si el último corte dejó otra cantidad, lo dice.
- **Agregar, quitar, ordenar, color y nombre.** Hasta cuatro. Todo se deshace. Al quitar una que se quedó con dinero, dice cuánto. No deja quitar la última con mesas sin cobrar.
- **Retiros y corte.** Hasta cuánto se saca sin PIN, quién paga a proveedores, quién cancela lo ya enviado a cocina y la comisión de la terminal.
- Los retiros, el corte y el papel obedecen esas reglas. Dos ventanas abiertas ya no se borran los cambios entre sí.

**El corte cuadra y se explica**
- **«Debe haber» suma las propinas en efectivo,** que sí están en el cajón. En la demostración pasa de $11,414.50 a $12,822.00. La comisión se calcula sobre lo que pasó por la terminal, con propina: de $1,028.28 a $1,141.40.
- **Lo contado se reparte** en propinas del equipo, fondo de mañana y banco, y siempre suma lo contado (decisiones 25 y 26).
- **El papel trae los renglones** con los que se rehace la cuenta.
- Una mesa dividida que se cobra en dos cajas se cancela por partes: cada una devuelve lo suyo. Era el faltante de la cuenta dividida.
- Una mesa con todo de cortesía ya se puede cobrar, en $0.
- Si algo cambia en la caja mientras se cierra, no cierra y lo dice. Un descuento conserva el tope con que se dio, y si se quita solo, el aviso lo dice y se puede deshacer.

**El IVA** no sale en Orden, Cobrar, el ticket, la precuenta ni el corte (decisión 19). El total es el mismo.

**Dos fallas que ya estaban publicadas, corregidas:** un descuento en dinero sobrevivía al quitar platillos y podía dejar la cuenta en cero; y «Caja y gerencia», en el engrane, la podía cambiar cualquiera.

- Lo revisó, por separado, quien no lo construyó: el dinero (159 historias de varios días al azar, con dos cajas, 11,465 revisiones sin una diferencia) y las pantallas. Lo que encontraron está corregido.
- Pruebas: 277 de la pantalla y 814 del motor; otras dos se saltan hasta que suba su parte del servidor. En el navegador, computadora, tableta acostada y teléfono, de día, de noche y en la ligera.
- **Falta:** aparatos de verdad, lector de pantalla y otros navegadores. El motivo de reabrir un corte se guarda, pero todavía no sale en el papel. Todo vive en el aparato hasta encender el servidor.

## 22 de diciembre de 2026 · P06, «Mapa de mesas», construida, y la cuenta dividida que se cobraba doble

**El mapa de mesas**
- **Se arma con el dedo o el mouse.** «Añadir mesa» la acomoda sola en el primer hueco. Se arrastra, se jala de la esquina para cambiar su tamaño y las sillas salen de las personas. Todo se deshace.
- **Pisos en pestañas.** Una sección puede salir a su propia pestaña o quedarse en la misma vista. Una mesa se lleva a otro piso soltándola en su pestaña. Si en un piso que no se ve piden algo, su pestaña lo dice.
- **Mesas se ve igual que antes.** Lo único nuevo es «Editar», que sólo ven la dueña y la gerencia. Con «Editar» escondido son los mismos píxeles en computadora, tableta y teléfono, de día, de noche y en la ligera. Queda una diferencia en la tableta de pie de noche: el degradado de una tarjeta varía un nivel de 255 y no se encontró la causa.
- **Se puede editar durante el servicio.** Una mesa con cuenta se mueve, pero no se quita ni pierde la silla de alguien sentado, y se explica por qué.
- **Nombre propio.** Si una mesa se llama «Privado», así sale en Orden, Cocina, Cobrar, los papeles, el corte y los reportes, y no pierde sus minutos.
- **Sin mesas,** Orden y Cobrar lo dicen y llevan al mapa.
- Lo revisó alguien que no lo construyó: quince fallas, todas corregidas (una es la de la cuenta, abajo). Se guarda en el aparato; con el servidor será para todos.

**La cuenta dividida (falla que ya estaba publicada)**
- **Qué pasaba:** al dividir, cobrar una parte, salir de Cobrar y volver, pedía otra vez la cuenta completa. Las partes pagadas vivían sólo en la pantalla.
- **Qué se hizo:** viven en la sesión, con la mesa. Aguanta mudarla, unirla, cambiarle el número, pedir algo más o cancelar ese ticket. Mesas dice «Falta por cobrar» y el corte cuenta cada peso una vez.
- **También:** al dividir por platillos, a quien no debía nada le podían salir −$0.01 o $0.01. Ya no, y las partes siempre suman el total.

- Pruebas: 152 de la pantalla y 814 del motor. En el navegador, una mesa nueva de principio a fin y una cuenta en tres partes, en computadora y teléfono.
- **Falta:** probarlo en una tableta y un teléfono de verdad, con lector de pantalla y en otro navegador. «Reservas y meseros» no se construyó: falta el motor. Si dos partes se cobran en cajas distintas, cancelar en una cancela las dos: se corrige con Cajas (P05).

## 22 de diciembre de 2026 · Servidor: orden, cocina, cobro, caja, corte, cajas y mapa

El restaurante completo por el lado del servidor. **Está apagado:** el sitio publicado no tiene la base conectada y las migraciones 500 a 504 no se han aplicado en la nube.

| Pieza | Qué se trajo y qué cambió |
|---|---|
| Venta y cuenta | Revisado pieza por pieza. El descuento en % nunca pasa del tope de quien lo puso. Unir mesas conserva la cuenta con consumo y su descuento |
| Cobro y cancelación | Una parte de $0 ya no atora la cuenta. Cancelar un cobro con la propina ya entregada avisa. Una cuenta cobrada sin pagos no se cancela en silencio |
| Propinas | Lo entregado se anota aparte y no se puede cambiar ni borrar. Dos cajas a la vez no entregan la misma propina |
| Caja y corte | El PIN de gerencia se pide en la caja de otro aparato. Después del último corte no se puede pedir hasta abrir una caja. Un corte corregido guarda cómo estaba |
| Retiros | Piden PIN desde la cantidad, no arriba de ella; con 0, siempre, y también si la cantidad está dañada |
| Cajas y mapa (P05, P06) | Hasta cuatro cajas por sucursal. El mapa se guarda en un solo paso; si otra persona lo cambió, no se encima |

- Revisado dos veces por alguien que no lo escribió, con varias cajas trabajando a la vez: siete fallas, corregidas y vueltas a probar. En la segunda vuelta, sólo menores.
- Pruebas: 814 sin base, 267 con Postgres desde cero, 94 de la pantalla. Las migraciones se deshacen y se reaplican sin perder nada.
- **Falta:** aplicarlas en la nube, probar la función publicada y un aparato de verdad. Si muchos cambios chocan a la vez en las mismas mesas, puede contestar «Algo falló» en vez de «alguien más la movió»; no guarda nada a medias.
- **Antes de encenderlo:** la propina se entrega en un solo sistema, el viejo o éste, porque el viejo no ve lo que entrega el nuevo. Y se cuenta la propina vieja sin liquidar, que el primer día saldría toda como pendiente.

## 22 de diciembre de 2026 · La primera entrada tarda menos

- **Qué pasaba:** la primera vez que un navegador abría el punto de venta, se quedaba quieto unos segundos después del PIN. Es lo que Windows tarda en preparar el vidrio. Las siguientes veces entra al instante.
- **Qué se hizo:** el vidrio se empieza a preparar mientras se ve el PIN, sin esperarlo. La pantalla de entrada se ve igual.
- **Medido en una computadora cargada** (mediana de cinco): con el PIN a los 3 segundos, de 14.9 a 9.2 s; tecleado enseguida, de 15.7 a 13.1 s; a los 12 segundos, 2.2 s, que es lo normal.
- **Excepción anotada:** `engine.ts` es del kit, que no se edita. Aquí sólo se le agregó una función (`prepareGlassEngine`), porque desde afuera no se podía. El dibujo del vidrio no cambió.
- **Todavía no:** quien teclea el PIN de inmediato sigue esperando. Falta medirlo en una tableta y en un teléfono de verdad.
- **P06, el mapa de mesas,** quedó aprobado. Sus imágenes y su boceto están en `docs/pantallas/P06-salon/`.

## 22 de diciembre de 2026 · P24, «Abrir caja», construida, y lo que le faltaba a «El negocio»

**Abrir caja**
- **Sin caja abierta no se cobra.** Cobrar y Corte enseñan los cajones: el de este aparato bajo la pantalla y los demás apilados, con las iniciales de quien los tiene. Se elige la cantidad y el cajón se llena con esos billetes.
- **Cada caja lleva su propio turno, su fondo y su corte.** Antes la demostración sólo sabía de una.
- **La caja de otro** se puede traer a este aparato con permiso de gerencia, y deshacerlo. El turno sigue siendo de quien la abrió. Con una caja abierta aquí, no se trae otra.
- **La que se quedó abierta de ayer** no cobra hasta hacer su corte. Mientras, se puede usar otra. Al cerrar sale «Abrir la de hoy».
- **En Corte**, el botón «Cajas» enseña cómo están todas.
- **Versión ligera:** el mismo mostrador de frente, con un dibujo de día y otro de noche. También es la que sale sin tarjeta de video.
- **Para verla:** panel de la demostración → «La caja al empezar».
- **Corregido al probar:** un turno nuevo podía repetir el número de corte y contar cobros del anterior. Y un error que ya venía en la pantalla original: salir de Corte mientras el papel empezaba a imprimirse dejaba una falla escondida.
- **Otra persona del equipo la revisó y encontró ocho fallas, ya corregidas y probadas.** La seria: desde «Cajas», «Hacer el corte» podía abrir el de otra caja. También: escribir después de tocar una cantidad se le pegaba a la anterior; un mesero podía reabrir una caja sin gerencia; Inicio decía «cerrada» con otra caja cobrando; y deshacer un movimiento no hacía nada si ya se había cambiado de caja.
- **Todavía no:** «Cargando» y «Sin red, por guardar» llegan al conectar el servidor. Agregar y quitar cajas, y fijar una sola vez con cuánto abren, van en P05.

**El negocio, lo que faltaba**
- Correo y horario; el logo que ya trae el nombre; quitar el logo; aviso si no se lee en el ticket, si el archivo no sirve (hasta 5 MB) o si no se pudo guardar.

**La costura con el motor**
- Lo que hacían las pantallas con sus datos se partió en `src/site/datos/`: una salida es la demostración y la otra, el servidor. Se escoge al construir (`MOTOR=1`) y está **apagada**: en lo publicado no sale ni una petición al motor.
- Encendida y en pruebas, ya se entra con PIN y se ven las mesas de la base. Lo que todavía no tiene comando lo dice; nada finge guardarse.

**Sin comprobar:** un teléfono, una tablet y un lector de pantalla de verdad.

## 22 de diciembre de 2026 · P02, «El negocio», construida

- **Lo que se escribe se ve puesto.** Nombre, logo, dirección, teléfono y RFC cambian al momento la fachada, el ticket, la maqueta de la portada y lo que la app dice de dónde está. La meta cambia la de «El día». Se guarda solo, y «Deshacer» sale junto a lo que se tocó.
- **Un logo, tres fondos.** De una imagen salen el de fondo claro, el del letrero y el de una tinta para el ticket. Se le quita el fondo blanco y sólo se aclara u oscurece lo que se perdería. Tocar uno cambia sólo ése.
- **El ticket estrena cabeza** con el primer dato propio: logo o nombre, dirección, teléfono y RFC. Antes de eso sale igual que siempre, byte por byte. Lo que después se quite en «Ticket y folios» se queda quitado.
- **Versión ligera:** la fachada de frente, ya dibujada, con el nombre, el logo y la placa pintados encima. También es la que sale sin tarjeta de video, sin bajar el 3D. La portada ligera ya dice el nombre de cualquier negocio.
- **Las imágenes salen del mismo código:** `scripts/imagenes-maqueta.mjs` hace la maqueta, la maqueta sin letras y la fachada (42 en total). Las 14 de la portada no cambiaron.
- **Otra persona del equipo la revisó y encontró diez fallas, ya corregidas y con prueba.** Las que más se notaban: en el teléfono, Enter cerraba la hoja y la volvía a abrir; cambiar sólo el logo del ticket lo imprimía de otro tamaño; borrar el nombre y salir cambiaba el ticket; y si un logo no cabía, ya no se guardaba nada más. La térmica imprimía «?» en nombres como «Crêperie».
- **Probado aquí:** once tamaños de pantalla, de noche, ligera, sin tarjeta de video, con movimiento reducido y con un nombre de 56 letras; ticket en 80 y 58 mm, térmica, PDF y para compartir.
- **Todavía no:** lo guardado vive en este aparato hasta que se conecte el motor, y la hora en que cambia el día se guarda, pero aún no mueve ninguna cuenta. Correo, horario y quitar el logo llegaron después (arriba).
- **Sin comprobar:** un teléfono, una tablet, una impresora y un lector de pantalla de verdad.

## 22 de diciembre de 2026 · Motor, pieza 5: caja y corte

Fuente: el maestro, `edce1cd4`. Va en `packages/domain/src/caja`. Ninguna pantalla la usa todavía.

| Parte | Decisión | Por qué |
|---|---|---|
| Lo que debería haber | **Se rehace** | Cada cobro dejaba además un movimiento gemelo y el corte sumaba los movimientos: si uno fallaba, el corte mentía. Ahora sale de los pagos: fondo + efectivo cobrado con su propina − lo devuelto ± los movimientos |
| Cancelar un cobro | **Se rehace** | Con propina en efectivo, el viejo dejaba el cajón esperando dinero que ya se había devuelto. Y cancelar hoy una venta de ayer cambiaba el corte de ayer. Ahora se devuelve todo, con propina y por donde entró, y resta en la caja que lo devuelve |
| Movimientos | **Entra corregida** | Retiro, gasto, depósito, cambio, propina entregada y ajuste. El signo lo pone el tipo; no sale más de lo que hay. Deshacer anota el contrario, no borra |
| Propina que sale del cajón | Entra igual | Nunca más de la que se debe, sin importar si se cobró con tarjeta |
| Contar y cerrar | **Entra corregida** | Los billetes tienen que sumar lo contado, y para mañana no se deja más de lo que hay. Se puede cerrar con diferencia: queda anotada |
| Cuentas sin cobrar al cerrar | **Entra corregida** | Si la única caja abierta era de otro día y había una mesa sin cobrar, no se podía ni cobrar ni cerrar. Ahora la de otro día siempre se puede cerrar |
| Reabrir un corte | **Se rehace** | Corrige y no borra: el original se conserva y se ve qué cambió |
| Cancelaciones en el corte | Entra igual, sin base | Ninguna sale en dos cortes ni se pierde |

- **Quién puede:** abrir y cerrar, caja y gerencia (el mesero abre con PIN y no cierra). Retiro y cambio, caja sola; gasto, depósito, propina y ajuste, con PIN; gerencia, sola. Cancelar un cobro, mesero y caja con PIN. Reabrir, siempre con el PIN de la dueña.
- **Doble toque y dos aparatos:** abrir una caja abierta da error; cancelar un cobro ya cancelado no devuelve nada; un movimiento se deshace una sola vez. El comando debe tomar el candado de la caja.
- **Sin red:** no se cobra ni se corta; todo vale cuando el servidor lo acepta.
- **Qué arrastra:** `dinero`, `tiempo`, las formas de pago de `venta` y los errores.

**Lo que la pantalla hace distinto**

- «Debe haber» no cuenta la propina que entró en billetes.
- Redondea a 50 centavos lo que debe haber.
- «Deshacer» un movimiento lo borra, y deja poner para mañana más de lo contado.

**Se queda fuera:** corte de turno sin cerrar, eliminar un corte, lugares de caja, comisión de la terminal, crédito y otros giros.

## 22 de diciembre de 2026 · Motor, pieza 6: la cocina

Fuente: el maestro, `edce1cd4`. Va en `packages/domain/src/cocina`. Ninguna pantalla la usa todavía.

| Parte | Decisión | Por qué |
|---|---|---|
| Estados de un platillo | **Entra corregida** | Por empezar, en preparación, listo, servido, cancelado. Un toque tardío ya no da error: no hace nada |
| La comanda | **Se rehace** | Tenía su propio estado y se podía atorar: con un platillo servido, si se cancelaba el otro, seguía «nueva» para siempre. Ahora se calcula de sus platillos |
| La mesa | **Se rehace** | También se calcula de sus platillos. Si ya come y pide otra ronda, sigue comiendo, como en la pantalla |
| Regresar un platillo | **Nueva** | El viejo no lo tenía. Regresa lo que salió por error, o lo servido si la cuenta sigue abierta. Su reloj sigue desde que se mandó |
| Tiempos | De la pantalla | Desde que se mandó: a los 8 minutos hay que apurarse, a los 14 va atrasada. El negocio puede poner los suyos |
| Hasta cuándo se cambia | **Entra corregida** | La raya es mandarlo. Antes, se cambia o se quita solo; después, se cancela con motivo y PIN. Con la cuenta cerrada, nada |
| «Va después» | De la pantalla | Sale lo demás; si sólo queda eso, sale eso |
| Al cobrar | Entra igual | Lo listo se da por servido y lo que falta se sigue preparando. Para llevar espera a que lo recojan |
| A quién se avisa | **Entra corregida** | A quien lleva la mesa, como en el viejo, y también a quien lo mandó, como en la pantalla. A nadie más |

- **Quién puede:** mover, cocina y quien atiende el piso. Cancelar lo mandado, mesero y caja con PIN; gerencia, sin PIN.
- **Doble toque y dos aparatos:** el segundo toque no hace nada. Si otro lo mandó un instante antes, ya no se edita: hay que leerlo con la cuenta apartada.
- **Sin red:** reintentar manda la misma ronda, no otra.
- **Corte:** lo cancelado sale con su motivo; si ya se había hecho, como pérdida.
- **Qué arrastra:** sólo los errores y los permisos.

**Lo que la pantalla hace distinto**

- Cobrar borra de la cocina lo que faltaba preparar.
- Una comanda con todo cancelado se queda en la fila.
- «Regresar» también regresa lo servido de una cuenta ya cobrada, y la mesa sigue «comiendo».
- Lo regresado vuelve con todo marcado como hecho.
- El número de ronda sale de contar: dos aparatos a la vez pondrían el mismo a dos rondas distintas.

**Se queda fuera:** el informe de cuánto se desvía cada platillo de su tiempo (la base ya guarda los datos) y cocina por WhatsApp.

## 22 de diciembre de 2026 · Motor, pieza 7: reservas, fuera de servicio y cortesía

Fuente: la pantalla nueva; el viejo no las tiene así. Van en `sala/reserva.ts`, `sala/fuera-de-servicio.ts` y `venta/cortesia.ts`. Ninguna pantalla las usa todavía.

| | Qué hace hoy la pantalla | Qué le falta | La regla |
|---|---|---|---|
| **Reserva** | Guarda una mesa libre donde quepan, con nombre, hora y personas. Se sienta, se cambia de mesa o se cancela, y se puede deshacer | No sabe de qué día es: la de anoche seguiría apartando hoy. A las 23:40, una de las 00:30 dice «Ya es hora». Que quepan sólo lo cuida el botón | Lleva su día de trabajo y sólo aparta ese día. Los minutos cuentan bien después de las doce. Pasada la hora no se suelta sola |
| **Fuera de servicio** | Desde una mesa libre o por limpiar, con motivo. Vuelve libre | Sólo lo cuida el botón: por dentro, sacar una mesa con gente la deja en ceros, y una reservada pierde su lugar | Nunca con gente ni reservada. Pide motivo. Sigue fuera aunque cambie el día |
| **Cortesía** | El renglón entero, ya mandado, con motivo y PIN de gerencia. Quitarla no pide nada | Por dentro, cancelar una cortesía la cuenta dos veces como pérdida, y una sin mandar regala lo que se le sume después. El botón lo evita | Sólo lo mandado. Antes de cancelarlo se le quita. Sigue en la cuenta con su valor y suma cero |

- **Quién puede:** reservar y sacar de servicio, quien atiende el piso. Cortesía, mesero y caja con PIN; gerencia, sin PIN.
- **Doble toque y dos aparatos:** se queda lo primero, con su motivo y quien lo autorizó. Si otro ganó la mesa, dice por qué ya no se puede.
- **Sin red:** no se aparta nada hasta que el servidor lo acepta.
- **Corte:** lo regalado se suma de los renglones; quitar la cortesía lo baja solo. El platillo sigue costando.
- **Qué arrastra:** `tiempo`, `dinero` y los errores. Códigos nuevos: `MESA_NO_DISPONIBLE` y `MOTIVO_OBLIGATORIO`.
- La base no tiene dónde guardar una reserva ni el «fuera de servicio». Van aparte del estado de la mesa, que es el de su cuenta.
- El viejo tiene «Cortesía de la casa» como motivo para cancelar. Con esta regla ya no hace falta ofrecerlo ahí.

**Se queda fuera:** reservar para otro día, teléfono de quien reserva y avisos. La pantalla no lo ofrece.

**Cómo se comprobó, en las tres piezas**

- Primero se vio fallar cada duda: 7 de caja, 3 de la cocina vieja y 11 de la pantalla. Las 11 corrieron contra su código real, no una copia. Las tres primeras de caja, contra un modelo de lo que escribe el viejo, no contra su base.
- Todo el motor: 602 pruebas pasan y los tipos quedan limpios.
- Al azar: 200 turnos de caja completos y 300 mesas en cocina con toques en cualquier orden.
- Contra el viejo: 2,000 movimientos y 1,000 turnos sin cancelaciones dan lo mismo. En cocina sólo cambian el toque tardío y la mesa con algo ya empezado, que ahora dice «en preparación».
- Se descompusieron las reglas a propósito 96 veces, en una copia. Las pruebas lo notaron todas; una hizo falta añadirla.
- No se probó con la base ni en pantalla: falta conectarlo.

**Sigue:** que el servidor guarde lo devuelto en filas propias, la reserva y el «fuera de servicio», y que las pantallas usen estas reglas.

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
4. Primera tanda de imágenes: P00 aprobada y construida el 22-12-2026. El engrane de Configuración sale solo cuando una sección de `src/site/configuracion.ts` tenga su `abrir`. El modo automático ya prende y apaga la cocina y el salón simulados; con el motor, moverá ventas de verdad (Fase 4). Falta: que cada botón diga su nombre al mantener el dedo. P04 (ticket) aprobada y construida el 22-12-2026. P01 (portada) y P02 (el negocio), aprobadas y construidas el 22-12-2026. P24 (abrir caja) y lo que le faltaba a P02, aprobadas y construidas el 22-12-2026. Siguen las imágenes de P06 (mapa de mesas) y P05 (cajas).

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
