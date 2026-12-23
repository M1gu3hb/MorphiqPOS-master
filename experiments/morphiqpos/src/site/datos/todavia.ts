/**
 * Lo que el motor todavía no sabe hacer. Se lanza para cortar el gesto ahí mismo: lo que venía después (el sonido de
 * «hecho», «Mesa 5 abierta», pasar a otra pantalla) no ocurre, porque sería mentira. Lo atrapa datos/vigia.ts, que lo dice
 * con un aviso.
 */
export class Todavia extends Error {
  constructor(
    que: string,
    readonly titulo = 'Esto todavía no se guarda',
    readonly detalle = 'Por ahora el servidor sólo enseña las mesas. No cambió nada.',
  ) {
    super(`El motor todavía no tiene «${que}»`)
    this.name = 'Todavia'
  }
}
