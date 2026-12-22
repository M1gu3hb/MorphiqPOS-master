import { File01Icon, PrinterIcon, Settings02Icon } from '@hugeicons/core-free-icons'
import { createContext, useContext, useLayoutEffect, useState, type CSSProperties, type ReactNode } from 'react'

import { mxn } from '~/data/restaurante'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO, Contador } from '~/ui/entradas'
import { Hoja } from '~/ui/hoja'
import { partesDeCorte, ticketDeMuestra } from '~/ui/papeles'
import { PapelImpreso } from '~/ui/ticket'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import { IMP58, IMP80 } from './ticket-img'

// BOCETO de P04. El papel es el de siempre (mismas partes, misma hoja de estilo); aquí cada renglón se puede tocar.
type Clave = 'logo' | 'sucursal' | 'direccion' | 'telefono' | 'rfc' | 'atendio' | 'cliente' | 'desglose' | 'pago' | 'qr' | 'gracias'
type Papel = 'ticket' | 'precuenta' | 'comanda' | 'corte'
const PAPELES: { id: Papel; nombre: string; largo: number }[] = [
  { id: 'ticket', nombre: 'Ticket', largo: 26 },
  { id: 'precuenta', nombre: 'Precuenta', largo: 21 },
  { id: 'comanda', nombre: 'Comanda', largo: 15 },
  { id: 'corte', nombre: 'Corte de caja', largo: 24 },
]
const NOMBRE: Record<Clave, string> = { logo: 'Logo', sucursal: 'Sucursal', direccion: 'Dirección', telefono: 'Teléfono', rfc: 'RFC', atendio: 'Quién atendió', cliente: 'Cliente', desglose: 'Subtotal e IVA', pago: 'Forma de pago', qr: 'Código QR', gracias: 'Mensaje' }
const T = ticketDeMuestra()
const CORTE = partesDeCorte({ caja: 'Caja 1', cajera: 'Miguel Solís', entrega: 'Maydana Herrera', fecha: '22/12/2026', desde: '13:00', hasta: '19:40', tickets: 41, contado: 6240, diferencia: 0, deposito: 5240, fondo: 1000, venta: 21860, folio: '0031' })
const m = (n: number) => mxn(n).replace(/[$\s]/g, '')
const ORDEN: Clave[] = ['logo', 'sucursal', 'direccion', 'telefono', 'rfc', 'atendio', 'cliente', 'desglose', 'pago', 'qr', 'gracias']

function R({ c, children }: { c: Clave; children: ReactNode }) {
  const { fuera, saca } = useContext(Mesa)
  const esta = !fuera.includes(c)
  return (
    <div className="tc-renglon" data-fuera={esta ? undefined : ''} inert={!esta}>
      <button type="button" id={`tc-${c}`} aria-label={`Quitar ${NOMBRE[c]}`} onClick={() => saca(c)}>
        {children}
      </button>
    </div>
  )
}
const C = ({ c, t }: { c: Clave; t: string }) => (
  <R c={c}>
    <span className="s-recibo-centro block">{t}</span>
  </R>
)
const Mesa = createContext<{ fuera: Clave[]; saca: (c: Clave) => void }>({ fuera: [], saca: () => {} })

export default function TicketCfg() {
  const [fuera, setFuera] = useState<Clave[]>(['direccion', 'telefono', 'rfc', 'cliente'])
  const [papel, setPapel] = useState<Papel>('ticket')
  const [mm, setMm] = useState<'58' | '80'>('80')
  const [copias, setCopias] = useState(1)
  const [folio, setFolio] = useState(143)
  const [mensaje, setMensaje] = useState('¡Gracias por tu visita!')
  const [ajustes, setAjustes] = useState(false)
  const [k, setK] = useState(0.86)
  useLayoutEffect(() => {
    const mide = () => setK(innerWidth < 700 ? 0.84 : Math.max(0.6, Math.min(1, (innerHeight - 98) / 995, innerWidth < 1000 ? (innerWidth - 40) / 1090 : 1)))
    mide()
    addEventListener('resize', mide)
    return () => removeEventListener('resize', mide)
  }, [])
  const saca = (c: Clave) => setFuera((f) => [...f, c])
  const mete = (c: Clave) => setFuera((f) => f.filter((x) => x !== c))

  const tiras = (
    <div className="tc-tiras" role="group" aria-label="Fuera del papel">
      {(papel === 'ticket' || papel === 'precuenta' ? ORDEN : []).filter((c) => fuera.includes(c)).map((c) => (
        <button key={c} type="button" className="tc-tira" style={{ '--g': `${((ORDEN.indexOf(c) * 37) % 9) - 4}deg` } as CSSProperties} aria-label={`Poner ${NOMBRE[c]}`} onClick={() => mete(c)}>
          <span>{NOMBRE[c]}</span>
        </button>
      ))}
    </div>
  )
  const opciones = (
    <div className="tc-opciones">
      <div className="tc-fila">
        <span>Rollo</span>
        <Segmentado etiqueta="Ancho del rollo" opciones={[{ value: '58', label: '58 mm' }, { value: '80', label: '80 mm' }]} valor={mm} alCambiar={setMm} talla="sm" />
      </div>
      <div className="tc-fila">
        <span>Copias</span>
        <Contador valor={copias} alCambiar={setCopias} min={1} max={3} etiqueta="Copias" />
      </div>
      {papel !== 'comanda' && <div className="tc-folio">
        <span>{papel === 'corte' ? 'Siguiente corte' : 'Siguiente folio'}</span>
        <div className="tc-ruedas" role="group" aria-label={`Siguiente folio ${folio}`}>
          {String(papel === 'corte' ? 32 : folio).padStart(6, '0').split('').map((d, i, x) => (
            <button key={i} type="button" aria-label={`Subir ${10 ** (5 - i)}`} data-cero={x.slice(0, i + 1).every((y) => y === '0') ? '' : undefined} onClick={() => setFolio(folio + 10 ** (5 - i))}>
              <b key={d}>{d}</b>
            </button>
          ))}
        </div>
        <small>Sólo sube</small>
      </div>}
      {(papel === 'ticket' || papel === 'precuenta') && <label className="tc-mensaje">
        <span>Mensaje al final</span>
        <input className={CAMPO} value={mensaje} maxLength={48} onChange={(e) => setMensaje(e.target.value)} />
      </label>}
    </div>
  )
  return (
    <Mesa.Provider value={{ fuera, saca }}>
    <div className="tc" data-papel={mm} style={{ '--k': k } as CSSProperties}>
      <Suelta i={0} className="tc-cabeza">
        <p className="a-etiqueta">Configuración</p>
        <h1>
          Ticket <br className="max-lg:hidden" />y folios
        </h1>
        <div className="tc-papeles" role="radiogroup" aria-label="Qué papel">
          {PAPELES.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={papel === p.id} onClick={() => setPapel(p.id)}>
              <i style={{ height: p.largo }} aria-hidden />
              {p.nombre}
            </button>
          ))}
        </div>
      </Suelta>
      {tiras}
      <div className="tc-escena">
        <div className="tc-ventana">
          <div className="s-recibo-sombra">
            <div className="s-recibo tc-hoja">
              {papel === 'corte' ? (
                <PapelImpreso partes={CORTE} />
              ) : papel === 'comanda' ? (
                <>
                  <p className="tc-mesa">Mesa 5</p>
                  <p className="s-recibo-centro">Orden 0142 · 19:40</p>
                  <p className="s-recibo-centro">Itzel</p>
                  <PapelImpreso partes={[{ tipo: 'guiones' }]} />
                  <ul className="tc-comanda">
                    {T.lineas.map((l) => (
                      <li key={l.nombre}>
                        <b>{l.cant}</b>
                        <span>{l.nombre}{l.nombre === 'Pozole rojo' && <small>Sin rábano</small>}</span>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <>
              <header className="s-recibo-encabezado">
                <R c="logo">
                  <span className="tc-logo">
                    <PapelImpreso partes={[{ tipo: 'logo' }]} />
                  </span>
                </R>
                <C c="sucursal" t="Roma Norte" />
                <C c="direccion" t="Orizaba 118, Roma Norte" />
                <C c="telefono" t="Tel. 55 5550 0142" />
                <C c="rfc" t="RFC XAXX010101000" />
                {papel === 'precuenta' && <p className="s-recibo-centro" data-fuerte>PRECUENTA</p>}
                <p className="s-recibo-centro">Mesa 5 · Orden 0142</p>
                <p className="s-recibo-centro">22/12/2026 19:40</p>
                <C c="atendio" t={papel === 'precuenta' ? 'Te atiende Itzel' : 'Te atendió Itzel'} />
                <C c="cliente" t="A nombre de Renata" />
              </header>
              <PapelImpreso partes={[{ tipo: 'guiones' }, ...T.lineas.map((l) => ({ tipo: 'platillo' as const, cant: l.cant, nombre: l.nombre, importe: m(l.total) })), { tipo: 'guiones' }]} />
              <R c="desglose">
                <PapelImpreso partes={[{ tipo: 'suma', nombre: 'Subtotal', valor: m(T.subtotal) }, { tipo: 'suma', nombre: 'IVA 16\u00a0%', valor: m(T.iva) }]} />
              </R>
              <PapelImpreso partes={[{ tipo: 'total', nombre: 'Total', valor: mxn(T.total) }]} />
              {papel === 'ticket' && <R c="pago">
                <PapelImpreso partes={[{ tipo: 'suma', nombre: 'Pago', valor: 'Tarjeta' }]} />
              </R>}
              <R c="qr">
                <PapelImpreso partes={[{ tipo: 'qr', dato: 'https://morphiq.com.mx' }]} />
              </R>
              <C c="gracias" t={mensaje} />
                </>
              )}
            </div>
          </div>
        </div>
        <span className="tc-suelo" aria-hidden />
        <img className="tc-impresora" src={IMP80} alt="" data-ve={mm === '80' ? '' : undefined} />
        <img className="tc-impresora" src={IMP58} alt="" data-ve={mm === '58' ? '' : undefined} />
      </div>
      <Tarjeta i={2} hueco="tc-ajustes" className="tc-panel">
        {opciones}
        <div className="tc-acciones">
          <Boton antes={PrinterIcon}>Imprimir prueba</Boton>
          <Boton tono="secundario" antes={File01Icon}>
            Guardar en PDF
          </Boton>
        </div>
      </Tarjeta>
      <div className="tc-barra">
        <Boton tono="secundario" antes={Settings02Icon} onClick={() => setAjustes(true)}>
          Ajustes
        </Boton>
        <Boton antes={PrinterIcon}>Imprimir prueba</Boton>
      </div>
      <Hoja abierta={ajustes} alCerrar={() => setAjustes(false)} titulo="Ajustes del ticket">
        {opciones}
        <Boton tono="secundario" antes={File01Icon} className="mt-6 w-full">
          Guardar en PDF
        </Boton>
      </Hoja>
    </div>
    </Mesa.Provider>
  )
}
