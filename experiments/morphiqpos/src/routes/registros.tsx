import { Cancel01Icon, Download04Icon, Search01Icon } from '@hugeicons/core-free-icons'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'

import { buscarSucesos, esDeLoMismo, type Clase, type Suceso } from '~/data/registros'
import { momento } from '~/momentos'
import { hojaDe, useRegistros } from '~/site/datos/registros'
import { avisar } from '~/ui/aviso'
import { Ico, useMedia } from '~/ui/base'
import { Boton, Segmentado } from '~/ui/controles'
import { Hoja } from '~/ui/hoja'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { DibujoDelDia } from './piezas/registros-dia'
import { ParaMirar, SuHilo } from './piezas/registros-hilo'
import { ListaDelDia } from './piezas/registros-lista'

// Registros (P16): qué pasó, quién y cuándo. Arriba, el día entero dibujado; abajo, cada cosa como se diría. Tocar una enciende
// las que son de lo mismo —la mesa 16 desde que se abrió hasta que se cobró— y a un lado se leen en orden.

type Filtro = 'todo' | Clase
const DIAS: readonly { value: Dia; label: string }[] = [
  { value: 'ayer', label: 'Ayer' },
  { value: 'hoy', label: 'Hoy' },
]
const FILTROS: readonly { value: Filtro; label: string }[] = [
  { value: 'todo', label: 'Todo' },
  { value: 'venta', label: 'Ventas' },
  { value: 'cancelado', label: 'Cancelado' },
  { value: 'caja', label: 'Caja' },
  { value: 'equipo', label: 'Equipo' },
]
const DE_UNA = 60
type Dia = Suceso['dia']

function bajar(tabla: string, fecha: string) {
  const url = URL.createObjectURL(new Blob([tabla], { type: 'text/csv;charset=utf-8' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `registros-${fecha}.csv` })
  a.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export default function Registros() {
  const { sucesos: todos, llego, porque } = useRegistros()
  const telefono = useMedia('(max-width: 899.98px)')
  const [dia, setDia] = useState<Dia>('hoy')
  const [filtro, setFiltro] = useState<Filtro>('todo')
  const [busca, setBusca] = useState('')
  const [caben, setCaben] = useState(DE_UNA)
  const [elegido, setElegido] = useState<Suceso | null>(null)
  const [mirando, setMirando] = useState(false)
  const [bajando, setBajando] = useState(false)
  const texto = useDeferredValue(busca.trim())
  const delDia = useMemo(() => todos.filter((x) => x.dia === dia), [todos, dia])
  const elige = (xs: readonly Suceso[]) => buscarSucesos(filtro === 'todo' ? xs : xs.filter((x) => x.clase === filtro), texto)
  const vistos = useMemo(() => elige(delDia), [delDia, filtro, texto])
  const suyos = useMemo(() => (elegido ? delDia.filter((x) => esDeLoMismo(x, elegido)).reverse() : []), [delDia, elegido])
  const ojos = useMemo(() => delDia.filter((x) => x.ojo), [delDia])
  useEffect(() => setCaben(DE_UNA), [filtro, texto, dia])

  const elegir = (x: Suceso | null) => {
    momento(x ? 'opcion' : 'cerrar')
    setElegido(x && x.hilo === elegido?.hilo && x.id === elegido.id ? null : x)
    setMirando(false)
  }
  const irA = (minuto: number) => {
    const i = vistos.findIndex((x) => x.minuto < minuto + 60)
    if (i < 0) return
    momento('paso')
    setCaben((n) => Math.max(n, i + DE_UNA))
    requestAnimationFrame(() => requestAnimationFrame(() => document.querySelector(`[data-hora="${Math.floor(vistos[i]!.minuto / 60)}"]`)?.scrollIntoView({ block: 'start', behavior: document.documentElement.dataset.movimiento === 'calma' ? 'auto' : 'smooth' })))
  }
  const cambiarDia = (d: Dia) => {
    momento('opcion')
    setDia(d)
    setElegido(null)
  }

  const bajarla = async () => {
    setBajando(true)
    const hoja = await hojaDe(dia, todos, elige).finally(() => setBajando(false))
    if (hoja.ok) bajar(hoja.tabla, hoja.fecha)
    else avisar({ titulo: 'No se bajó', detalle: hoja.porque, tono: 'alerta' })
  }

  return (
    <div className="ac re" data-elegido={elegido ? '' : undefined}>
      <Suelta className="re-cabeza">
        <div className="re-titulo">
          <h1>Registros</h1>
          <Segmentado etiqueta="Qué día" talla="md" opciones={DIAS} valor={dia} alCambiar={cambiarDia} />
        </div>
        <DibujoDelDia sucesos={vistos} suyos={suyos} alTocar={irA} />
        <div className="re-filtros">
          <Segmentado etiqueta="De qué" talla="md" opciones={FILTROS} valor={filtro} alCambiar={setFiltro} />
          <label className="ve-busca re-busca a-hundido">
            <Ico icon={Search01Icon} size={20} />
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Mesa, persona, platillo…" aria-label="Buscar en el día por mesa, persona, platillo, folio o monto" autoComplete="off" enterKeyHint="search" />
            {busca && (
              <button type="button" aria-label="Borrar lo escrito" onClick={() => setBusca('')}>
                <Ico icon={Cancel01Icon} size={18} />
              </button>
            )}
          </label>
          <Boton tono="secundario" antes={Download04Icon} disabled={!vistos.length || bajando} onClick={() => void bajarla()}>
            Bajar en Excel
          </Boton>
          {telefono && ojos.length > 0 && (
            <Boton tono="secundario" className="re-ojos" onClick={() => setMirando(true)}>
              {ojos.length === 1 ? '1 cosa para mirar' : `${ojos.length} cosas para mirar`}
            </Boton>
          )}
        </div>
      </Suelta>
      <ListaDelDia key={`${dia}-${llego[dia]}`} sucesos={vistos} caben={caben} alPedirMas={() => setCaben((n) => n + DE_UNA)} elegido={elegido} alElegir={elegir}>
        {texto ? (
          <>
            <strong>Nada con «{texto}»</strong>
            <Boton tono="secundario" talla="chico" onClick={() => setBusca('')}>
              Borrar lo escrito
            </Boton>
          </>
        ) : (
          <strong role="status">{llego[dia] ? (dia === 'ayer' ? 'Ayer no pasó nada' : 'Todavía no pasa nada') : (porque ?? 'Trayendo lo del día…')}</strong>
        )}
      </ListaDelDia>
      {telefono ? (
        <Hoja abierta={Boolean(elegido) || mirando} alCerrar={() => (setElegido(null), setMirando(false))} titulo={elegido?.de ?? 'Para mirar'}>
          {elegido ? <SuHilo suyos={suyos} elegido={elegido} sinTitulo /> : <ParaMirar ojos={ojos} alElegir={elegir} sinTitulo />}
        </Hoja>
      ) : (
        // Sin saber qué pasó no se dice que no hay nada raro.
        (elegido || llego[dia]) && (
          <Tarjeta i={1} hueco="re-lado a-desliza" className="p-6">
            {elegido ? <SuHilo suyos={suyos} elegido={elegido} alCerrar={() => elegir(null)} /> : <ParaMirar ojos={ojos} alElegir={elegir} />}
          </Tarjeta>
        )
      )}
    </div>
  )
}
