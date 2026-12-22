import { ArrowLeft01Icon, ArrowRight01Icon, ImageUpload01Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { totalesTicket } from '~/data/muestras'
import { DIAS } from '~/data/restaurante'
import { Enlace } from '~/site/router'
import { usePrefs } from '~/site/prefs'
import { TONOS_MAQUETA } from '~/tokens'
import { Ico, useMedia } from '~/ui/base'
import { Cifra } from '~/ui/cifra'
import { Boton } from '~/ui/controles'
import { CAMPO, Deslizador } from '~/ui/entradas'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { FachadaLigera, FachadaViva } from './fachada-vista'
import { NEGOCIOS, type DatosNegocio, type Logo } from './logos'

// EL NEGOCIO (boceto de P02). Lo que se escribe abajo se lee arriba: en el letrero, en la placa, en el canto de la
// banqueta y en el ticket. El estado para cada foto llega por localStorage (`p02`).

type Texto = 'nombre' | 'direccion' | 'telefono' | 'rfc'
type Estado = { n?: string; foco?: Texto; escrito?: Partial<Record<Texto, string>>; sinLogo?: boolean; hora?: number; mueveHora?: boolean; guardado?: string; hoja?: Texto }
const PEDIDO: Estado = JSON.parse(localStorage.getItem('p02') ?? '{}') as Estado

const CAMPOS: readonly { id: Texto; nombre: string; modo?: 'tel' }[] = [
  { id: 'nombre', nombre: 'Nombre' },
  { id: 'telefono', nombre: 'Teléfono', modo: 'tel' },
  { id: 'direccion', nombre: 'Dirección' },
  { id: 'rfc', nombre: 'RFC' },
]
const pesos = (n: number) => `$${n.toLocaleString('es-MX')}`

/** La confirmación, junto a lo que se tocó. */
const Guardado = () => (
  <span className="ng-guardado" role="status">
    Guardado
    <button type="button">Deshacer</button>
  </span>
)

/** El mismo logo sobre lo que va a estar: la pantalla, el letrero y el papel. */
function Fondos({ logo, nombre, letrero }: { logo: Logo | null; nombre: string; letrero: string }) {
  const tres = [
    ['claro', 'Sobre fondo claro', '#ffffff'],
    ['oscuro', 'Sobre fondo oscuro', letrero],
    ['tinta', 'En el ticket', undefined],
  ] as const
  return (
    <div className="ng-fondos" data-ancho={!logo || logo.forma > 1.8 ? '' : undefined}>
      {tres.map(([k, donde, fondo]) => (
        <button key={k} type="button" aria-label={`${donde}: cambiar sólo este`} data-fondo={k} style={{ background: fondo }}>
          {logo ? <img src={logo[k]} alt="" /> : <span>{nombre}</span>}
        </button>
      ))}
    </div>
  )
}

/** El ticket, con lo del negocio en la cabeza. */
function Papel({ d, nuevo }: { d: DatosNegocio; nuevo: string | null }) {
  const lineas = [
    { cant: 2, nombre: 'Tacos al pastor', total: 156 },
    { cant: 1, nombre: 'Pozole rojo', total: 145 },
    { cant: 1, nombre: 'Guacamole', total: 95 },
  ]
  const s = totalesTicket({ lineas })
  const n = (x: number) => x.toLocaleString('es-MX', { minimumFractionDigits: 2 })
  const direccion = [d.calle, d.colonia].filter(Boolean).join(', ')
  const brilla = (k: string) => (nuevo === k ? '' : undefined)
  return (
    <div className="ng-papel s-recibo-sombra">
      <div className="s-recibo">
        <header className="s-recibo-encabezado">
          {d.logo && <img className="ng-logo-tinta" src={d.logo.tinta} alt="" data-forma={d.logo.forma > 1.8 ? 'ancho' : undefined} />}
          {!d.logo?.conNombre && (
            <p className="s-recibo-centro ng-nombre" data-nuevo={brilla('nombre')}>
              {d.nombre}
            </p>
          )}
          <p className="s-recibo-centro" data-nuevo={brilla('direccion')}>
            {direccion}
          </p>
          <p className="s-recibo-centro" data-nuevo={brilla('telefono')}>
            Tel. {d.telefono}
          </p>
          <p className="s-recibo-centro" data-nuevo={brilla('rfc')}>
            RFC {d.rfc}
          </p>
        </header>
        <div className="s-recibo-guiones" />
        <p className="s-recibo-centro">Mesa 5 · Orden 0142</p>
        <p className="s-recibo-centro">21/12/2026 14:08</p>
        <div className="s-recibo-guiones" />
        <ul className="s-recibo-platillos" style={{ ['--s-cantidad' as string]: '1ch' }}>
          {lineas.map((l) => (
            <li key={l.nombre}>
              <span>{l.cant}</span>
              <span>{l.nombre}</span>
              <span>{n(l.total)}</span>
            </li>
          ))}
        </ul>
        <div className="s-recibo-guiones" />
        <dl className="s-recibo-sumas">
          <div>
            <dt>Subtotal</dt>
            <dd>{n(s.subtotal)}</dd>
          </div>
          <div>
            <dt>IVA 16 %</dt>
            <dd>{n(s.iva)}</dd>
          </div>
          <div data-total="">
            <dt>Total</dt>
            <dd>${n(s.total)}</dd>
          </div>
        </dl>
      </div>
    </div>
  )
}

export default function ElNegocio() {
  const { version, paleta } = usePrefs()
  const movil = useMedia('(max-width: 699px)')
  const base = NEGOCIOS[PEDIDO.n ?? 'morphiq']!
  const [textos, setTextos] = useState<Record<Texto, string>>({ nombre: base.nombre, direccion: `${base.calle}, ${base.colonia}`, telefono: base.telefono, rfc: base.rfc, ...PEDIDO.escrito })
  const [meta, setMeta] = useState(65000)
  const [hora, setHora] = useState(PEDIDO.hora ?? 5)
  const [mueve, setMueve] = useState(!!PEDIDO.mueveHora)
  const [guardado, setGuardado] = useState<string | null>(PEDIDO.guardado ?? null)
  const [hoja, setHoja] = useState<Texto | null>(PEDIDO.hoja ?? null)
  const raiz = useRef<HTMLDivElement>(null)

  const d = useMemo<DatosNegocio>(() => {
    const [calle = '', ...resto] = textos.direccion.split(',')
    return { nombre: textos.nombre, calle: calle.trim(), colonia: resto.join(',').trim(), telefono: textos.telefono, rfc: textos.rfc, logo: PEDIDO.sinLogo ? null : base.logo }
  }, [textos, base])

  useEffect(() => {
    const q = PEDIDO.hoja ?? PEDIDO.foco
    if (!q) return
    const c = raiz.current?.querySelector<HTMLInputElement>(`[data-hoja] [name="${q}"], [name="${q}"]`)
    c?.focus({ preventScroll: true })
    c?.setSelectionRange(c.value.length, c.value.length)
  }, [])

  const escribe = (k: Texto, v: string) => {
    setTextos((t) => ({ ...t, [k]: v }))
    setGuardado(k)
  }
  const campo = (c: (typeof CAMPOS)[number], suelto?: boolean) => (
    <label key={c.id} className="ng-campo" data-campo={c.id}>
      <span>
        {!suelto && c.nombre}
        {guardado === c.id && <Guardado />}
      </span>
      <input name={c.id} aria-label={c.nombre} className={CAMPO} value={textos[c.id]} inputMode={c.modo} autoComplete="off" spellCheck={false} onChange={(e) => escribe(c.id, e.target.value)} />
    </label>
  )
  const Fachada = version === 'ligera' ? FachadaLigera : FachadaViva
  const enTicket = movil && (hoja === 'telefono' || hoja === 'rfc')

  const logo = (
    <div className="ng-logo">
      <span className="ng-rotulo">
        Logo
        {guardado === 'logo' && <Guardado />}
      </span>
      <Fondos logo={d.logo} nombre={d.nombre} letrero={TONOS_MAQUETA[paleta ?? 'morphiq'].letrero} />
      <Boton antes={ImageUpload01Icon}>{d.logo ? 'Cambiar logo' : 'Poner logo'}</Boton>
    </div>
  )
  const dia: ReactNode = (
    <>
      <div className="ng-meta">
        <span className="ng-rotulo">Meta del día</span>
        <div className="ng-fila">
          <Cifra className="ng-cifra" valor={meta} prefijo="$" />
          {guardado === 'meta' && <Guardado />}
        </div>
        <Deslizador valor={meta} alCambiar={setMeta} min={30000} max={100000} paso={5000} etiqueta="Meta del día" texto={pesos(meta)} />
        <p>Ayer vendiste {pesos(DIAS.ayer.venta)}</p>
      </div>
      <div className="ng-hora" onPointerDown={() => setMueve(true)} onPointerUp={() => setMueve(false)}>
        <span className="ng-rotulo">El día cambia a las</span>
        <div className="ng-fila">
          <span className="ng-cifra">{hora}:00</span>
          {guardado === 'hora' && <Guardado />}
        </div>
        <Deslizador valor={hora} alCambiar={setHora} min={0} max={9} etiqueta="Hora en que cambia el día" texto={`${hora}:00`} />
        <p>{hora > 1 ? 'Lo que cobres a la 1 de la mañana cuenta como ayer' : 'Lo que cobres después de medianoche ya es del día nuevo'}</p>
      </div>
    </>
  )

  return (
    <div ref={raiz} className="ng" data-version={version} data-hoja-abierta={hoja ? '' : undefined}>
      <Suelta i={0} className="ng-cabeza">
        <Enlace a="configuracion" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Configuración
        </Enlace>
        <h1>El negocio</h1>
      </Suelta>
      <figure className="ng-calle" data-fuera={enTicket ? '' : undefined}>
        <Fachada d={d} prendida={mueve} />
      </figure>
      <div className="ng-rollo" data-al-frente={enTicket ? '' : undefined}>
        <Papel d={d} nuevo={guardado ?? hoja} />
      </div>
      {movil ? (
        <>
          <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
            {logo}
            <ul className="ng-lista">
              {CAMPOS.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setHoja(c.id)}>
                    <span>{c.nombre}</span>
                    <b>{textos[c.id]}</b>
                    <Ico icon={ArrowRight01Icon} size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </Tarjeta>
          <Tarjeta i={2} hueco="ng-dia" className="ng-panel">
            {dia}
          </Tarjeta>
          {hoja && (
            <div className="ng-hoja" data-hoja="">
              <span className="ng-hoja-titulo">{CAMPOS.find((c) => c.id === hoja)?.nombre}</span>
              {campo(CAMPOS.find((c) => c.id === hoja)!, true)}
              <Boton onClick={() => setHoja(null)}>Listo</Boton>
            </div>
          )}
        </>
      ) : (
        <Tarjeta i={1} hueco="ng-mesa" className="ng-panel">
          {logo}
          <div className="ng-campos">{CAMPOS.map((c) => campo(c))}</div>
          {dia}
        </Tarjeta>
      )}
    </div>
  )
}
