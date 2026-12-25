import type { Como, Linea, Opciones } from '~/data/menu'

import { cocinaYa } from '../cocina-viva'
import { nombreDeMesa } from '../estado'
import { agregarRenglon, anotarSiHayDescuento, cambiarRenglon, conectarFila, enElServidor, enviarComanda, ponerDeVuelta, reintentarComanda, releer } from '../ordenes-vivas'
import type { Descuento } from '../estado'
import { enCentavos } from '../traducir'
import { comando, porConectar } from './comando'
import { conSuDescuento } from './regresar'

// La comanda (entrega 3). Lo que se arma antes de mandarlo a cocina no espera a nadie: se ve al momento y se guarda solo, en
// el orden en que se tocó (datos/ordenes-vivas.ts); aquí se dice con qué comando. Lo que ya salió y baja la cuenta (cancelar,
// cortesía, descuento) sí espera la respuesta, porque puede pedir el PIN de gerencia.
//
// Ningún precio se manda: lo pone el servidor.

export const orden = () => {
  const guarda = (accion: string, si: string, no: string, unica?: true) =>
    comando(accion, {
      unica,
      ruta: 'guardar-renglones',
      nombre: 'orden.guardar',
      arma: (cuentaId: string, sobre: string, renglones: object, dice: string) => ({ sobre, cuerpo: { cuentaId, ...renglones }, si: `${dice} ${si}`, no: `${dice} ${no}` }),
      luego: () => undefined, // Cuando a la fila no le queda nada, vuelve a leer la cuenta.
    })
  conectarFila({
    agregar: guarda('agregar', 'se agregó', 'no se agregó', true),
    cambiar: guarda('cambiar', 'cambió', 'no cambió'),
    quitar: guarda('quitar', 'se quitó', 'no se quitó'),
    enviar: comando('enviar', {
      unica: true,
      ruta: 'enviar-cocina',
      nombre: 'orden.enviar',
      arma: (cuentaId: string, sobre: string, _nada: object, dice: string) => ({ sobre, cuerpo: { cuentaId }, si: `La comanda de ${dice} llegó a cocina`, no: `La comanda de ${dice} no salió` }),
      luego: () => void cocinaYa(), // Sin esperarla: quien la mandó ya sabe que llegó.
    }),
  })
  const cortesia = comando('ponerCortesia', {
    ruta: 'cortesia',
    nombre: 'cuenta.cortesia',
    arma: (n: number, id: string, c: { motivo: string } | null, _quien?: string) => {
      const { cuentaId, lineaId, nombre } = enElServidor(n, id)
      const [si, no] = c ? ['quedó como cortesía', 'no quedó como cortesía'] : ['vuelve a cobrarse', 'sigue como cortesía']
      return { sobre: lineaId, cuerpo: { cuentaId, lineaId, cortesia: c && { motivo: c.motivo } }, si: `${nombre} ${si}`, no: `${nombre} ${no}` }
    },
    luego: () => releer(),
  })
  return {
    agregar: (n: number, platillo: string, opciones: Opciones, cantidad = 1, nota?: string, _unitario?: number, como: Como = {}) => agregarRenglon(n, { platillo, opciones, cantidad, nota: nota?.trim() || undefined, ...como }),
    cambiarCantidad: (n: number, id: string, cantidad: number) => cambiarRenglon(n, id, { cantidad }),
    editarLinea: (n: number, id: string, opciones: Opciones, nota?: string, como?: Como) => cambiarRenglon(n, id, { opciones, nota: nota?.trim() || undefined, ...(como && { medida: como.medida, peso: como.peso, llevar: como.llevar }) }),
    marcarDespues: (n: number, id: string, despues: boolean) => cambiarRenglon(n, id, { despues: despues || undefined }),
    /** Vuelve al final: el servidor guarda el orden en que se pidió. */
    regresarLinea(n: number, linea: Linea, _en: number) {
      const volvio = ponerDeVuelta(n, linea)
      if (volvio) void conSuDescuento(n, linea.id)
      return volvio
    },
    enviarACocina: enviarComanda,
    reintentarEnvio: reintentarComanda,

    cancelarLinea: comando('cancelarLinea', {
      ruta: 'cancelar-renglon',
      nombre: 'orden.cancelar',
      arma: (n: number, id: string, piezas: number, { motivo }: { motivo: string }) => {
        const { cuentaId, lineaId, nombre } = enElServidor(n, id)
        return { sobre: lineaId, cuerpo: { cuentaId, lineaId, piezas, motivo }, si: `${nombre} se canceló`, no: `${nombre} no se canceló` }
      },
      luego: () => Promise.all([releer(), cocinaYa()]),
    }),
    async ponerCortesia(n: number, id: string, c: { motivo: string } | null, quien?: string) {
      if (c) anotarSiHayDescuento(n, id)
      await cortesia(n, id, c, quien)
      if (!c) void conSuDescuento(n, id)
    },
    ponerDescuento: comando('ponerDescuento', {
      ruta: 'descuento',
      nombre: 'cuenta.descontar',
      arma: (n: number, d: Descuento | null, _quien?: string) => {
        const { cuentaId } = enElServidor(n)
        const descuento = d && { tipo: d.tipo === 'pct' ? 'porcentaje' : 'monto', valor: enCentavos(d.valor), motivo: d.motivo }
        const [si, no] = d ? ['quedó con su descuento', 'se quedó sin descuento'] : ['quedó sin descuento', 'sigue con su descuento']
        return { sobre: cuentaId, cuerpo: { cuentaId, descuento }, si: `${nombreDeMesa(n)} ${si}`, no: `${nombreDeMesa(n)} ${no}` }
      },
      luego: () => releer({ sinAviso: true }),
    }),
    // Lo que pide la mesa desde sus teléfonos ya llega en su cuenta; confirmarlo desde aquí va con el portal.
    ...porConectar('agregarAparte'),
  }
}
