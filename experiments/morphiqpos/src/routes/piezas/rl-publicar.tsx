import { Copy01Icon, QrCodeIcon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useEffect, useMemo, useState } from 'react'

import { encode } from 'uqr'

import { momento } from '~/momentos'
import type { Publicacion } from '~/reservar/datos/tipos'
import { direccionDe, ponPublicacion, useCarga } from '~/site/reservas-en-linea'
import { esDeGesto } from '~/site/datos/gesto'
import { Ico } from '~/ui/base'
import { Boton } from '~/ui/controles'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo } from '~/ui/menus'

// ABRIR Y CERRAR LA PÁGINA. Publicar está apagado de fábrica. Ya publicada, el botón se vuelve su enlace.

export function Publicar({ p, puede }: { p: Publicacion; /** Sin mesas, sin horario o sin lugares no hay qué reservar: por qué. */ puede: string | null }) {
  const [copiado, ponCopiado] = useState<'si' | 'no' | null>(null)
  const [falla, ponFalla] = useState<string | null>(null)
  const [va, ponVa] = useState<Publicacion['estado'] | null>(null)
  const { sinPagina } = useCarga()
  useEffect(() => {
    if (!copiado) return
    const t = setTimeout(() => ponCopiado(null), 2200)
    return () => clearTimeout(t)
  }, [copiado])
  const url = direccionDe(p)
  const pon = (estado: Publicacion['estado']) => {
    const queda = (porque: string | null) => {
      ponFalla(porque)
      momento(porque === null ? (estado === 'publicada' ? 'encender' : 'apagar') : 'error')
    }
    const bien = ponPublicacion(estado)
    if (typeof bien === 'boolean') return queda(bien ? null : 'Este aparato no lo dejó guardar.')
    ponFalla(null)
    ponVa(estado)
    bien.then(() => queda(null), (e: unknown) => queda(esDeGesto(e) ? `${e.titulo}. ${e.detalle}` : 'No se pudo. Inténtalo otra vez.')).finally(() => ponVa(null))
  }
  const copia = () =>
    navigator.clipboard.writeText(url).then(
      () => (momento('opcion'), ponCopiado('si')),
      () => (momento('error'), ponCopiado('no')),
    )
  const abierta = p.estado === 'publicada'
  return (
    <div className="rl-publicar" data-estado={p.estado}>
      {abierta ? (
        <div className="rl-enlace" data-cabe={typeof __MOTOR__ !== 'undefined' && __MOTOR__ ? '' : undefined}>
          <button type="button" onClick={() => void copia()} aria-label="Copiar el enlace">
            <span>
              {copiado === 'no' ? 'No se pudo copiar' : copiado ? 'Enlace copiado' : `reservar / ${p.enlace}`}
            </span>
            <Ico icon={copiado === 'si' ? Tick02Icon : Copy01Icon} size={18} />
          </button>
          <Desplegable>
            <DesplegableBoton redondo icono={QrCodeIcon} aria-label="Código QR" title="Código QR" />
            <DesplegableCaja className="rl-caja rl-caja-qr" align="start">
              <DesplegableTitulo>Para tu puerta o tus redes</DesplegableTitulo>
              <Codigo de={url} nombre={p.enlace} />
            </DesplegableCaja>
          </Desplegable>
        </div>
      ) : (
        <Boton disabled={!!puede || !!va} onClick={() => pon('publicada')}>
          {p.estado === 'pausada' ? 'Volver a abrir' : 'Publicar'}
        </Boton>
      )}
      <p role="status" data-importa={!va && (falla || sinPagina || puede) ? '' : undefined}>
        {va ? (va === 'publicada' ? 'Abriendo tu página…' : 'Pausando…') : (falla ?? sinPagina ?? puede ?? (abierta ? 'Abierta: ya pueden reservar.' : p.estado === 'pausada' ? 'En pausa: ven tu teléfono para llamarte.' : 'Apagada: nadie la ve.'))}
        {abierta && !va && (
          <button type="button" onClick={() => pon('pausada')}>
            Pausar
          </button>
        )}
      </p>
    </div>
  )
}

function Codigo({ de, nombre }: { de: string; nombre: string }) {
  const { size, d } = useMemo(() => {
    const { data, size } = encode(de, { ecc: 'M', border: 2 })
    return { size, d: data.flatMap((f, y) => f.map((si, x) => (si ? `M${x} ${y}h1v1h-1z` : ''))).join('') }
  }, [de])
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="1200" height="1200" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${d}"/></svg>`
  return (
    <>
      <svg className="rl-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Código QR de tu enlace" shapeRendering="crispEdges">
        <path d={d} />
      </svg>
      <a className="rl-baja" download={`reservar-${nombre}.svg`} href={`data:image/svg+xml,${encodeURIComponent(svg)}`} onClick={() => momento('opcion')}>
        Descargarlo
      </a>
    </>
  )
}
