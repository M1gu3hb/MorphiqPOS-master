import { ArrowRight02Icon, Cancel01Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { ESTACIONES } from '~/data/cocina'
import { PERSONAS } from '~/data/personal'
import { NEGOCIO } from '~/data/restaurante'
import { ZONAS } from '~/data/salon'
import dia from '~/imagenes/r-dia.webp'
import noche from '~/imagenes/r-noche.webp'
import tDia from '~/imagenes/t-dia.webp'
import tNoche from '~/imagenes/t-noche.webp'
import cerca from '~/imagenes/cerca.webp'
import sola from '~/imagenes/sola.webp'
import lumbre from '~/imagenes/lumbre.webp'
import maiz from '~/imagenes/maiz.webp'
import { numeroDeFolio, useSesion } from '~/site/sesion'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Interruptor } from '~/ui/entradas'

// BOCETO de la portada de la configuración (P01). Sin motor: `?e=ticket` y `?e=busca` ponen cada momento.
type Fila = { id: string; nombre: string; valor: string; falta?: true }

export default function Configuracion() {
  const e = new URLSearchParams(location.search).get('e') ?? localStorage.getItem('p01-e')
  const folio = numeroDeFolio(useSesion())
  const oscuro = localStorage.getItem('morphiqpos-tema') === 'dark'
  const otro = ({ maiz: { nombre: 'Fonda Maíz', img: maiz }, lumbre: { nombre: 'La Lumbre', img: lumbre } } as Record<string, { nombre: string; img: string }>)[localStorage.getItem('p01-n') ?? '']
  const [q] = useState(e === 'busca' ? 'quitar teléfono del ticket' : '')
  const grupos: Fila[][] = [
    [
      { id: 'negocio', nombre: 'El negocio', valor: otro?.nombre ?? NEGOCIO.nombre },
      { id: 'salon', nombre: 'Salón', valor: `${NEGOCIO.mesas} mesas, ${Object.keys(ZONAS).length} zonas` },
      { id: 'cocina', nombre: 'Cocina', valor: `${Object.keys(ESTACIONES).length} estaciones` },
      { id: 'portal', nombre: 'Portal QR', valor: 'Falta', falta: true },
      { id: 'insumos', nombre: 'Catálogo e insumos', valor: 'Falta', falta: true },
    ],
    [
      { id: 'ventas', nombre: 'Ventas y cobro', valor: 'IVA incluido' },
      { id: 'ticket', nombre: 'Ticket y folios', valor: `Sigue el ${folio}` },
      { id: 'caja', nombre: 'Caja', valor: 'Caja 1' },
    ],
    [
      { id: 'personas', nombre: 'Personas y permisos', valor: `${PERSONAS.length} personas` },
      { id: 'aparatos', nombre: 'Aparatos', valor: 'Este equipo' },
      { id: 'avisos', nombre: 'Avisos y sonido', valor: 'Con sonido' },
    ],
    [
      { id: 'apariencia', nombre: 'Apariencia', valor: oscuro ? 'De noche' : 'De día' },
      { id: 'datos', nombre: 'Datos', valor: 'Falta', falta: true },
    ],
  ]
  const enTicket = e === 'ticket' || e === 'busca'
  return (
    <div className="cf" data-e={e ?? undefined}>
      <header className="cf-cabeza">
        <h1>Configuración</h1>
      </header>
      <figure className="cf-escena">
        <img src={otro ? otro.img : e === 'cerca' ? cerca : oscuro ? (enTicket ? tNoche : noche) : enTicket ? tDia : dia} alt="" width={1640} height={1180} />
        {e === 'cerca' && <img src={sola} alt="" />}
        {enTicket && (
          <figcaption>
            <b>Ticket y folios</b>
            <span>Sigue el {folio}</span>
          </figcaption>
        )}
      </figure>
      <div className="cf-falta">
        <p>
          <b>3</b> sin configurar
        </p>
        <Boton icono={ArrowRight02Icon}>Seguir con Portal QR</Boton>
      </div>
      <section className="cf-panel a-cristal">
        <label className="cf-busca a-hundido">
          <Ico icon={Search01Icon} size={19} />
          <input type="search" placeholder="¿Qué quieres cambiar?" defaultValue={q} aria-label="¿Qué quieres cambiar?" />
          {q && (
            <button type="button" aria-label="Borrar">
              <Ico icon={Cancel01Icon} size={17} />
            </button>
          )}
        </label>
        {q ? (
          <div className="cf-halla">
            <div>
              <span>
                <b>Teléfono en el ticket</b>
                <small>Ticket y folios</small>
              </span>
              <Interruptor activo alCambiar={() => {}} etiqueta="Teléfono en el ticket" />
            </div>
            <button type="button">
              <span>
                <b>Teléfono del negocio</b>
                <small>El negocio</small>
              </span>
              <i>{NEGOCIO.telefono}</i>
            </button>
          </div>
        ) : (
          <nav className="cf-lista" aria-label="Secciones">
            {grupos.map((g, i) => (
              <div key={i}>
                {g.map((f) => (
                  <button key={f.id} type="button" data-falta={f.falta ? '' : undefined} data-aqui={enTicket && f.id === 'ticket' ? '' : undefined}>
                    {f.nombre}
                    <span>{f.valor}</span>
                  </button>
                ))}
              </div>
            ))}
          </nav>
        )}
      </section>
    </div>
  )
}
