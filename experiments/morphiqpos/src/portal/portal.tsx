import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'

import { CATEGORIAS } from '~/data/menu'

import { useAcciones, useRecibido, useSigoAqui } from './acciones'
import { useDicho, useLoAjeno } from './avisos'
import { vars } from './base'
import { Buscar } from './buscar'
import type { Hex, Tema } from './colores'
import { Cuenta } from './cuenta'
import { faltaElegir, opcionesDe } from './datos/carta'
import { porPedir } from './datos/cuenta'
import type { Foto, Platillo, Puerta } from './datos/tipos'
import type { Seccion } from './de-carta'
import { armado, conDiseno, reglasDeColor } from './disenos'
import { seccionesDe, type Estilo } from './estilos'
import { Fondo, funde } from './fondo'
import { LaMesa } from './la-mesa'
import { irASeccion, type Lleva } from './lleva'
import { Muelle } from './muelle'
import { Parado } from './parado'
import { HojaPlatillo } from './platillo'
import { GUIA, loQuePasa, SOLO_VER } from './textos'
import { cartaYa, traeDiseno, traeLetra } from './trae'
import { Valorar } from './valorar'
import { useAtras } from './ventana'
import { vuela } from './vuela'

// EL PORTAL DEL COMENSAL. Lee la foto de la mesa, manda gestos y arma la pantalla con las piezas del diseño elegido. Ocupa la
// caja en que lo pongan: el teléfono del comensal o el de «Portal QR» en Configuración.

type Encima = 'carta' | 'mesa' | 'cuenta' | 'buscar'
const VISTA_GUIA = 'morphiqpos-portal-guia'

const porSecciones = (carta: readonly Platillo[], estilo: Estilo): readonly Seccion[] =>
  seccionesDe(estilo, CATEGORIAS.map((c) => c.id).filter((c) => carta.some((p) => p.categoria === c))).map((id) => ({ id, nombre: CATEGORIAS.find((c) => c.id === id)!.nombre, platillos: carta.filter((p) => p.categoria === id) }))
const soloVer = (f: Foto): Foto => ({ ...f, puede: { ...f.puede, pide: false, llamar: false, cuenta: false } })

export function Portal({ puerta, tema, colorNegocio, lleva }: { puerta: Puerta; /** El del teléfono. */ tema: Tema; colorNegocio?: Hex; /** Sólo en «Portal QR»: enseña lo que se está cambiando. */ lleva?: Lleva }) {
  const real = useSyncExternalStore(puerta.alCambiar, puerta.foto, puerta.foto)
  const [viendo, setViendo] = useState(false)
  // «Ver la carta mientras»: sólo verla. Para pedir hay que leer otra vez el código.
  const mira = viendo && (real.parada === 'pagada' || real.parada === 'cerrada' || real.toca !== null)
  const foto = useMemo(() => (mira ? soloVer(real) : real), [real, mira])

  // Un diseño que no ha llegado se ve como el de fábrica; al llegar, se cambia solo.
  const [, llego] = useState(0)
  const pedido = foto.guardado.diseno
  const hay = !!cartaYa(pedido)
  const a = useMemo(() => armado(conDiseno(foto.guardado, (d) => !!cartaYa(d)), tema, colorNegocio), [foto.guardado, hay, tema, colorNegocio])
  const { estilo } = a
  useEffect(() => {
    if (!hay) void traeDiseno(pedido).then((si) => si && llego((n) => n + 1))
  }, [pedido, hay])
  useEffect(() => traeLetra(estilo.letra), [estilo.letra])

  const raiz = useRef<HTMLDivElement>(null)
  const fondo = useRef<HTMLDivElement>(null)
  const [vista, setVista] = useState<Encima>('carta')
  const [abierto, setAbierto] = useState<string | null>(null)
  const [paso, di] = useDicho()
  const hace = useAcciones(puerta, foto, di)
  const sigue = useSigoAqui(puerta, foto)
  useLoAjeno(foto, di)
  useRecibido(foto, di)

  const secciones = useMemo(() => porSecciones(foto.carta, estilo), [foto.carta, estilo])
  const colores = useMemo(() => reglasDeColor(foto.colores, a.tema), [foto.colores, a.tema])
  const pantalla = mira ? vista : foto.parada ? 'parado' : foto.toca ? 'valorar' : vista
  const hoja = abierto && pantalla !== 'parado' && pantalla !== 'valorar' ? (foto.carta.find((p) => p.id === abierto) ?? null) : null
  const atras = () => (abierto ? setAbierto(null) : setVista('carta'))
  useAtras(lleva ? 0 : Number(vista !== 'carta') + Number(!!abierto), atras)
  useEffect(() => {
    if (!lleva) return
    setAbierto(null)
    setVista(lleva.vista)
    const cuadro = requestAnimationFrame(() => irASeccion(raiz.current, secciones.findIndex((s) => s.id === lleva.seccion)))
    return () => cancelAnimationFrame(cuadro)
  }, [lleva?.vez])
  // Pagaron o apagaron el portal con algo abierto: al volver se empieza por la carta.
  useEffect(() => {
    if (pantalla !== 'parado' && pantalla !== 'valorar') return
    setAbierto(null)
    setVista('carta')
  }, [pantalla])

  const queda = mira ? SOLO_VER : loQuePasa(foto)
  useGuia(!lleva && foto.puede.pide && !foto.trayendo && pantalla === 'carta' && !queda, di)
  const dicho = paso ?? queda

  const abre = (p: Platillo) => {
    di(null)
    setAbierto(p.id)
  }
  const suma = async (p: Platillo, desde: Element) => {
    // El término siempre se pregunta; lo obligatorio que no trae nada de fábrica, y lo que se pesa, también se abren.
    if (p.peso || p.grupos?.some((g) => g.id === 'termino') || faltaElegir(p, opcionesDe(p)).length) return abre(p)
    vuela(raiz.current, p.categoria, desde)
    await hace.sumar(p, { opciones: opcionesDe(p), cantidad: 1, nota: '' })
  }

  const Carta = cartaYa(estilo.diseno)!
  const deCarta = { foto, estilo, secciones, alAbrir: abre, alSumar: (p: Platillo, d: Element) => void suma(p, d) }
  const cierra = () => setVista('carta')
  return (
    <div className="p-tema" {...(a.tema !== tema && { 'data-theme': a.tema, 'data-paleta': 'cielo' })}>
      {colores && <style>{colores}</style>}
      <div className="p" ref={raiz} {...a.atributos} style={vars(a.vars)} data-vista={pantalla} data-ver={foto.puede.pide ? undefined : ''} data-dice={dicho ? '' : undefined} onPointerDownCapture={sigue} onKeyDownCapture={sigue}>
        <Fondo caja={fondo} secciones={secciones} vista={pantalla} />
        {pantalla === 'parado' && <Parado foto={foto} por={foto.parada!} alVerCarta={() => setViendo(true)} />}
        {pantalla === 'valorar' && <Valorar foto={foto} pregunta={estilo.ve.calificar} dicho={paso} alEnviar={(n, c) => void hace.calificar(n, c)} alVerCarta={() => setViendo(true)} />}
        {pantalla !== 'parado' && pantalla !== 'valorar' && (
          <>
            <div className="p-plano" inert={pantalla !== 'carta' || !!hoja}>
              <Carta {...deCarta} alFundir={(alturas) => funde(fondo.current, alturas)} alBuscar={() => setVista('buscar')} />
              <Muelle foto={foto} estilo={estilo} traza={a.traza.muelle} dicho={dicho} alLlamar={() => void hace.llamar()} alVer={() => setVista('mesa')} alCuenta={() => setVista('cuenta')} />
            </div>
            <div className="p-encima" inert={!!hoja}>
              {vista === 'buscar' && <Buscar {...deCarta} dicho={paso} alCerrar={cierra} />}
              {vista === 'mesa' && <LaMesa foto={foto} estilo={estilo} fallo={hace.fallo && porPedir(foto.lineas).length > 0} dicho={paso} alCerrar={cierra} alPedir={() => void hace.pedir()} alQuitar={(l) => void hace.quitar(l)} alNombrar={(n) => void hace.nombrar(n)} />}
              {vista === 'cuenta' && <Cuenta foto={foto} estilo={estilo} dicho={paso} alCerrar={cierra} alPedir={(p) => void hace.pedirCuenta(p)} alVerMesa={() => setVista('mesa')} />}
            </div>
            {hoja && (
              <HojaPlatillo
                key={hoja.id}
                p={hoja}
                foto={foto}
                estilo={estilo}
                dicho={paso}
                alCerrar={() => setAbierto(null)}
                alAlergia={(t) => void hace.alergia(t)}
                alSumar={(e, desde) =>
                  void hace.sumar(hoja, e).then((no) => {
                    if (no) return
                    vuela(raiz.current, hoja.categoria, desde)
                    setAbierto(null)
                  })
                }
              />
            )}
          </>
        )}
      </div>
    </div>
  )
}

/** La primera vez que alguien abre la carta en ese teléfono: cómo se usa, en un renglón. */
function useGuia(toca: boolean, di: (t: string, dura?: number) => void) {
  useEffect(() => {
    if (!toca) return
    try {
      if (localStorage.getItem(VISTA_GUIA)) return
      localStorage.setItem(VISTA_GUIA, '1')
    } catch {
      return
    }
    di(GUIA, 7000)
  }, [toca])
}
