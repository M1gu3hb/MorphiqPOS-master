import { Add01Icon, ArrowDown01Icon, ArrowLeft01Icon, ArrowRight01Icon, PrinterIcon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'

import { colorQueSeLee, seOscurece } from '~/data/color-codigo'
import { hojasPara, invitacion, MEDIDAS, pintaCodigo, pintaHoja, porHoja, seLee, vaAcostada, type CodigoMesa, type DisenoCodigo, type Medida, type Punto } from '~/data/codigos'
import { esDeLlevar } from '~/data/llevar'
import { momento } from '~/momentos'
import type { Hex } from '~/portal/colores'
import { COLOR_DE_CASA } from '~/portal/disenos'
import { cambiaLlave, ponDiseno, quedanImpresos, regresa, useCodigos, type Quedo } from '~/site/codigos-mesas'
import { MOTOR } from '~/site/datos/encendido'
import { llegoElPuesto } from '~/site/datos/puesto-del-motor'
import { alVerElPortal } from '~/site/datos/al-ver-el-portal'
import { useEnLinea } from '~/site/idavuelta'
import { imprimeHojas, type Hoja } from '~/site/imprime-hojas'
import { useNegocio } from '~/site/negocio-vivo'
import { usePuesto } from '~/site/portal-qr'
import { usePrefs } from '~/site/prefs'
import { Enlace, navegar } from '~/site/router'
import { nombreDeMesa, useSesion } from '~/site/sesion'
import { AcrilicosDeMesas, type MesaConCodigo, type Suceso } from '~/ui/acrilicos-mesas'
import { Ico, teclasRadio } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableCerrar, DesplegableNota, DesplegableTitulo } from '~/ui/menus'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { Paleta } from './piezas/portal-paleta'
import { Grupo } from './piezas/portal-renglones'

// CÓDIGOS DE LAS MESAS (P28). Cada mesa tiene su acrílico: el elegido está al frente y los demás en su repisa. El código no
// dice qué mesa es, así que cambiarle el número o el nombre a una mesa nunca lo rompe. El botón negro ya sabe cuáles faltan.

const SUGERIDOS: readonly { hex: string; nombre: string }[] = [
  { hex: '#15141d', nombre: 'Negro' },
  { hex: colorQueSeLee(COLOR_DE_CASA), nombre: 'El del negocio' },
  { hex: '#7a2233', nombre: 'Vino' },
  { hex: '#14532d', nombre: 'Verde botella' },
  { hex: '#1f4fb8', nombre: 'Azul' },
]
type Forma = { id: string; punto: Punto; logo: boolean; nombre: string }
const FORMAS: readonly Forma[] = [
  { id: 'cuadro', punto: 'cuadro', logo: false, nombre: 'Cuadros' },
  { id: 'redondo', punto: 'redondo', logo: false, nombre: 'Redondo' },
  { id: 'cuadro-logo', punto: 'cuadro', logo: true, nombre: 'Cuadros con tu inicial' },
  { id: 'redondo-logo', punto: 'redondo', logo: true, nombre: 'Redondo con tu inicial' },
]
/** Lo que tarda en llenarse cada acrílico al imprimir (maqueta/acrilicos-vivos.ts). */
const IMPRIME = { empieza: 260, cada: 55, acaba: 200 }
/** Puntos por centímetro del papel: 300 por pulgada. */
const NITIDEZ = 118

/** Lo que no es lo de siempre, para verlo cuando se quiera: `?caso=muchas`. */
const casoDe = () => (typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('caso'))
const CUANTAS: Readonly<Record<string, number>> = { 'sin-mesas': 0, una: 1, muchas: 48 }
const deCaso = (caso: string | null, ns: readonly number[]) => (caso && caso in CUANTAS ? Array.from({ length: CUANTAS[caso]! }, (_, i) => ns[i] ?? i + 1) : ns)

const falta = (m: MesaConCodigo) => m.vacio || m.viejo
const cuantasHojas = (n: number) => (n === 1 ? '1 hoja carta' : `${n} hojas carta`)
const queDice = (m: MesaConCodigo) => {
  if (m.vacio) return m.impreso ? 'Código nuevo, sin imprimir. El de antes ya no abre.' : 'Todavía no se imprime.'
  return m.viejo ? `Su papel dice «${m.impreso!.nombre}». Abre bien; falta imprimir el nombre.` : 'Impreso. Abre la carta de esta mesa.'
}

/** Lo último que se hizo, para deshacerlo. */
type Toque = { que: string; /** Nulo: el servidor todavía no contesta. */ bien: boolean | null; diseno?: DisenoCodigo; mesas?: readonly CodigoMesa[]; salio?: DisenoCodigo | null }
type Impresion = 'no' | 'va' | 'falla'

export default function Codigos() {
  const negocio = useNegocio().nombre
  const { version } = usePrefs()
  const { puede } = usePuesto()
  const enLinea = useEnLinea()
  const [caso] = useState(casoDe)
  const enElMapa = useSesion().mesas
  const ns = useMemo(() => deCaso(caso, enElMapa.map((m) => m.n).filter((n) => !esDeLlevar(n)).sort((a, b) => a - b)), [caso, enElMapa])
  const { diseno: d, salio, codigos, espera } = useCodigos(ns)
  const [tocada, setTocada] = useState<number | null>(null)
  const [toque, setToque] = useState<Toque | null>(null)
  const [suceso, setSuceso] = useState<Suceso | null>(null)
  const [imprime, setImprime] = useState<Impresion>('no')
  const [abre, setAbre] = useState<boolean | null>(null)
  const vivo = useRef(true)
  useEffect(alVerElPortal, [])
  useEffect(() => {
    vivo.current = true
    return () => void (vivo.current = false)
  }, [])

  const mesas = useMemo<readonly MesaConCodigo[]>(
    () =>
      codigos.map((c) => {
        const nombre = nombreDeMesa(c.n)
        const vacio = c.impreso?.llave !== c.llave
        return { ...c, nombre, vacio, viejo: !vacio && c.impreso?.nombre !== nombre }
      }),
    [codigos, enElMapa],
  )
  const m = mesas.find((x) => x.n === tocada) ?? mesas[0]
  const invita = invitacion(puede.pide)
  const pendientes = JSON.stringify(d) === JSON.stringify(salio ?? d) ? mesas.filter(falta) : mesas
  const van = pendientes.length ? pendientes : mesas

  // Se lee de verdad, con el mismo lector del punto de venta: si un diseño no se leyera, aquí se diría.
  useEffect(() => {
    if (!m) return
    let sigue = true
    const t = window.setTimeout(() => void seLee(m.llave, d, negocio[0]).then((si) => sigue && setAbre(si)), 160)
    return () => {
      sigue = false
      window.clearTimeout(t)
    }
  }, [m?.llave, d, negocio])

  const elegir = (n: number) => {
    if (n === m?.n) return
    momento('opcion')
    setTocada(n)
  }
  const pasa = (que: Suceso['que'], cuales: readonly number[]) => setSuceso((s) => ({ que, ns: cuales, vez: (s?.vez ?? 0) + 1 }))
  /** Se dice que quedó cuando se sabe. */
  const anota = (quedo: Quedo, como: (t: Toque | null) => Omit<Toque, 'bien'>) => {
    let mio: Toque | null = null
    setToque((t) => (mio = { ...como(t), bien: quedo instanceof Promise ? null : quedo }))
    if (quedo instanceof Promise) void quedo.then((bien) => vivo.current && setToque((t) => (t === mio && t ? { ...t, bien } : t)))
  }
  const cambia = (que: string, si: Partial<DisenoCodigo>) => {
    momento('opcion')
    anota(ponDiseno(si), (t) => ({ que, diseno: t?.que === que ? t.diseno : d }))
  }
  const deshacer = () => {
    if (!toque) return
    momento('deshacer')
    if (toque.diseno) ponDiseno(toque.diseno)
    if (toque.mesas) regresa(toque.mesas, toque.salio)
    if (toque.que === 'codigo') pasa('rompe', toque.mesas!.map((x) => x.n))
    setToque(null)
  }
  const guardado = (que: string): ReactNode =>
    toque?.que === que && (
      <span className="pq-guardado">
        {toque.bien === null ? <span>Guardando</span> : toque.bien ? <span>{enLinea ? 'Guardado' : 'Se guarda al volver'}</span> : <b role="alert">No se guardó</b>}
        {toque.bien !== null && !(MOTOR && !toque.bien) && (
          <button type="button" onClick={deshacer}>
            Deshacer
          </button>
        )}
      </span>
    )
  const cambiarCodigo = () => {
    if (!m) return
    momento('quitar')
    setTocada(m.n)
    const mesas = codigos.filter((c) => c.n === m.n)
    anota(cambiaLlave(m.n), () => ({ que: 'codigo', mesas }))
    pasa('rompe', [m.n])
  }
  const imprimir = async (cuales: readonly MesaConCodigo[]) => {
    momento('ticket')
    setToque(null)
    setImprime('va')
    const papeles = cuales.map(({ n, llave, nombre }) => ({ n, llave, nombre }))
    const caben = porHoja(d.mide)
    const hojas = Array.from({ length: hojasPara(papeles.length, d.mide) }, (_, i): Hoja => {
      const suyos = papeles.slice(i * caben, (i + 1) * caben).map((p) => ({ llave: p.llave, rotulo: { mesa: p.nombre, negocio, inicial: negocio[0], invita } }))
      return (l) => pintaHoja(l, NITIDEZ, suyos, d)
    })
    try {
      if (caso === 'no-imprimio') throw new Error('caso')
      await imprimeHojas(hojas, vaAcostada(d.mide))
    } catch {
      if (!vivo.current) return
      momento('error')
      return setImprime('falla')
    }
    const suyas = papeles.map((p) => p.n)
    const antes = codigos.filter((c) => suyas.includes(c.n))
    if (vivo.current) pasa('imprime', suyas)
    // Aunque se vaya a otra pantalla, lo impreso queda anotado.
    window.setTimeout(
      () => {
        const quedo = quedanImpresos(papeles, papeles.length === mesas.length || !salio ? d : undefined, d)
        if (!vivo.current) return
        anota(quedo, () => ({ que: 'impreso', mesas: antes, salio }))
        setImprime('no')
      },
      IMPRIME.empieza + IMPRIME.cada * suyas.length + IMPRIME.acaba,
    )
  }

  return (
    <div className="pq cm" data-version={version} data-sin={m ? undefined : ''}>
      <Suelta i={0} className="pq-cabeza">
        <Enlace a="portal-qr" className="a-etiqueta cf-regreso">
          <Ico icon={ArrowLeft01Icon} size={17} />
          Portal QR
        </Enlace>
        <h1>Códigos</h1>
        {!m && espera && ns.length > 0 ? (
          <p className="pq-porque" role="status">
            {espera}
          </p>
        ) : !m ? (
          <div className="pq-porque cm-sin">
            <p>Cada mesa trae su código. Primero pon las mesas.</p>
            <Boton icono={ArrowRight01Icon} onClick={() => navegar('mapa-de-mesas')}>
              Poner mesas
            </Boton>
          </div>
        ) : (
          !puede.encendido && (!MOTOR || llegoElPuesto()) && (
            <p className="pq-porque">
              El portal está apagado: hoy no abren la carta.
              <button type="button" onClick={() => navegar('portal-qr')}>
                Encenderlo
                <Ico icon={ArrowRight01Icon} size={18} />
              </button>
            </p>
          )
        )}
      </Suelta>
      <figure className="pq-mesa" aria-label="Los acrílicos con el código de cada mesa">
        <AcrilicosDeMesas mesas={mesas} elegida={m?.n ?? 0} diseno={d} negocio={negocio} invita={invita} suceso={suceso} alElegir={elegir} />
      </figure>
      {m && (
        <div className="pq-lado">
          <Tarjeta i={1} className="pq-panel cm-panel">
            <div className="cm-mesa">
              <div className="cm-titulo">
                <CualMesa mesas={mesas} elegida={m} alElegir={elegir} />
                {guardado('codigo')}
              </div>
              <p>{queDice(m)}</p>
              <div className="cm-botones">
                <Boton tono="secundario" talla="chico" onClick={() => void imprimir([m])} aria-disabled={imprime === 'va' || undefined}>
                  Imprimir éste
                </Boton>
                <CambiarCodigo nombre={m.nombre} enMesa={!m.vacio} sinRed={!enLinea} alCambiar={cambiarCodigo} />
              </div>
            </div>
            <div className="pq-dentro cm-todos">
              <Colores d={d} guardado={guardado('color')} alPoner={(color) => cambia('color', { color })} />
              <Grupo titulo="Forma" lleva={FORMAS.find((f) => f.punto === d.punto && f.logo === d.logo)!.nombre} guardado={guardado('forma')}>
                <div className="pq-muestras cm-formas" role="radiogroup" aria-label="Forma del código">
                  {FORMAS.map((f) => {
                    const si = f.punto === d.punto && f.logo === d.logo
                    return (
                      <button key={f.id} type="button" role="radio" aria-checked={si} aria-label={f.nombre} title={f.nombre} tabIndex={si ? 0 : -1} onKeyDown={teclasRadio} onClick={() => cambia('forma', { punto: f.punto, logo: f.logo })}>
                        <Muestra d={{ ...d, punto: f.punto, logo: f.logo }} llave={m.llave} inicial={negocio[0]} />
                      </button>
                    )
                  })}
                </div>
              </Grupo>
              <Grupo titulo="Lo que mide el código" guardado={guardado('mide')}>
                <Segmentado etiqueta="Lo que mide el código" opciones={MEDIDAS.map((v) => ({ value: String(v), label: `${v} cm` }))} valor={String(d.mide)} alCambiar={(v) => cambia('mide', { mide: Number(v) as Medida })} />
              </Grupo>
              <Grupo titulo="Toca lo que no quieras imprimir" guardado={guardado('dice')}>
                <div className="pq-ve">
                  {(['negocio', 'escanea'] as const).map((k) => (
                    <button key={k} type="button" aria-pressed={d[k]} onClick={() => cambia('dice', { [k]: !d[k] })}>
                      {k === 'negocio' ? negocio : invita}
                    </button>
                  ))}
                </div>
              </Grupo>
            </div>
            <div className="cm-imprime">
              <Boton antes={PrinterIcon} cargando={imprime === 'va'} data-sonido="ninguno" onClick={() => void imprimir(van)}>
                {imprime === 'falla' ? 'Volver a imprimir' : van.length === mesas.length ? (mesas.length === 1 ? 'Imprimir' : `Imprimir los ${mesas.length}`) : van.length === 1 ? 'Imprimir el que falta' : `Imprimir los ${van.length} que faltan`}
              </Boton>
              {toque?.que === 'impreso' ? (
                <p role="status">
                  <span>{toque.mesas!.length === 1 ? 'Quedó como impreso.' : `Quedaron ${toque.mesas!.length} como impresos.`}</span>
                  <button type="button" onClick={deshacer}>
                    No salieron
                  </button>
                </p>
              ) : (
                <p role="status">
                  {imprime === 'falla' ? (
                    <b>No se pudo mandar. Revisa que la impresora esté conectada.</b>
                  ) : (
                    <>
                      <span>{cuantasHojas(hojasPara(van.length, d.mide))}</span>
                      <span>{abre === false ? 'Así no se lee: elige otra forma.' : abre ? 'Probado: se lee.' : ''}</span>
                    </>
                  )}
                </p>
              )}
              {van.length < mesas.length && imprime !== 'falla' && toque?.que !== 'impreso' && (
                <button type="button" className="cm-todas" onClick={() => void imprimir(mesas)}>
                  Imprimir los {mesas.length}
                </button>
              )}
            </div>
          </Tarjeta>
        </div>
      )}
    </div>
  )
}

function CualMesa({ mesas, elegida, alElegir }: { mesas: readonly MesaConCodigo[]; elegida: MesaConCodigo; alElegir: (n: number) => void }) {
  const [abierto, setAbierto] = useState(false)
  return (
    <Desplegable open={abierto} onOpenChange={setAbierto}>
      <DesplegableBoton className="cm-cual" aria-label={`${elegida.nombre}. Elegir otra mesa`}>
        <span>{elegida.nombre}</span>
        <Ico icon={ArrowDown01Icon} size={20} />
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="start" className="cm-caja-mesas">
        <DesplegableTitulo>¿Cuál mesa?</DesplegableTitulo>
        <div className="cm-numeros a-desliza">
          {mesas.map((x) => (
            <button
              key={x.n}
              type="button"
              aria-pressed={x.n === elegida.n}
              aria-label={falta(x) ? `${x.nombre}, falta imprimir` : x.nombre}
              data-falta={falta(x) ? '' : undefined}
              onClick={() => {
                alElegir(x.n)
                setAbierto(false)
              }}
            >
              {/^Mesa \d+$/.test(x.nombre) ? x.nombre.slice(5) : x.nombre}
            </button>
          ))}
        </div>
      </DesplegableCaja>
    </Desplegable>
  )
}

function CambiarCodigo({ nombre, enMesa, sinRed, alCambiar }: { nombre: string; /** El de ahora ya está impreso. */ enMesa: boolean; sinRed: boolean; alCambiar: () => void }) {
  return (
    <Desplegable>
      <DesplegableBoton talla="chico" disabled={sinRed} title={sinRed ? 'Hace falta internet' : undefined}>
        Cambiar el código
      </DesplegableBoton>
      <DesplegableCaja sobre="edge" align="end" className="cm-caja-cambia">
        <DesplegableTitulo>¿Cambiar el de {nombre}?</DesplegableTitulo>
        <DesplegableNota>{enMesa ? 'El que está hoy en la mesa deja de abrir. Hay que imprimir y poner el nuevo.' : 'Se hace otro. El de ahora no se ha impreso.'}</DesplegableNota>
        <DesplegableCerrar className="a-boton cm-confirma" data-tono="primario" onClick={alCambiar}>
          <span className="a-boton-contenido">Cambiarlo</span>
        </DesplegableCerrar>
      </DesplegableCaja>
    </Desplegable>
  )
}

function Colores({ d, guardado, alPoner }: { d: DisenoCodigo; guardado: ReactNode; alPoner: (hex: string) => void }) {
  const sugerido = SUGERIDOS.find((s) => s.hex === d.color)
  return (
    <Grupo titulo="Color" lleva={sugerido?.nombre ?? 'El tuyo'} guardado={guardado} nota={seOscurece(d.color) ? 'Va un poco más oscuro, para que toda cámara lo lea.' : undefined}>
      <div className="pq-muestras pq-tonos">
        <div role="radiogroup" aria-label="Color del código">
          {SUGERIDOS.map((s, i) => (
            <button key={s.hex} type="button" role="radio" aria-checked={sugerido === s} aria-label={s.nombre} title={s.nombre} tabIndex={sugerido === s || (!sugerido && i === 0) ? 0 : -1} onKeyDown={teclasRadio} onClick={() => alPoner(s.hex)}>
              <i style={{ background: s.hex }} />
            </button>
          ))}
        </div>
        <Desplegable>
          <DesplegableBoton redondo aria-label="Otro color" title="Otro color" className="pq-otro" data-elegida={sugerido ? undefined : ''}>
            {sugerido ? <Ico icon={Add01Icon} size={20} /> : <i style={{ background: colorQueSeLee(d.color) }} />}
          </DesplegableBoton>
          <DesplegableCaja className="pq-caja-color" side="top" sobre="edge" align="end">
            <DesplegableTitulo>Otro color</DesplegableTitulo>
            <Paleta valor={sugerido ? null : (d.color as Hex)} alPoner={alPoner} />
          </DesplegableCaja>
        </Desplegable>
      </div>
    </Grupo>
  )
}

/** Un pedazo del código de verdad, para ver la forma. */
function Muestra({ d, llave, inicial }: { d: DisenoCodigo; llave: string; inicial?: string }) {
  const l = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = l.current?.getContext('2d')
    if (!c) return
    c.clearRect(0, 0, 168, 168)
    pintaCodigo(c, 4, 4, 160, llave, d, inicial)
  }, [d, llave, inicial])
  return <canvas ref={l} width={168} height={168} aria-hidden />
}
