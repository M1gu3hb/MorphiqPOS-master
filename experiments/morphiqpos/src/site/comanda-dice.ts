import type { Comanda } from '~/data/cocina'
import { horaDe, type Pedido } from '~/data/llevar'
import { MESEROS } from '~/data/restaurante'

import { pedidoDe } from './llevar'
import { nombreDeMesa } from './sesion'

// De quién es una comanda, dicho en corto. En la demostración sale de las mesas y las bolsas de este aparato; con el motor lo
// trae la comanda, porque a Cocina no le llegan ni las mesas ni el equipo.

/** «Mesa 4», «Privado» o, si es para llevar, a nombre de quién. */
export const deQuien = (c: Pick<Comanda, 'mesa' | 'bolsa' | 'lugar'>): string => (c.bolsa ?? pedidoDe(c.mesa))?.nombre || (c.lugar ?? nombreDeMesa(c.mesa))
/** Quien la atiende. */
export const quienAtiende = (c: Pick<Comanda, 'mesero' | 'atiende'>): string => c.atiende ?? MESEROS[c.mesero]?.corto ?? ''
/** Para qué hora es la bolsa. Sin hora prometida, en cuanto esté. */
export const paraCuando = (p: Pick<Pedido, 'para'>) => (Number.isNaN(p.para) ? 'en cuanto esté' : horaDe(p.para))
