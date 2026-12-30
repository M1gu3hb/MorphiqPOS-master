import { useLayoutEffect, useRef } from 'react'

import { nombreDePieza, reloj, type Comanda, type Pieza } from '~/data/cocina'
import { completa, enElPase, faltan } from '~/data/estacion'
import { platillo } from '~/data/menu'
import { dibujoDe } from '~/data/menus'
import { aQueSeParece } from '~/data/parecido'
import { deQuien, quienAtiende } from '~/site/comanda-dice'
import { laEstacion } from '~/site/estaciones'
import { laMesa } from '~/site/nombres'
import { usePrefs } from '~/site/prefs'
import { RESORTES, resorteCss } from '~/tokens'
import { vars } from '~/ui/base'
import { useEstirar } from '~/ui/estirar'
import { Menu, MenuDisparo, MenuGrupo, MenuLista, MenuOpcion, MenuRotulo } from '~/ui/menus'

import { salenDe, type Toques } from './estacion-estado'

// EL PASE: los platos de cada mesa conforme llegan de todas las estaciones. El que falta deja su lugar marcado con el color de
// quien lo debe. Los platos son los mismos del pase de Configuración, ya dibujados: esta pantalla está prendida todo el día.

const VUELO = resorteCss(RESORTES.suave)

function Plato({ p, tema, calma }: { p: Pieza; tema: string; calma: boolean }) {
  const img = useRef<HTMLImageElement>(null)
  useLayoutEffect(() => {
    const de = salenDe.get(p.id)
    salenDe.delete(p.id)
    if (!de || !img.current || calma) return
    const a = img.current.getBoundingClientRect()
    const [x, y] = [de.left + de.width * 0.3 - a.left, de.top + de.height / 2 - a.top - a.height / 2]
    img.current.animate([{ translate: `${x}px ${y}px`, scale: '0.5', opacity: 0 }, { opacity: 1, offset: 0.12 }, { translate: '0 0', scale: '1', opacity: 1 }], { duration: VUELO.ms, easing: VUELO.curva })
  }, [])
  const nombre = nombreDePieza(p)
  const categoria = p.nombre === undefined ? dibujoDe(platillo(p.platillo).categoria) : aQueSeParece(p.nombre)
  return (
    <span className="et-plato">
      <img ref={img} src={`/morphiqpos/assets/cocina/${tema}/${categoria}.webp`} width={350} height={227} alt={`${p.cantidad} ${nombre}`} draggable={false} />
      {p.cantidad > 1 && <b aria-hidden>{p.cantidad}</b>}
    </span>
  )
}

function Pedido({ c, ahora, tema, calma, toques }: { c: Comanda; ahora: number; tema: string; calma: boolean; toques: Toques }) {
  const piezas = c.piezas.filter((p) => p.cantidad > 0)
  const hechas = piezas.filter((p) => p.hecha)
  const lista = completa(c)
  const falta = faltan(c)
  const dice = lista ? (c.salio ? `Lista · ${quienAtiende(c)} ${reloj((ahora - c.salio) / 1000)}` : 'Completa') : `Falta ${falta.map((f) => `${laEstacion(f.estacion).nombre} ${f.cuantas}`).join(', ')}`
  return (
    <li data-e={c.id} data-lista={lista ? '' : undefined}>
      <Menu sencillo>
        <MenuDisparo className="et-pedido" aria-label={`${deQuien(c)}: ${hechas.length} de ${piezas.length} en el pase. ${dice}`}>
          <span className="et-platos">
            {hechas.map((p) => (
              <Plato key={p.id} p={p} tema={tema} calma={calma} />
            ))}
            {falta.map((f) => (
              <i key={f.estacion} aria-hidden style={vars({ '--suyo': laEstacion(f.estacion).color })}>
                {f.cuantas}
              </i>
            ))}
          </span>
          <span className="et-tarja">
            <strong>{deQuien(c)}</strong>
            <span>{dice}</span>
          </span>
        </MenuDisparo>
        <MenuLista side="top" align="start" sideOffset={10}>
          <MenuGrupo>
            <MenuRotulo>Regresar a su estación</MenuRotulo>
            {hechas.map((p) => (
              <MenuOpcion key={p.id} onClick={() => toques.regresar(c, p)}>
                <span className="es-opcion">
                  {p.cantidad} {nombreDePieza(p)} <small>{laEstacion(p.estacion).nombre}</small>
                </span>
              </MenuOpcion>
            ))}
          </MenuGrupo>
        </MenuLista>
      </Menu>
    </li>
  )
}

export function ElPaseDeHoy({ cocina, id, ahora, toques }: { cocina: readonly Comanda[]; id: string; ahora: number; toques: Toques }) {
  const { tema, movimiento } = usePrefs()
  const pedidos = enElPase(cocina, id)
  const fila = useRef<HTMLUListElement>(null)
  const estira = useEstirar(fila, pedidos.map((c) => c.id).join(), { entra: false })
  const { color } = laEstacion(id)
  return (
    <section className="et-pase" aria-label="En el pase" style={vars({ '--suyo': color })}>
      <div aria-hidden className="et-barra" />
      <ul ref={fila} {...estira}>
        {pedidos.map((c) => (
          <Pedido key={c.id} c={c} ahora={ahora} tema={tema === 'dark' ? 'noche' : 'dia'} calma={movimiento === 'calma'} toques={toques} />
        ))}
      </ul>
      {!pedidos.length && <p>Aquí se junta lo que sale para {cocina.length ? laMesa(cocina.find((c) => !c.salio)?.mesa ?? cocina[0]!.mesa) : 'cada mesa'}</p>}
    </section>
  )
}
