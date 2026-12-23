# P23 · Para llevar

**Qué resuelve:** tomar un pedido para llevar, saber cuál urge, cobrarlo antes o al recoger y entregarlo sin preguntar. Empieza por `pc.jpg` y `momentos.jpg`.

Cada pedido es una bolsa en la repisa, en el orden de su hora prometida. La bolsa cuenta cómo va: se arma al tomarlo, se llena con lo que cocina termina, se dobla cuando está completa y se va cuando se entrega.

## Qué pasa al tocar
| Se toca | Pasa |
|---|---|
| La pantalla, al abrir | Al frente está la que más urge: la que va tarde o la que ya espera a su dueño |
| Una bolsa | Pasa al frente, con lo que lleva y su botón |
| Bolsa nueva | La bolsa se arma y su etiqueta se escribe mientras pones el nombre. Sigue a la carta de siempre |
| Cobrar de una vez | Abre Cobrar con esa bolsa |
| Cobrar y entregar | Abre Cobrar; al pagar, el botón ya dice «Entregar» |
| Entregar | El cliente se la lleva: la bolsa sale de la pantalla. Se puede deshacer |
| El teléfono | Llama al cliente |
| Los tres puntos | Cambiar hora o nombre, cambiar lo que lleva, cancelar. Sólo sale lo que esa bolsa admite |
| Un platillo | Lo abre para cancelarlo, igual que en Orden. Ya pagado no se cambia |

El botón es negro sólo cuando la bolsa ya se puede ir.

## La misma bolsa en las otras pantallas
- **Orden:** arriba, donde hoy dice «Mesa 5», va la bolsa y se llena con cada platillo.
- **Cocina:** la comanda entra a la misma fila, con la bolsa chica, el nombre y la hora.
- **Cobrar:** en el menú para cambiar de mesa, arriba, las bolsas por pagar y «Nueva». Así se arma también desde Cobrar.

## Encontrar una entre veinte
Con más de ocho bolsas sale el buscador. Se escribe el nombre o el número y la que coincide pasa al frente sola; si son varias, la repisa se queda con ésas. En computadora no hace falta tocarlo: basta empezar a escribir. Las que urgen siempre están a la izquierda, sin deslizar.

## Casos difíciles
| Caso | Qué se hace |
|---|---|
| No vino | A la media hora la hora se pone ámbar, con el teléfono junto. Si no la cancelas, la bolsa espera; al otro día dice «Ayer» |
| No vino y ya había pagado | «Cancelar y devolver»: se regresa todo por donde entró. Su ticket queda cancelado en Corte. La bolsa se queda, sin cobro, hasta que alguien la quite |
| No vino y no había pagado | «Cancelar el pedido»: se ve cuánto no se cobra y cuánto ya cocinado se pierde |
| Cambia la hora | Se mueve de cinco en cinco. La bolsa cambia de lugar en la repisa. Una hora que ya pasó no se puede |
| Pagó una parte y ya no lo quiso | Primero se cancela ese ticket en Corte; después, la bolsa. La ficha dice «Falta por cobrar» y cuánto |
| El efectivo ya no alcanza, o ese cobro ya entró en un corte | Lo dice y no deja devolver |
| Cancela algo ya cocinado | Se abre ese platillo, se dice por qué y sale de la bolsa y de la cuenta |
| Sin conexión al entregar | La bolsa no se mueve y el botón dice «Volver a intentar» |

Cancelar pide el PIN de gerencia a quien no es gerencia, como hoy en Orden.

## Imágenes
- `pc.jpg` — computadora y teléfono.
- `momentos.jpg` — de la bolsa nueva a que se la llevan.

## Comprobado
Está en `ENTREGA.md`, con sus números.

## Lo que elegí
1. **El renglón «Para llevar» en el menú** va en Servicio, debajo de Cocina, y recorre un lugar a los de abajo. Un negocio que no hace para llevar no lo ve: su menú queda igual que hoy.
2. **Se paga al recoger**, y se cambia con un toque si pagan antes.
3. **Entregan y cobran** caja, meseros y gerencia, como ya lo permite el servidor.
4. **Lo pagado que nadie recogió** no se devuelve solo: la bolsa espera y gerencia decide.
5. **La propina** de una bolsa empieza en cero; se puede poner.

## El motor
Ya está en el servidor nuevo (`packages/app/src/para-llevar`): crear, prometer y cambiar la hora, cobrar antes o después, entregar, descartar, y no entregar sin cobrar. Mis botones usan eso mismo.

| Botón | Lo que usa |
|---|---|
| Elegir platillos | `abrir-para-llevar` |
| Guardar (hora, nombre, teléfono) | `cambiar-para-llevar` |
| Entregar · Quitar de la repisa | `entregar-para-llevar` |
| Cancelar un platillo | cancelar renglón, con motivo y gerencia |
| Cancelar y devolver | cancelar el cobro, con motivo y gerencia |

**No coincide todavía:**
- **Cancelar entero un pedido ya mandado.** Hoy son varios pasos: cancelar cada platillo y luego descartar. Hace falta uno solo, para que no se quede a medias si se va la red.
- **Cancelar un solo platillo de una bolsa ya pagada.** No se puede: se devuelve todo, y esa cuenta ya no se vuelve a cobrar. Por eso, ya pagada, los platillos no se tocan.
- **Lo cocinado que se devuelve** no sale como pérdida en el corte; lo que se cancela sin cobrar, sí.
- **«En cuanto esté».** El servidor admite un pedido sin hora. La pantalla siempre propone una, a 25 minutos.
- **Entregar por partes.** El servidor deja entregar lo que ya está; la pantalla espera a que esté todo.
- **El corte.** La última caja no cierra con una bolsa por cobrar. Corte tiene que decirlo con el nombre de la bolsa.

## Piezas
Son las reales: carta, comanda, Cobrar, menú líquido, botones, motivos y la hoja del platillo. Lo nuevo es la bolsa (`ui/llevar/`), `routes/llevar.tsx`, `site/llevar.ts`, `data/llevar.ts` y `styles/partes/llevar.css`.

La bolsa se modeló en 3D y se guardó dibujada, cuadro por cuadro. Recomiendo no poner la escena viva: con veinte bolsas a la vez haría lenta la terminal. En la ligera abre y cierra de una vez, sin cuadros.

## Falta al construir
- Conectarla al servidor y quitar la cuenta de muestra (hoy es una mesa con número arriba de 1000).
- Que el renglón del menú dependa de si el negocio hace para llevar.
- Imprimir la etiqueta: no se dibujó.
