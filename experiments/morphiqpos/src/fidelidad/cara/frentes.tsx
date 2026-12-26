import type { CSSProperties } from 'react'

import { vars } from '~/portal/base'

import type { Avance } from '../datos/vista'
import { ARTES } from './arte'
import type { Letrero, Letreros } from './arte/base'
import { coloresDeCara, type ColoresDeCara } from './colores'
import { esEscena, type Armado, type Estilo } from './estilos'
import { LETRAS } from './letras'
import { loQueSigueEn, loQueSigueEnRenglones, miles, tallaDe } from './palabras'
import { Cambia } from './piezas'

// EL FRENTE DE CADA DISEÑO. Cada uno acomoda a su modo las mismas cosas: de quién es la tarjeta, cómo va, qué sigue y su frase. Los
// sellos y la raya los pone la tarjeta (tarjeta.tsx), en los sitios de cada diseño.

export type DeFrente = Readonly<{ e: Estilo; negocio: string; cliente: string; avance: Avance }>

/** Dónde va el nombre del negocio: ancho, alto y lo más grande que puede ser. */
const LUGAR: Record<Armado, readonly [ancho: number, alto: number, max: number]> = {
  cristal: [58, 17, 9],
  cartulina: [72, 13, 10.4],
  placa: [88, 24, 19],
  postal: [84, 22, 13.5],
  cartel: [50, 15, 9.4],
  boleto: [60, 21, 15],
}
/** Las letras que caben en el renglón de lo que sigue. */
const CABEN: Record<Armado, number> = { cristal: 37, cartulina: 42, placa: 37, postal: 38, cartel: 28, boleto: 35 }
/** Con un número al lado, el nombre de la placa cede espacio. */
const lugarDe = (a: Armado, conCifra: boolean) => (a === 'placa' && conCifra ? ([88, 18, 15] as const) : LUGAR[a])
function Marca({ e, negocio, lugar }: Pick<DeFrente, 'e' | 'negocio'> & { lugar: readonly [ancho: number, alto: number, max: number] }) {
  const t = LETRAS[e.letra].titulo
  if (e.logo) return <img className="fi-logo" src={e.logo} alt="" draggable={false} />
  const { renglones, talla } = tallaDe(negocio, e.letra, ...lugar)
  return (
    <span className="fi-nombre" data-mayusculas={t.mayusculas || undefined} style={{ ...vars({ '--talla': talla }), fontFamily: t.familia, fontWeight: t.peso, letterSpacing: t.aire, lineHeight: t.renglon }}>
      {renglones.map((x) => (
        <span key={x}>{x}</span>
      ))}
    </span>
  )
}
/** «5 de 8» o «240 puntos». */
function Cifra({ avance, junto = false }: { avance: Avance; junto?: boolean }) {
  const p = avance.como === 'puntos'
  return (
    <span className="fi-cifra" data-junto={junto || undefined}>
      <Cambia className="fi-cifra-va">{miles(p ? avance.saldo : Math.max(0, avance.saldo))}</Cambia>
      <span className="fi-cifra-de">{p ? (avance.saldo === 1 ? 'punto' : 'puntos') : `de ${avance.cuantas}`}</span>
    </span>
  )
}
/** Lo que sigue o, si ya ganó, su premio en una cinta. */
function Sigue({ avance, letras }: { avance: Avance; letras: number }) {
  return (
    <span className="fi-sigue" data-ganado={avance.ganados.length > 0 || undefined}>
      <Cambia>{loQueSigueEn(avance, letras)}</Cambia>
    </span>
  )
}
/** El número grande del cartel: se llena como un vaso. */
function Vaso({ avance }: { avance: Avance }) {
  const tope = avance.como === 'puntos' ? (avance.sigue?.premio.en ?? avance.premios.at(-1)?.en ?? 1) : avance.cuantas
  const t = miles(Math.max(0, avance.saldo))
  return (
    <span className="fi-vaso" data-varias={t.length > 1 || undefined} style={vars({ '--n': Math.min(1, Math.max(0, avance.saldo / tope)).toFixed(4), '--cifras': t.length - (t.includes(',') ? 0.6 : 0) })}>
      <Cambia className="fi-vaso-vacio">{t}</Cambia>
      <Cambia className="fi-vaso-lleno">{t}</Cambia>
    </span>
  )
}

export function Frente(p: DeFrente) {
  const { e, avance, cliente } = p
  const { acomodo } = e
  if (esEscena(acomodo)) return <ConLetreros {...p} de={ARTES[acomodo].letreros} />
  const conCifra = acomodo !== 'cartel' && (e.avance === 'cifra' || avance.como === 'puntos' || acomodo === 'cristal' || acomodo === 'boleto')
  return (
    <div className="fi-frente" aria-hidden>
      {acomodo === 'cartulina' && <i className="fi-marco" />}
      {acomodo === 'cartel' && <Vaso avance={avance} />}
      <div className="fi-marca-lugar">
        <Marca e={e} negocio={p.negocio} lugar={lugarDe(acomodo, conCifra)} />
      </div>
      {e.frase && <span className="fi-frase">{e.frase}</span>}
      {conCifra && <Cifra avance={avance} junto={acomodo === 'postal'} />}
      {acomodo !== 'cartulina' && acomodo !== 'cartel' && acomodo !== 'postal' && <span className="fi-cliente">{cliente}</span>}
      <Sigue avance={avance} letras={CABEN[acomodo]} />
    </div>
  )
}

// ─── Los que traen su dibujo dicen dónde va cada letrero ────────────────────
const en = (l: Letrero, c: ColoresDeCara): CSSProperties => ({
  left: `${l.x}cqw`, top: `${l.y}cqw`, width: `${l.w}cqw`, right: 'auto', bottom: 'auto',
  textAlign: l.al === 'centro' ? 'center' : l.al === 'der' ? 'right' : 'left',
  ...(l.talla && { fontSize: `${l.talla}cqw` }),
  ...(l.tinta && { color: l.tinta(c) }),
  ...l.estilo?.(c),
})
/** Una letra mide, en promedio, esto de su talla. */
const LETRA = 0.47
/** La cinta del premio ganado le quita un poco a cada renglón. */
const ORILLA = 2.8
const diceSigue = (a: Avance, { w, talla = 3.6, caben, renglones }: Letreros['sigue']) =>
  renglones ? loQueSigueEnRenglones(a, caben, Math.floor((w - (a.ganados.length ? ORILLA : 0)) / (talla * LETRA) + 0.05), renglones) : loQueSigueEn(a, caben)
function ConLetreros({ e, negocio, cliente, avance, de }: DeFrente & { de: Letreros }) {
  const c = coloresDeCara(e.material, e.color, e.sello2)
  const { marca, cifra, sigue } = de
  const p = avance.como === 'puntos'
  const numero = miles(p ? avance.saldo : Math.max(0, avance.saldo))
  const t = LETRAS[e.letra].titulo
  const crece = cifra?.apilada === 'si crece' && (p || numero.length > 1)
  const talla = cifra && cifra.numero * t.escala * Math.min(1, 3.4 / Math.max(3, numero.length))
  return (
    <div className="fi-frente" aria-hidden data-escena>
      <div className="fi-marca-lugar" style={{ ...en(marca, c), ...vars({ '--logo-w': `${marca.w}cqw`, '--logo-h': `${marca.h}cqw` }) }} data-al={marca.al}>
        <Marca e={e} negocio={negocio} lugar={[marca.w, marca.h, marca.max]} />
      </div>
      {de.frase && e.frase && <span className="fi-frase" style={en(de.frase, c)}>{e.frase}</span>}
      {cifra && (
        <span className="fi-cifra" data-apilada={cifra.apilada === true || crece || undefined} data-al={cifra.al} style={en(cifra, c)}>
          <span style={{ fontFamily: t.familia, fontWeight: t.peso, fontSize: `${(crece ? Math.min(talla! * 0.8, cifra.w / (numero.length * 0.68)) : talla!).toFixed(2)}cqw`, lineHeight: 0.92, letterSpacing: '-0.03em' }}>
            <Cambia className="fi-cifra-va">{numero}</Cambia>
          </span>
          <span className="fi-cifra-de" style={cifra.tinta && { color: 'inherit' }}>{p ? (avance.saldo === 1 ? 'punto' : 'puntos') : `de ${avance.cuantas}`}</span>
        </span>
      )}
      {de.cliente && <span className="fi-cliente" style={en(de.cliente, c)}>{cliente}</span>}
      <span className="fi-sigue" data-ganado={avance.ganados.length > 0 || undefined} data-renglones={sigue.renglones} data-al={sigue.al} style={en(sigue, c)}>
        <Cambia>{diceSigue(avance, sigue)}</Cambia>
      </span>
    </div>
  )
}
