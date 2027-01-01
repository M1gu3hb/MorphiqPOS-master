import { ArrowLeft01Icon, File01Icon, PrinterIcon, Settings02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import { LARGO_MENSAJE, MAX_COPIAS, RENGLONES, type PapelId, type RenglonPapel } from '~/data/papel'
import { TICKET } from '~/data/muestras'
import { fechaDePapel } from '~/data/restaurante'
import { REGRESO } from '~/site/configuracion'
import { MOTOR } from '~/site/datos/encendido'
import { LA_CAMBIAN, useSoloLaVe } from '~/site/datos/puestos'
import { adelantarFolio, ponerRenglon, quitarRenglon, setCopias, setMensaje, tomarPapel, useAjustesPapel } from '~/site/papel-negocio'
import { guardarPdf, sePuedeGuardarPdf } from '~/site/pdf'
import { Enlace } from '~/site/router'
import { loSabra, type Quedo } from '~/site/se-guarda'
import { numeroDeCorte, numeroDeFolio, useSesion } from '~/site/sesion'
import { avisar } from '~/ui/aviso'
import { Ico } from '~/ui/base'
import { antesDeCambiar } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { CAMPO, Contador } from '~/ui/entradas'
import { Hoja as Impresa } from '~/ui/escpos'
import { useEstirar } from '~/ui/estirar'
import { Hoja } from '~/ui/hoja'
import { FALLOS } from '~/ui/impresion'
import { Impresora3D } from '~/ui/impresora-3d'
import { msDeImpresion, setPapel, trabajoNuevo, useImpresora, usePapel, type Papel } from '~/ui/impresora'
import { PapelEditable } from '~/ui/papel-editable'
import { partesDeComanda, partesDeCorte, partesDePrecuenta, partesDeTicket, renglonesDe, ticketDeMuestra, type Parte } from '~/ui/papeles'
import { Senal, useSenal } from '~/ui/senal'
import type { DeLaSenal, Nombre } from '~/ui/senal-dice'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { DICE_MENSAJE, diceCopias, diceFolio, diceRenglon, diceRollo } from './piezas/ticket-dice'

// Ticket y folios (P04, aprobada el 22-12-2026): la dueña decide qué dice cada papel tocando el papel. Lo que ve es lo
// que sale: las mismas partes que van a la térmica, al PDF y a lo que se comparte (ui/papeles.ts).

const PAPELES: readonly { id: PapelId; nombre: string; largo: number }[] = [
  { id: 'ticket', nombre: 'Ticket', largo: 26 },
  { id: 'precuenta', nombre: 'Precuenta', largo: 21 },
  { id: 'comanda', nombre: 'Comanda', largo: 15 },
  { id: 'corte', nombre: 'Corte de caja', largo: 24 },
]
const ROLLOS = [
  { value: '58', label: '58 mm' },
  { value: '80', label: '80 mm' },
] as const satisfies readonly { value: Papel; label: string }[]
const CIFRAS = 6
const TOPE_FOLIO = 10 ** CIFRAS - 1

/** Los papeles de muestra, con todo lo que pueden llevar. El folio es el que sigue de verdad. */
function muestra(papel: PapelId, folio: number, corte: number, todo: boolean): Parte[] {
  // Tres platillos bastan para verlo, y así cabe entero junto a la impresora.
  const lineas = TICKET.lineas.slice(0, 3)
  const t = { ...ticketDeMuestra(lineas), folio: `MP-${folio}`, fecha: fechaDePapel(), mesero: 'Itzel', cliente: 'Renata', pago: { metodo: 'Tarjeta' } }
  if (papel === 'ticket') return partesDeTicket(t, { todo })
  if (papel === 'precuenta') return partesDePrecuenta(t, { todo })
  if (papel === 'comanda') return partesDeComanda({ mesa: t.mesa, orden: t.folio, hora: '19:40', mesero: t.mesero, lineas: TICKET.lineas.map((l, i) => ({ cant: l.cant, nombre: l.nombre, nota: i === 1 ? 'Sin rábano' : undefined })) }, { todo })
  return partesDeCorte({ caja: 'Caja 1', cajera: 'Miguel Solís', entrega: 'Maydana Herrera', fecha: fechaDePapel(), desde: '13:00', hasta: '19:40', tickets: 41, contado: 6240, diferencia: 0, deposito: 5240, fondo: 1000, venta: 21860, folio: `MP-C-${String(corte).padStart(4, '0')}` }, { todo })
}

/** Lo que miden (px, a tamaño real) la impresora y el papel más largo: el ticket con todos sus renglones. */
const MAS_LARGO = 1170

/** Cuánto se reduce el papel para que quepan él y la impresora en la altura de la pantalla (1 = tamaño real). */
function escala() {
  if (innerWidth < 700) return 0.84
  const porAncho = innerWidth < 1000 ? (innerWidth - 40) / 1090 : 1
  return Math.max(0.58, Math.min(1, (innerHeight - 31) / MAS_LARGO, porAncho))
}

/** El folio en ruedas, como un foliador: cada una sube su cifra y ninguna baja. */
function Ruedas({ valor, etiqueta, alSubir }: { valor: number; etiqueta: string; alSubir: (n: number) => void }) {
  const cifras = String(valor).padStart(CIFRAS, '0').split('')
  const primera = cifras.findIndex((c) => c !== '0')
  const id = useId()
  return (
    <div className="tk-folio">
      <span id={id}>{etiqueta}</span>
      <small>Sólo sube</small>
      <div className="tk-ruedas" role="group" aria-labelledby={id}>
        {cifras.map((c, i) => {
          const n = 10 ** (CIFRAS - 1 - i)
          return (
            <button key={i} type="button" aria-label={`Subir ${n.toLocaleString('es-MX')}`} data-cero={i < primera ? '' : undefined} disabled={valor + n > TOPE_FOLIO} onClick={() => alSubir(n)}>
              <b key={c}>{c}</b>
            </button>
          )
        })}
      </div>
      <span className="sr-only" role="status">
        {etiqueta}: {valor}
      </span>
    </div>
  )
}

type Pone<T> = Readonly<{ clave: string; dice: Nombre; ahora: T; nuevo: T; pon: (v: T) => Quedo }>
/** Lo pone, lo dice, y deshacer es volver a poner lo de antes. */
function pone<T extends string | number>(senal: DeLaSenal<string | number>, { clave, dice, ahora, nuevo, pon }: Pone<T>) {
  const antes = (senal.antesDe(clave) as T | undefined) ?? ahora
  senal.anota({ ...dice, clave, antes, deshacer: () => pon(antes), otra: () => pon(nuevo) }, pon(nuevo))
}

/** Lo que se elige de cada papel. Al cambiar de papel, lo que ese no lleva se pliega y lo demás se acomoda. */
function Opciones({ papel, rollo, folio, corte, senal }: { papel: PapelId; rollo: Papel; folio: number; corte: number; senal: DeLaSenal<string | number> }) {
  const ajustes = useAjustesPapel()
  /** El gerente de turno ve lo que es del negocio; no lo cambia. */
  const soloVe = useSoloLaVe()
  const lista = useRef<HTMLDivElement>(null)
  const conMensaje = papel === 'ticket' || papel === 'precuenta'
  const estira = useEstirar(lista, `${papel !== 'comanda'}${conMensaje}`)
  // El rollo y el mensaje son del negocio; las copias y lo que dice cada papel, de este aparato.
  const alRollo = (nuevo: Papel) => pone(senal, { clave: 'rollo', dice: diceRollo(nuevo), ahora: rollo, nuevo, pon: (v) => loSabra(setPapel(v)) })
  const alMensaje = (nuevo: string) => pone(senal, { clave: 'mensaje', dice: DICE_MENSAJE, ahora: ajustes.mensaje, nuevo, pon: (v) => loSabra(setMensaje(v)) })
  const lasCopias = (nuevo: number) => pone(senal, { clave: `copias-${papel}`, dice: diceCopias(papel, nuevo), ahora: ajustes.copias[papel], nuevo, pon: (v) => setCopias(papel, v) })
  const sube = (cual: 'folioDesde' | 'corteDesde', n: number) => senal.anota({ ...diceFolio(cual, n), clave: cual }, adelantarFolio(cual, n))
  return (
    <div ref={lista} {...estira} className="tk-opciones">
      <div data-e="rollo" className="tk-fila">
        <span>Rollo</span>
        <Segmentado etiqueta="Ancho del rollo" opciones={ROLLOS} valor={rollo} alCambiar={alRollo} deshabilitado={soloVe} talla="sm" />
      </div>
      <div data-e="copias" className="tk-fila">
        <span>Copias</span>
        <Contador valor={ajustes.copias[papel]} alCambiar={lasCopias} min={1} max={MAX_COPIAS} etiqueta="Copias" />
      </div>
      {/* Con el motor los folios los pone el servidor, de corrido entre todas las cajas. */}
      {!MOTOR && papel !== 'comanda' && (
        <div data-e="folio">
          {papel === 'corte' ? (
            <Ruedas valor={corte} etiqueta="Siguiente corte" alSubir={(n) => sube('corteDesde', corte + n)} />
          ) : (
            <Ruedas valor={folio} etiqueta="Siguiente folio" alSubir={(n) => sube('folioDesde', folio + n)} />
          )}
        </div>
      )}
      {conMensaje && (
        <label data-e="mensaje" className="tk-mensaje">
          <span>Mensaje al final</span>
          <input className={soloVe ? `${CAMPO} text-suave` : CAMPO} readOnly={soloVe} value={ajustes.mensaje} maxLength={LARGO_MENSAJE} onChange={(e) => alMensaje(e.target.value)} />
        </label>
      )}
      {MOTOR && (
        <p data-e="de-quien" className="a-etiqueta">
          {soloVe ? `${conMensaje ? 'El rollo y el mensaje los' : 'El rollo lo'} cambia ${LA_CAMBIAN}` : `${conMensaje ? 'El rollo y el mensaje son' : 'El rollo es'} de todo el negocio`}. Lo demás, de este aparato.
        </p>
      )}
    </div>
  )
}

export default function Ticket() {
  const ajustes = useAjustesPapel()
  const senal = useSenal<string | number>('negocio')
  const turno = useSesion()
  const rollo = usePapel()
  const impresora = useImpresora()
  const [papel, elegir] = useState<PapelId>(tomarPapel)
  const [k, setK] = useState(escala)
  const [abierta, setAbierta] = useState(false)
  const raiz = useRef<HTMLDivElement>(null)
  const seguir = useRef<string | null>(null)
  const fueraDelPapel = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const mide = () => setK(escala())
    addEventListener('resize', mide)
    return () => removeEventListener('resize', mide)
  }, [])
  // Con el teclado, el foco sigue al renglón: del papel a su tira y de regreso.
  useEffect(() => {
    if (!seguir.current) return
    raiz.current?.querySelector<HTMLElement>(seguir.current)?.focus()
    seguir.current = null
  }, [ajustes.fuera])

  // Cambió algo después de un fallo: lo que sigue es una prueba nueva, no reintentar el papel de antes.
  const { fase, cerrar } = impresora
  useEffect(() => {
    if (fase === 'fallo') cerrar()
    // Sólo al cambiar el papel, nunca al llegar el fallo.
  }, [papel, ajustes])

  const folio = numeroDeFolio(turno)
  const corte = numeroDeCorte(turno)
  const fuera = ajustes.fuera[papel]
  const todas = useMemo(() => muestra(papel, folio, corte, true), [papel, folio, corte, ajustes])
  const tiras = [...new Set(todas.flatMap((p) => (p.clave && fuera.includes(p.clave) ? [p.clave] : [])))]

  const estiraTiras = useEstirar(fueraDelPapel, `${papel}:${tiras.join()}`, { entra: false })

  const conTeclado = () => !!document.activeElement?.matches(':focus-visible')
  const renglon = (r: RenglonPapel, va: boolean) => {
    const [pon, quita] = [() => ponerRenglon(papel, r), () => quitarRenglon(papel, r)]
    senal.anota({ ...diceRenglon(papel, r, va), clave: `renglon-${papel}-${r}`, deshacer: va ? quita : pon, otra: va ? pon : quita }, va ? pon() : quita())
  }
  const quitar = (r: RenglonPapel) => {
    if (conTeclado()) seguir.current = `[data-tira="${r}"]`
    renglon(r, false)
  }
  const poner = (r: RenglonPapel) => {
    if (conTeclado()) seguir.current = `[data-renglon="${r}"]`
    renglon(r, true)
  }
  const imprimir = () => {
    const partes = muestra(papel, folio, corte, false)
    impresora.imprimir(trabajoNuevo(msDeImpresion(renglonesDe(partes)), { papel: (o) => new Impresa(partes, o), veces: ajustes.copias[papel] }))
  }
  const pdf = () =>
    void guardarPdf(new Impresa(muestra(papel, folio, corte, false), { columnas: rollo === '58' ? 32 : 48 }), Number(rollo), `${papel}-de-prueba`)
      .catch(() => false)
      .then((listo) => {
        if (!listo) avisar({ titulo: 'No se pudo guardar el PDF', detalle: 'Este navegador no dejó dibujar el papel.', icono: File01Icon })
      })

  const fallo = impresora.fase === 'fallo' && impresora.fallo ? FALLOS[impresora.fallo] : null
  const boton = (
    <Boton antes={PrinterIcon} disabled={impresora.ocupada} aria-busy={impresora.ocupada || undefined} onClick={imprimir}>
      {impresora.ocupada ? 'Imprimiendo…' : fallo ? 'Reintentar' : 'Imprimir prueba'}
    </Boton>
  )
  const guardar = sePuedeGuardarPdf() && (
    <Boton tono="secundario" antes={File01Icon} onClick={pdf}>
      Guardar en PDF
    </Boton>
  )
  const queja = fallo && (
    <p className="tk-queja" role="alert">
      <b>{fallo.titulo}.</b> {fallo.detalle}
    </p>
  )
  const opciones = <Opciones papel={papel} rollo={rollo} folio={folio} corte={corte} senal={senal} />
  return (
    <div ref={raiz} className="tk" data-papel={rollo} style={{ '--k': k } as CSSProperties}>
      <Suelta i={0} className="tk-cabeza">
        <Enlace a={REGRESO[0]} className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          {REGRESO[1]}
        </Enlace>
        <h1>
          Ticket <br className="max-lg:hidden" />y folios
        </h1>
        <div className="tk-papeles" role="group" aria-label="Qué papel">
          {PAPELES.map((p) => (
            <button key={p.id} type="button" aria-pressed={papel === p.id} disabled={impresora.ocupada} onClick={() => (antesDeCambiar(), elegir(p.id))}>
              <i style={{ height: p.largo }} aria-hidden />
              {p.nombre}
            </button>
          ))}
        </div>
      </Suelta>
      <div ref={fueraDelPapel} {...estiraTiras} className="tk-tiras" role="group" aria-label="Fuera del papel">
        {tiras.map((r, i) => (
          <button key={`${papel}-${r}`} type="button" data-e={`${papel}-${r}`} data-tira={r} style={{ '--giro': `${((i * 7 + r.length * 5) % 9) - 4}deg` } as CSSProperties} aria-label={`Poner en el papel: ${RENGLONES[r]}`} onClick={() => poner(r)}>
            {RENGLONES[r]}
          </button>
        ))}
      </div>
      <Impresora3D control={impresora} rollo={rollo} cual={papel}>
        <PapelEditable partes={todas} fuera={fuera} alQuitar={quitar} />
      </Impresora3D>
      <Tarjeta i={2} hueco="tk-ajustes" className="tk-panel">
        {opciones}
        {queja}
        <div className="tk-acciones">
          {boton}
          {guardar}
        </div>
      </Tarjeta>
      <div className="tk-barra">
        {queja}
        <Boton tono="secundario" antes={Settings02Icon} onClick={() => setAbierta(true)}>
          Ajustes
        </Boton>
        {boton}
      </div>
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} titulo="Ajustes del papel">
        {opciones}
        {guardar && <div className="tk-acciones">{guardar}</div>}
      </Hoja>
      <Senal de={senal} muestra=".tk-escena" panel=".tk-panel" />
      <span className="sr-only" role="status">
        {impresora.ocupada ? 'Imprimiendo la prueba' : impresora.fase === 'impreso' ? 'Prueba impresa' : ''}
      </span>
    </div>
  )
}
