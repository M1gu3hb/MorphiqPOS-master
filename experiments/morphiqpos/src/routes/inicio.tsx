import { ArrowUpRight01Icon } from '@hugeicons/core-free-icons'
import { Fragment, type PointerEvent, type ReactNode } from 'react'

import { CIFRAS_EJEMPLO } from '~/data/caja'
import { otroDia } from '~/data/cajas'
import { enCocina } from '~/data/cocina'
import { piezasDe } from '~/data/menu'
import { REPORTES } from '~/data/reportes'
import { COCINA, DIAS, enServicio, esperaCobro, fechaLarga, mxn, mxn0, NEGOCIO } from '~/data/restaurante'
import { estadoVisual } from '~/data/salon'
import { abrirPanel } from '~/site/panel/estado'
import { asomar, BASE, Enlace } from '~/site/router'
import { esRuta, RUTAS, type RutaId } from '~/site/routes'
import { cajaDe, cajaQueCobra, cobradoCon, consumoDe, cuentaDe, lineasDe, nombreDeMesa, useSesion } from '~/site/sesion'
import { cx, Ico } from '~/ui/base'
import { Cifra, Matriz } from '~/ui/cifra'
import { Boton } from '~/ui/controles'
import { Comparacion, Estado } from '~/ui/estado'
import { AnilloMesas, Barras } from '~/ui/graficas'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

// El inicio de la dueña: cómo va el turno, dicho en una frase, y la puerta a cada pantalla con lo que hay en ella
// ahora mismo. El tamaño dice qué urge: primero el salón y lo que falta por cobrar; después lo demás del turno; al
// final lo que se revisa con calma.

type Talla = 'grande' | 'media' | 'chica'
const TITULO: Record<Talla, string> = {
  grande: 'text-[2rem] tracking-[-0.035em]',
  media: 'text-[1.5rem] tracking-[-0.03em]',
  chica: 'text-[1.375rem] tracking-[-0.025em]',
}

/**
 * La puerta a una pantalla: su nombre (que es el enlace de toda la tarjeta), para qué sirve y, abajo, lo que hay en
 * ella ahora. Al tocarla no se va con las demás: se abre hacia la pantalla (`data-abre`, site/router.tsx).
 */
function Pantalla({ i, hueco, a, talla = 'chica', children }: { i: number; hueco: string; a: RutaId; talla?: Talla; children: ReactNode }) {
  return (
    <Tarjeta i={i} hueco={hueco} className={cx('flex flex-col', talla === 'grande' ? 'p-6 sm:p-8 lg:min-h-[19rem]' : 'p-6 sm:p-7')}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className={cx('leading-tight font-light', TITULO[talla])}>
            <Enlace a={a} data-abre="" className="rounded-control outline-offset-4 after:absolute after:inset-0 after:rounded-[inherit]">
              {RUTAS[a].titulo}
            </Enlace>
          </h2>
          <p className="a-etiqueta mt-1.5 max-w-[40ch] text-pretty">{RUTAS[a].resumen}</p>
        </div>
        {talla === 'grande' ? (
          <span aria-hidden className="a-redondo" data-tono="tinta">
            <Ico icon={ArrowUpRight01Icon} size={18} />
          </span>
        ) : (
          <Ico icon={ArrowUpRight01Icon} size={18} className="mt-1.5 shrink-0 text-suave" />
        )}
      </div>
      {children}
    </Tarjeta>
  )
}

/** «3 mesas», «1 mesa». */
const cuantos = (n: number, uno: string, varios: string) => `${n}\u00a0${n === 1 ? uno : varios}`

export default function Inicio() {
  const s = useSesion()
  const hoy = DIAS.hoy
  const semana = REPORTES.semana

  const cuenta = (e: string) => s.mesas.filter((m) => m.estado === e).length
  const ocupadas = s.mesas.filter((m) => enServicio(m.estado)).length
  const libres = cuenta('libre')
  const reservadas = cuenta('reservada')
  const porLimpiar = cuenta('limpiar')
  const llaman = cuenta('llamando')
  // Las que ya pidieron la cuenta, con lo que deben: las mismas que enlista Cobrar.
  const cuentas = s.mesas.filter((m) => esperaCobro(estadoVisual(m))).map((m) => ({ n: m.n, debe: consumoDe(s, m.n) }))
  const faltaCobrar = cuentas.reduce((t, c) => t + c.debe, 0)
  const enCurso = s.cocina.filter(enCocina).length

  const lineas = lineasDe(s, s.mesa)
  const consumo = cuentaDe(s, s.mesa)
  const porEnviar = piezasDe(lineas.filter((l) => !l.enviada))
  // Lo que debe haber en el cajón, como lo calcula el Corte: el fondo, lo que entró y salió, y el efectivo cobrado.
  // Con varias, la que cobra en este aparato, aunque la última que se vio en Corte sea otra.
  const cobra = cajaQueCobra(s)
  const caja = cobra === null ? s : { ...s, ...cajaDe(s, cobra) }
  const turno = caja.turno
  const enCajon = turno ? turno.fondo + caja.movimientos.reduce((t, m) => t + m.monto, 0) + (turno.ejemplo ? CIFRAS_EJEMPLO[turno.ejemplo].venta.efectivo : 0) + Math.round(cobradoCon(caja, 'efectivo') * 2) / 2 : 0

  // La frase del turno: sólo lo que hay. Las cifras pesan un poco más que las palabras.
  const frase: [number, string][] = [
    [ocupadas, ocupadas === 1 ? 'mesa ocupada' : 'mesas ocupadas'],
    [cuentas.length, 'por cobrar'],
    [enCurso, enCurso === 1 ? 'comanda en cocina' : 'comandas en cocina'],
  ]
  const hay = frase.filter(([n]) => n > 0)

  // Con el cursor sobre una pantalla, el fondo adelanta su gradiente.
  const asoma = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return
    const href = (e.target as Element).closest('.a-hueco')?.querySelector('h2 a')?.getAttribute('href')
    const id = href?.slice(BASE.length + 1)
    asomar(id && esRuta(id) ? RUTAS[id].paleta : null)
  }

  return (
    <>
      <Suelta i={0} className="pt-4 pb-6 sm:pt-8 sm:pb-8">
        <p className="a-etiqueta first-letter:uppercase">
          {fechaLarga()} · <span translate="no">{NEGOCIO.sucursal}</span>
        </p>
        <h1 className="mt-1.5 max-w-[22ch] text-[clamp(2rem,4.6vw,3.25rem)] leading-[1.04] font-light tracking-[-0.035em] text-balance">
          {hay.length === 0
            ? 'El salón está libre y la cocina, al día'
            : hay.map(([n, que], k) => (
                <Fragment key={que}>
                  {k > 0 && (k === hay.length - 1 ? ' y ' : ', ')}
                  <span className="font-normal tabular-nums">{n}</span> {que}
                </Fragment>
              ))}
        </h1>
      </Suelta>

      <div className="grid gap-4 lg:grid-cols-12" onPointerOver={asoma} onPointerLeave={() => asomar(null)}>
        {/* Lo que urge en el servicio: el salón y lo que falta por cobrar. */}
        <Pantalla i={1} hueco="lg:col-span-7" a="mesas" talla="grande">
          <div className="mt-auto flex flex-wrap items-center gap-x-8 gap-y-5 pt-8">
            <AnilloMesas mesas={s.mesas} etiqueta={`${ocupadas} de ${s.mesas.length} mesas ocupadas`} className="size-[8.5rem]">
              <span className="block text-[2.25rem] leading-none font-light tracking-[-0.035em] tabular-nums">{ocupadas}</span>
              <span className="mt-1 block text-[0.75rem] text-suave">de {s.mesas.length}</span>
            </AnilloMesas>
            <ul className="grid gap-1.5 text-[0.9375rem]">
              {cuentas.length > 0 && (
                <li>
                  <Estado tono="alerta" talla="grande">
                    {cuentas.length} por cobrar
                  </Estado>
                </li>
              )}
              {llaman > 0 && (
                <li>
                  <Estado tono="alerta" talla="grande" vivo>
                    {llaman === 1 ? '1 llama al mesero' : `${llaman} llaman al mesero`}
                  </Estado>
                </li>
              )}
              <li className="text-suave tabular-nums">
                {[cuantos(libres, 'libre', 'libres'), cuantos(reservadas, 'reservada', 'reservadas'), porLimpiar > 0 && `${porLimpiar}\u00a0por limpiar`].filter(Boolean).join(' · ')}
              </li>
            </ul>
          </div>
        </Pantalla>

        <Pantalla i={2} hueco="lg:col-span-5" a="cobrar" talla="grande">
          <div className="mt-auto pt-8">
            <p className="a-etiqueta">{cuentas.length ? 'Por cobrar ahora' : 'Nadie ha pedido la cuenta'}</p>
            <Cifra valor={faltaCobrar} decimales={2} prefijo="$" lectura={mxn(faltaCobrar)} className="mt-1 text-[clamp(2.5rem,5.4vw,3.75rem)]" />
            {cuentas.length > 0 && (
              <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[0.875rem] text-suave tabular-nums">
                {cuentas.slice(0, 3).map((c) => (
                  <span key={c.n} className="whitespace-nowrap">
                    {nombreDeMesa(c.n)} · <span className="text-tinta">{mxn0(c.debe)}</span>
                  </span>
                ))}
                {cuentas.length > 3 && <span className="whitespace-nowrap">y {cuentas.length - 3} más</span>}
              </p>
            )}
          </div>
        </Pantalla>

        {/* Lo demás del turno. */}
        <Pantalla i={3} hueco="lg:col-span-4" a="orden">
          <div className="mt-auto pt-8">
            <p className="a-etiqueta tabular-nums">
              {nombreDeMesa(s.mesa)}
              {lineas.length > 0 && ` · ${cuantos(piezasDe(lineas), 'pieza', 'piezas')}`}
            </p>
            <Cifra valor={consumo} decimales={2} prefijo="$" lectura={mxn(consumo)} className="mt-1 text-[2.5rem]" />
            <p className="mt-3 text-[0.8125rem] text-suave tabular-nums">{lineas.length === 0 ? 'Sin comanda todavía' : porEnviar > 0 ? `${cuantos(porEnviar, 'pieza', 'piezas')} por enviar a cocina` : 'Todo está en cocina'}</p>
          </div>
        </Pantalla>

        <Pantalla i={4} hueco="lg:col-span-4" a="cocina">
          <div className="mt-auto pt-8">
            <p className="a-etiqueta">{enCurso === 1 ? 'Comanda en curso' : 'Comandas en curso'}</p>
            <Matriz texto={String(enCurso)} alto={44} lectura={String(enCurso)} className="mt-2.5" />
            <p className="mt-3 text-[0.8125rem] text-pretty text-suave tabular-nums">
              {COCINA.minutos}&nbsp;min {COCINA.segundos}&nbsp;s de la comanda a la mesa · meta {COCINA.meta}&nbsp;min
            </p>
          </div>
        </Pantalla>

        <Pantalla i={5} hueco="lg:col-span-4" a="corte">
          <div className="mt-auto pt-8">
            {turno ? (
              <>
                <p className="a-etiqueta">Debe haber en el cajón</p>
                <Cifra valor={enCajon} decimales={2} prefijo="$" lectura={mxn(enCajon)} className="mt-1 text-[2.5rem]" />
                <p className="mt-3 text-[0.8125rem] text-suave tabular-nums">
                  {turno.dia ? 'Sigue abierta: la abrió' : 'Abrió'} <span translate="no">{turno.quien}</span> {turno.dia ? otroDia(turno.dia, new Date()).corto : `a las ${turno.abrio}`}
                </p>
              </>
            ) : (
              <>
                <p className="text-[1.5rem] leading-tight font-light tracking-[-0.03em]">La caja está cerrada</p>
                <p className="mt-2 text-[0.8125rem] text-suave">Ábrela para empezar a cobrar.</p>
              </>
            )}
          </div>
        </Pantalla>

        {/* Lo que se revisa con calma. */}
        <Pantalla i={6} hueco="lg:col-span-7" a="dashboard" talla="media">
          <div className="mt-auto flex flex-wrap items-end justify-between gap-x-8 gap-y-5 pt-8">
            <div>
              <p className="a-etiqueta">Venta de hoy</p>
              <Cifra valor={hoy.venta} decimales={2} prefijo="$" lectura={mxn(hoy.venta)} className="mt-1 text-[clamp(2.25rem,5vw,3.25rem)]" />
              <div className="mt-2.5">
                <Comparacion cambio={hoy.venta / hoy.referencia.venta - 1} contra="ayer a esta hora" />
              </div>
            </div>
            <Barras className="w-full max-w-[17rem] gap-1" alto={76} datos={hoy.horas.filter((h) => !h.pronostico).map((h) => h.venta)} etiqueta="Venta por hora de hoy, en miniatura" />
          </div>
        </Pantalla>

        <Pantalla i={7} hueco="lg:col-span-5" a="negocio" talla="media">
          <div className="mt-auto pt-8">
            <p className="a-etiqueta">Venta de esta semana</p>
            <Cifra valor={semana.venta} decimales={2} prefijo="$" lectura={mxn(semana.venta)} className="mt-1 text-[clamp(2.25rem,5vw,3.25rem)]" />
            <div className="mt-2.5">
              <Comparacion cambio={semana.venta / semana.antes - 1} contra={semana.contra} />
            </div>
          </div>
        </Pantalla>

        {/* Lo que no es del turno: una línea cada uno. */}
        <Tarjeta i={8} hueco="lg:col-span-6" className="flex items-center justify-between gap-4 px-6 py-5 sm:px-7">
          <div>
            <h2 className="text-[1.0625rem] font-medium">
              <Enlace a="componentes" data-abre="" className="rounded-control outline-offset-4 after:absolute after:inset-0 after:rounded-[inherit]">
                {RUTAS.componentes.titulo}
              </Enlace>
            </h2>
            <p className="a-etiqueta mt-0.5 text-pretty">{RUTAS.componentes.resumen}</p>
          </div>
          <Ico icon={ArrowUpRight01Icon} size={18} className="shrink-0 text-suave" />
        </Tarjeta>

        <Tarjeta i={8} hueco="lg:col-span-6" className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 px-6 py-5 sm:px-7">
          <div>
            <h2 className="text-[1.0625rem] font-medium">Personalización</h2>
            <p className="a-etiqueta mt-0.5 text-pretty">Tema, colores, movimiento y sonido. También está en el engrane.</p>
          </div>
          <Boton tono="secundario" talla="chico" onClick={() => abrirPanel()}>
            Abrir
          </Boton>
        </Tarjeta>
      </div>
    </>
  )
}
