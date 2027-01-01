import { Add01Icon, Alert02Icon, ArrowRight01Icon, ChartHistogramIcon, ChefHatIcon, CreditCardIcon, Delete02Icon, Dish01Icon, Edit02Icon, Invoice01Icon, MoreHorizontalIcon, NoteEditIcon, RefreshIcon, Share08Icon, Table01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useState, type CSSProperties, type ReactNode } from 'react'

import { ACUM_AYER, ACUM_HOY, HORAS_SALON, META_DIA, OCUPACION, SEMANA_CORTA, SEMANA_LARGA } from '~/data/metas'
import { AHORA, DIAS, enServicio, hora, MESAS, mxn, mxn0, PAGOS, PLATILLOS, SEMANA } from '~/data/restaurante'
import { useFondoMedida } from '~/fondo/fondo'
import { mallaCss } from '~/fondo/malla'
import { Capsula } from '~/site/barra'
import { setFondo, setPaleta, useAnimacion, useEfectivo, usePrefs, type ModoFondo } from '~/site/prefs'
import { PALETA_IDS, PALETAS } from '~/tokens'
import { avisar } from '~/ui/aviso'
import { BarraAccion } from '~/ui/barra-accion'
import { cx, Ico } from '~/ui/base'
import { Cifra, Matriz, MatrizCuenta } from '~/ui/cifra'
import { Boton, Segmentado } from '~/ui/controles'
import { Comparacion } from '~/ui/estado'
import { Contador } from '~/ui/entradas'
import { AnilloMesas, Barras, GraficaHoras, Linea, Reparto } from '~/ui/graficas'
import { Anillos, Area, BarrasH, LineaAyer, MapaCalor, Medidor } from '~/ui/graficas2'
import { Hoja } from '~/ui/hoja'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { PiezasControles } from './piezas/controles'
import { FondoQueResponde } from './piezas/fondo'
import { PiezasGerencia } from './piezas/gerencia'
import { PiezasIdaVuelta } from './piezas/idavuelta'
import { Estado, Seccion } from './piezas/marco'
import { PiezasMesas } from './piezas/mesas'
import { PiezasSenal } from './piezas/senales'
import { PiezasSuperficies } from './piezas/superficies'

// La librería: cada pieza aislada, con sus estados. Lo que es vidrio del kit se muestra directo
// sobre el gradiente (sin tarjeta detrás) para que se vea qué refracta.

// ─── Tarjeta de métrica ─────────────────────────────────────────────────────

function Metricas({ i }: { i: number }) {
  const hoy = DIAS.hoy
  const ticket = hoy.venta / hoy.tickets
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Tarjeta i={i} talla="ficha" className="flex min-h-[13.5rem] flex-col p-5">
        <p className="a-etiqueta">Ticket promedio</p>
        <Cifra valor={ticket} decimales={2} prefijo="$" lectura={mxn(ticket)} className="mt-1.5 text-[2.75rem]" />
        <div className="mt-2.5">
          <Comparacion cambio={0.048} />
        </div>
        <Barras className="mt-auto pt-4" alto={52} datos={[301, 312, 296, 322, 318, 318.4, ticket]} etiqueta="Ticket promedio de siete días" />
      </Tarjeta>
      <Tarjeta i={i + 1} talla="ficha" material="solido" className="flex min-h-[13.5rem] flex-col p-5">
        <p className="a-etiqueta">Merma del día</p>
        <Cifra valor={3.8} decimales={2} sufijo="%" lectura="3.8 por ciento" className="mt-1.5 text-[2.75rem]" />
        <div className="mt-2.5">
          <Comparacion cambio={-0.012} mejorBaja />
        </div>
        <p className="a-etiqueta mt-auto pt-4">Material sólido, cambio a la baja</p>
      </Tarjeta>
      <Tarjeta i={i + 2} talla="ficha" className="flex min-h-[13.5rem] flex-col p-5" silueta={false}>
        <span className="a-hueso h-3.5 w-24" />
        <span className="a-hueso mt-3 h-11 w-36" />
        <span className="a-hueso mt-3 h-6 w-20 rounded-full" />
        <div className="mt-auto flex h-[52px] items-end justify-between pt-4" aria-hidden>
          {[40, 62, 35, 78, 55, 70, 90].map((h, j) => (
            <span key={j} className="a-hueso w-1.5 rounded-full" style={{ height: `${h}%` }} />
          ))}
        </div>
        <p className="sr-only" role="status">
          Cargando la métrica…
        </p>
      </Tarjeta>
      <Tarjeta i={i + 3} talla="ficha" className="flex min-h-[13.5rem] flex-col p-5">
        <p className="a-etiqueta">Cortesías</p>
        <p className="a-cifra mt-1.5 text-[2.75rem] text-tenue">$0</p>
        <p className="mt-auto text-[0.875rem] text-pretty text-suave">Aún no hay cortesías hoy. Aparecen aquí en cuanto se registre la primera.</p>
      </Tarjeta>
    </div>
  )
}

// ─── Cifra animada ──────────────────────────────────────────────────────────

const VENTAS = [186.5, 412, 95, 1248.75, 333.71, 720.25]

function CifraViva({ i }: { i: number }) {
  const [venta, setVenta] = useState(DIAS.hoy.venta)
  const [tickets, setTickets] = useState(DIAS.hoy.tickets)
  const [n, setN] = useState(0)
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <p className="a-etiqueta">Venta de hoy</p>
          <Cifra valor={venta} decimales={2} prefijo="$" lectura={mxn(venta)} className="mt-1 text-[clamp(3rem,7.5vw,5.5rem)]" />
        </div>
        <div>
          <p className="a-etiqueta">Tickets, en matriz de puntos</p>
          <MatrizCuenta valor={tickets} digitos={3} alto={52} lectura={`${tickets} tickets`} className="mt-3" />
        </div>
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Boton
          tono="acento"
          antes={Add01Icon}
          onClick={() => {
            setVenta((v) => Math.round((v + VENTAS[n % VENTAS.length]) * 100) / 100)
            setTickets((t) => t + 1)
            setN((x) => x + 1)
          }}
        >
          Sumar una venta
        </Boton>
        <Boton
          tono="secundario"
          antes={RefreshIcon}
          onClick={() => {
            setVenta(DIAS.hoy.venta)
            setTickets(DIAS.hoy.tickets)
          }}
        >
          Regresar al corte
        </Boton>
      </div>
      <p className="a-etiqueta mt-5 max-w-[62ch] text-pretty">La cifra rueda dígito por dígito hasta su valor. Al armarse la pantalla cuenta desde cero cuando su tarjeta aterriza. En calma cambia sin rodar.</p>
    </Tarjeta>
  )
}

// ─── Mini gráficas ──────────────────────────────────────────────────────────

function Graficas({ i }: { i: number }) {
  const ocupadas = MESAS.filter((m) => enServicio(m.estado)).length
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <Tarjeta i={i} talla="ficha" className="flex min-h-[12.5rem] flex-col p-5">
        <p className="a-etiqueta">Barras delgadas</p>
        <Barras className="mt-auto" alto={96} grosor={7} datos={DIAS.hoy.horas.filter((h) => !h.pronostico).map((h) => h.venta)} resalta={5} etiqueta="Venta por hora; la más alta, las 14 horas" />
      </Tarjeta>
      <Tarjeta i={i + 1} talla="ficha" className="flex min-h-[12.5rem] flex-col p-5">
        <p className="a-etiqueta">Línea con puntos</p>
        <Linea className="mt-auto" datos={SEMANA.map((d) => d.venta)} marcas={SEMANA.map((d) => d.dia)} alto={104} etiqueta="Venta de los últimos siete días" />
      </Tarjeta>
      <Tarjeta i={i + 2} talla="ficha" className="flex min-h-[12.5rem] flex-col p-5">
        <p className="a-etiqueta">Anillo de marcas</p>
        <AnilloMesas mesas={MESAS} className="mx-auto mt-3 w-32" etiqueta={`${ocupadas} de ${MESAS.length} mesas ocupadas`}>
          <Cifra valor={ocupadas} className="text-[2.25rem]" />
          <p className="a-etiqueta -mt-0.5">de {MESAS.length}</p>
        </AnilloMesas>
      </Tarjeta>
      <Tarjeta i={i + 3} talla="ficha" className="flex min-h-[12.5rem] flex-col p-5">
        <p className="a-etiqueta">Reparto</p>
        <Reparto className="mt-auto" partes={PAGOS.map((p) => ({ nombre: p.metodo, parte: p.parte }))} etiqueta="Formas de pago: tarjeta 62 por ciento, efectivo 27, transferencia 11" />
      </Tarjeta>
    </div>
  )
}

// ─── Gráficas ───────────────────────────────────────────────────────────────

const ETIQUETAS_CARGANDO = 'Cargando…'

/** Una tarjeta de muestra: nombre arriba y la gráfica abajo. */
function MuestraGrafica({ i, nombre, nota, hueco, centro, children }: { i: number; nombre: string; nota?: string; hueco?: string; centro?: boolean; children: ReactNode }) {
  return (
    <Tarjeta i={i} talla="ficha" hueco={hueco} className="flex flex-col p-5">
      <p className="a-etiqueta">{nombre}</p>
      {nota && <p className="mt-0.5 text-[0.75rem] text-tenue">{nota}</p>}
      <div className={centro ? 'my-auto py-5' : 'mt-auto pt-5'}>{children}</div>
    </Tarjeta>
  )
}

function GraficasNuevas({ i }: { i: number }) {
  // «Repetir la entrada» vuelve a montar las gráficas: así se ve cómo entran sin recargar la página.
  const [vez, setVez] = useState(0)
  const [dia, setDia] = useState<'hoy' | 'ayer'>('hoy')
  const d = DIAS[dia]
  const ticket = d.venta / d.tickets
  const barras = d.horas.map((h, j) => ({
    clave: String(h.hora),
    valor: h.venta,
    antes: d.id === 'hoy' && !h.pronostico ? DIAS.ayer.horas[j].venta : undefined,
    pronostico: h.pronostico,
    ahora: h.parcial,
    texto: `${hora(h.hora)} · ${mxn0(h.venta)}${h.pronostico ? ' estimado' : h.parcial ? ' hasta ahora' : ''}`,
  }))
  const factor = d.tickets / DIAS.hoy.tickets
  const ahora = { fila: (new Date().getDay() + 6) % 7, col: HORAS_SALON.indexOf(AHORA.hora) }
  const hoy = DIAS.hoy
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <Segmentado
          etiqueta="Día de las gráficas"
          opciones={[
            { value: 'hoy', label: 'Hoy' },
            { value: 'ayer', label: 'Ayer' },
          ]}
          valor={dia}
          alCambiar={setDia}
          talla="sm"
        />
        <Boton tono="secundario" talla="chico" onClick={() => setVez((v) => v + 1)}>
          Repetir la entrada
        </Boton>
        <p className="a-etiqueta">Hoy / Ayer cambia los datos: las gráficas pasan de uno al otro sin volver a entrar.</p>
      </div>

      <div key={vez} className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <MuestraGrafica i={i} nombre="Barras por hora" nota="La hora en curso lleva tinta y su nombre; lo que viene, rayas." hueco="md:col-span-2 xl:col-span-2">
          <GraficaHoras barras={barras} etiqueta={`Venta por hora de ${d.nombre.toLowerCase()}, de las 9 a las 22 horas`} />
        </MuestraGrafica>
        <MuestraGrafica i={i + 1} nombre="Medidor de media luna" nota="Venta contra la meta del día.">
          <Medidor valor={d.venta / META_DIA} inicio="$0" fin={mxn0(META_DIA)} etiqueta={`${mxn0(d.venta)} de la meta de ${mxn0(META_DIA)}, ${Math.round((d.venta / META_DIA) * 100)} por ciento`}>
            <Cifra valor={Math.round((d.venta / META_DIA) * 100)} sufijo="%" className="text-[2.5rem]" />
          </Medidor>
        </MuestraGrafica>

        <MuestraGrafica i={i + 2} nombre="Área con gradiente" nota="Pasa el cursor o usa las flechas para leer cada día.">
          <Area
            datos={SEMANA.map((x) => x.venta)}
            textos={SEMANA.map((x) => `${x.nombre} · ${mxn0(x.venta)}`)}
            marcas={SEMANA.map((x) => x.dia)}
            ancho={280}
            alto={110}
            etiqueta={`Venta de los últimos siete días; hoy va en ${mxn0(DIAS.hoy.venta)}`}
          />
        </MuestraGrafica>
        <MuestraGrafica i={i + 3} nombre="Hoy contra ayer" nota="Ayer se queda de fondo, como línea fantasma." hueco="md:col-span-2">
          <LineaAyer
            hoy={ACUM_HOY}
            ayer={ACUM_AYER}
            ayerAhora={hoy.referencia.venta}
            ticksX={[9, 12, 15, 18, 21]}
            ticksY={[0, 20000, 40000, 60000]}
            formato={mxn0}
            formatoEje={(v) => `$${v / 1000}k`}
            etiqueta={`Venta acumulada. Hoy lleva ${mxn0(hoy.venta)} a las ${AHORA.texto}; ayer a esta hora llevaba ${mxn0(hoy.referencia.venta)} y cerró con ${mxn0(DIAS.ayer.venta)}`}
          />
        </MuestraGrafica>

        <MuestraGrafica i={i + 4} nombre="Anillos de progreso" nota="Metas del turno; con la meta lograda, palomita y texto." hueco="md:col-span-2 xl:col-span-1" centro>
          <Anillos
            etiqueta="Metas del turno"
            metas={[
              { clave: 'a', nombre: 'Comensales', valor: d.comensales / 400, centro: <Cifra valor={d.comensales} className="text-[1.5rem]" />, pie: d.comensales >= 400 ? 'Meta lograda' : `Faltan ${400 - d.comensales}` },
              { clave: 'b', nombre: 'Ticket promedio', valor: ticket / 330, centro: <Cifra valor={Math.round(ticket)} prefijo="$" className="text-[1.5rem]" />, pie: ticket >= 330 ? 'Meta lograda' : `Meta ${mxn0(330)}` },
              { clave: 'c', nombre: 'Venta del día', valor: d.venta / META_DIA, centro: <Cifra valor={Math.round((d.venta / META_DIA) * 100)} sufijo="%" className="text-[1.5rem]" />, pie: `Meta ${mxn0(META_DIA)}` },
            ]}
          />
        </MuestraGrafica>
        <MuestraGrafica i={i + 5} nombre="Barras horizontales" nota="Lo más pedido: crecen desde la izquierda." hueco="md:col-span-2 xl:col-span-2">
          <BarrasH
            max={PLATILLOS[0].vendidos * 1.32}
            etiqueta="Lo más pedido"
            filas={PLATILLOS.slice(0, 4).map((p) => ({ clave: p.nombre, nombre: p.nombre, detalle: p.categoria, valor: p.vendidos * factor, texto: <Cifra valor={Math.round(p.vendidos * factor)} /> }))}
          />
        </MuestraGrafica>
        <MuestraGrafica i={i + 6} nombre="Mapa de calor" nota="Día por hora: las celdas aparecen en una ola diagonal." hueco="md:col-span-2 xl:col-span-3">
          <MapaCalor
            filas={SEMANA_LARGA.map((nombre, j) => ({ nombre, corto: SEMANA_CORTA[j] }))}
            columnas={HORAS_SALON}
            valores={OCUPACION}
            ahora={ahora}
            unidad="de las mesas ocupadas"
            etiqueta="Ocupación del salón por día y hora, promedio de ocho semanas"
          />
        </MuestraGrafica>
      </div>

      <div>
        <p className="a-etiqueta mb-3">Cargando: la silueta de cada gráfica, sin números inventados</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MuestraGrafica i={i + 7} nombre="Barras">
            <GraficaHoras barras={[]} cargando etiqueta={ETIQUETAS_CARGANDO} alto={100} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 7} nombre="Área y líneas">
            <Area datos={[]} textos={[]} cargando etiqueta={ETIQUETAS_CARGANDO} alto={100} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 8} nombre="Medidor">
            <Medidor valor={0} cargando etiqueta={ETIQUETAS_CARGANDO} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 8} nombre="Anillos">
            <Anillos metas={[]} cargando etiqueta={ETIQUETAS_CARGANDO} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 9} nombre="Mapa de calor" hueco="sm:col-span-2">
            <MapaCalor filas={[]} columnas={[]} valores={[]} unidad="" cargando etiqueta={ETIQUETAS_CARGANDO} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 9} nombre="Barras horizontales" hueco="sm:col-span-2">
            <BarrasH filas={[]} cargando etiqueta={ETIQUETAS_CARGANDO} />
          </MuestraGrafica>
        </div>
      </div>

      <div>
        <p className="a-etiqueta mb-3">Sin datos: dice por qué y qué pasa después, en el mismo espacio</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MuestraGrafica i={i + 10} nombre="Barras por hora">
            <GraficaHoras barras={[]} vacia="Aún no hay ventas hoy. Las horas aparecen con el primer cobro." etiqueta="Sin ventas" alto={110} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 10} nombre="Hoy contra ayer">
            <LineaAyer hoy={[]} ayer={[]} ticksX={[]} ticksY={[]} formato={mxn0} vacia="Ayer no hay con qué comparar: no abrió la caja." etiqueta="Sin datos" alto={110} />
          </MuestraGrafica>
          <MuestraGrafica i={i + 11} nombre="Anillos de progreso">
            <Anillos metas={[]} vacia="Define las metas del turno en Ajustes para verlas aquí." etiqueta="Sin metas" />
          </MuestraGrafica>
          <MuestraGrafica i={i + 11} nombre="Mapa de calor">
            <MapaCalor filas={[]} columnas={[]} valores={[]} unidad="" vacia="Se llena con ocho semanas de ventas; aún van dos." etiqueta="Sin datos" />
          </MuestraGrafica>
        </div>
      </div>
    </div>
  )
}

// ─── Barra flotante de muestra ──────────────────────────────────────────────

const PARADAS = [
  { id: 'dia', nombre: 'Día', icono: ChartHistogramIcon },
  { id: 'mesas', nombre: 'Mesas', icono: Table01Icon },
  { id: 'orden', nombre: 'Orden', icono: NoteEditIcon },
  { id: 'cobrar', nombre: 'Cobrar', icono: CreditCardIcon },
  { id: 'cocina', nombre: 'Cocina', icono: ChefHatIcon },
  { id: 'corte', nombre: 'Corte', icono: Invoice01Icon },
] as const

function BarraDeMuestra() {
  const [aqui, setAqui] = useState<(typeof PARADAS)[number]['id']>('mesas')
  // Igual que la barra real: la lente líquida con la animación `indicador`, salvo con la barra en cristal (ahorro).
  // Los dos hooks siempre, en el mismo orden: con `&&` el segundo dejaba de llamarse en calma y la pieza se caía.
  const efectivo = useEfectivo()
  const lente = useAnimacion('indicador') && efectivo.barra !== 'cristal'
  return (
    <div role="group" aria-label="Barra flotante de muestra" className="max-w-full py-2 pb-4">
      <Capsula
        paradas={PARADAS}
        actual={aqui}
        lente={lente}
        pinta={(p, clases, contenido, guarda) => (
          <button key={p.id} ref={guarda} type="button" aria-pressed={p.id === aqui} aria-label={p.nombre} className={clases} onClick={() => setAqui(p.id)}>
            {contenido}
          </button>
        )}
      />
    </div>
  )
}

// ─── Barra de acción ────────────────────────────────────────────────────────

function BarrasDeAccion({ i }: { i: number }) {
  const acciones = [
    { id: 'compartir', nombre: 'Compartir', icono: Share08Icon, onClick: () => avisar({ titulo: 'Cuenta compartida', detalle: 'Mesa 5 · enlace copiado', icono: Share08Icon }) },
    { id: 'editar', nombre: 'Editar', icono: Edit02Icon, onClick: () => avisar({ titulo: 'Editando la cuenta', detalle: 'Mesa 5', icono: Edit02Icon }) },
    {
      id: 'quitar',
      nombre: 'Quitar',
      icono: Delete02Icon,
      // Quitar no pregunta: deja deshacer en el aviso, que es más rápido que un «¿seguro?».
      onClick: () =>
        avisar({
          titulo: 'Cuenta quitada',
          detalle: 'Mesa 5',
          tono: 'alerta',
          icono: Delete02Icon,
          accion: { texto: 'Deshacer', alHacer: () => avisar({ titulo: 'Cuenta de vuelta', detalle: 'Mesa 5' }) },
        }),
    },
  ]
  return (
    <Tarjeta i={i} className="grid gap-x-8 gap-y-10 p-6 sm:grid-cols-2 sm:p-8">
      <Estado nombre="Normal: toca para abrir. Esc, Cancelar o tocar fuera la devuelven">
        <BarraAccion etiqueta="Acciones de la cuenta" icono={MoreHorizontalIcon} nombre="Acciones de la cuenta" acciones={acciones} />
      </Estado>
      <Estado nombre="Abierta (flechas mueven el foco; Inicio y Fin saltan a los extremos)">
        <BarraAccion inicialAbierta etiqueta="Acciones de la cuenta" icono={MoreHorizontalIcon} nombre="Acciones de la cuenta, abierta" acciones={acciones} />
      </Estado>
      <Estado nombre="Cargando">
        <BarraAccion cargando etiqueta="Guardando…" nombre="Acciones" acciones={acciones} />
      </Estado>
      <Estado nombre="Deshabilitada">
        <BarraAccion disabled etiqueta="Acciones de la cuenta" icono={MoreHorizontalIcon} nombre="Acciones" acciones={acciones} />
      </Estado>
      <Estado nombre="Con pregunta y resumen (como «Cerrar turno» en Corte): crece hacia arriba" className="pt-44 sm:col-span-2">
        <BarraAccion
          completo
          className="max-w-sm"
          etiqueta="Quitar la cuenta"
          icono={Delete02Icon}
          nombre="Confirmar quitar la cuenta"
          aviso="¿Quitar la cuenta de la mesa 5? Ya tiene dos platillos en cocina."
          detalle={
            <dl className="grid gap-1.5">
              <div className="flex justify-between gap-4">
                <dt className="opacity-75">Platillos</dt>
                <dd className="tabular-nums">4</dd>
              </div>
              <div className="flex justify-between gap-4 font-medium">
                <dt>Total</dt>
                <dd className="tabular-nums">{mxn(842)}</dd>
              </div>
            </dl>
          }
          acciones={[
            { id: 'cancelar', nombre: 'Cancelar' },
            { id: 'quitar', nombre: 'Quitar', icono: Delete02Icon, tono: 'fuerte', onClick: () => avisar({ titulo: 'Cuenta quitada', detalle: 'Mesa 5', tono: 'alerta', icono: Delete02Icon }) },
          ]}
        />
      </Estado>
    </Tarjeta>
  )
}

// ─── Fondos ─────────────────────────────────────────────────────────────────

const MODOS: { value: ModoFondo; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'webgl', label: 'WebGL' },
  { value: 'css', label: 'CSS' },
]

function Fondos({ i }: { i: number }) {
  const { tema, paleta, fondo } = usePrefs()
  const medida = useFondoMedida()
  return (
    <>
      {/* Un interruptor por paleta (se puede soltar para volver a la del panel), no un grupo de radios. */}
      <div role="group" aria-label="Paleta del fondo" className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {PALETA_IDS.map((id, j) => {
          const elegida = paleta === id
          return (
            <Suelta key={id} i={i + j}>
              <button
                type="button"
                aria-pressed={elegida}
                onClick={() => setPaleta(elegida ? null : id)}
                className={cx('a-muestra-paleta press relative block aspect-[4/3] w-full cursor-pointer overflow-hidden rounded-ficha text-left outline-offset-4', elegida && 'outline-2 outline-tinta')}
                style={{ boxShadow: 'var(--a-sombra-tarjeta), inset 0 0 0 1px var(--a-filo)' }}
              >
                <span aria-hidden className="a-muestra absolute -inset-[18%]" style={{ background: mallaCss(PALETAS[id][tema]), animationDelay: `${j * -7}s` }} />
                <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
                  <span className="rounded-control px-3 py-2" style={{ background: 'color-mix(in srgb, var(--a-papel) 74%, transparent)', boxShadow: 'inset 0 0 0 1px var(--a-filo)' }}>
                    <span className="block text-[0.9375rem] leading-tight font-medium tracking-[-0.01em]">{PALETAS[id].nombre}</span>
                    <span className="block text-[0.75rem] text-suave">{PALETAS[id].lema}</span>
                  </span>
                  {elegida && (
                    <span aria-hidden className="grid size-7 place-items-center rounded-full bg-tinta text-papel">
                      <Ico icon={Tick02Icon} size={15} stroke={2.2} />
                    </span>
                  )}
                </span>
              </button>
            </Suelta>
          )
        })}
      </div>
      <Suelta i={i + 6} className="mt-6 flex flex-wrap items-center justify-between gap-4">
        <p className="a-etiqueta max-w-[52ch] text-pretty">
          {paleta ? 'Paleta fija en todas las pantallas. Tócala otra vez para soltarla.' : 'Toca una paleta para fijarla. Sin fijar, cada pantalla trae la suya y el fondo se funde al navegar.'}{' '}
          <span className="tabular-nums">
            Ahora: {medida.modo === 'webgl' ? 'malla en WebGL' : 'versión ligera en CSS'}
            {medida.fps ? `, ${medida.fps} cuadros por segundo` : ''}.
          </span>
        </p>
        <Segmentado etiqueta="Cómo se pinta el fondo" opciones={MODOS} valor={fondo} alCambiar={setFondo} talla="md" />
      </Suelta>
    </>
  )
}

// ─── La página ──────────────────────────────────────────────────────────────

// ─── Contador, hoja, avisos y mesas ─────────────────────────────────────────

function Hojas({ i }: { i: number }) {
  const [cuadro, setCuadro] = useState(false)
  const [panel, setPanel] = useState(false)
  const [porciones, setPorciones] = useState(2)
  return (
    <Tarjeta i={i} className="flex flex-wrap items-end gap-x-8 gap-y-6 p-6 sm:p-8">
      <Estado nombre="Cuadro centrado">
        <Boton tono="secundario" onClick={() => setCuadro(true)}>
          Cancelar un platillo
        </Boton>
      </Estado>
      <Estado nombre="Panel a la derecha (en el teléfono sube desde abajo)">
        <Boton tono="secundario" onClick={() => setPanel(true)}>
          Ver la reserva
        </Boton>
      </Estado>

      <Hoja
        abierta={cuadro}
        alCerrar={() => setCuadro(false)}
        titulo="Cancelar platillo"
        nota="Ya está en cocina. Se le avisa al chef y sale de la cuenta."
        pie={
          <>
            <Boton tono="fantasma" onClick={() => setCuadro(false)}>
              Dejarlo
            </Boton>
            <Boton
              onClick={() => {
                setCuadro(false)
                avisar({ titulo: 'Platillo cancelado', detalle: `${porciones} × Aguachile negro · Mesa 5`, tono: 'alerta', icono: Alert02Icon })
              }}
            >
              Cancelar {porciones === 1 ? '1 porción' : `${porciones} porciones`}
            </Boton>
          </>
        }
      >
        <div className="flex items-center justify-between gap-4 rounded-ficha bg-hundido px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[0.9375rem] font-medium">Aguachile negro de camarón</p>
            <p className="a-etiqueta mt-0.5">Mesa 5 · picante bravo</p>
          </div>
          <Contador etiqueta="Porciones a cancelar" valor={porciones} min={1} max={3} alCambiar={setPorciones} />
        </div>
      </Hoja>

      <Hoja abierta={panel} alCerrar={() => setPanel(false)} lado="derecha" titulo="Familia Robles" nota="Reserva de esta noche · mesa 7">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-5">
          <div>
            <dt className="a-etiqueta">Hora</dt>
            <dd className="mt-1.5">
              <Matriz texto="20:30" alto={34} lectura="8 y media de la noche" />
            </dd>
          </div>
          <div>
            <dt className="a-etiqueta">Personas</dt>
            <dd className="mt-1 text-[1.75rem] leading-none font-light tracking-[-0.03em] tabular-nums">8</dd>
          </div>
          <div className="col-span-2">
            <dt className="a-etiqueta">Nota</dt>
            <dd className="mt-1 text-[0.9375rem] text-pretty">Cumpleaños. Piden la mesa larga del salón y una silla alta.</dd>
          </div>
        </dl>
        <div className="mt-7 flex flex-wrap gap-3">
          <Boton icono={ArrowRight01Icon} onClick={() => setPanel(false)}>
            Sentar ahora
          </Boton>
          <Boton tono="fantasma" onClick={() => setPanel(false)}>
            Cerrar
          </Boton>
        </div>
      </Hoja>
    </Tarjeta>
  )
}

function AvisosDeMuestra({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="flex flex-wrap items-end gap-x-8 gap-y-6 p-6 sm:p-8">
      <Estado nombre="Salió bien">
        <Boton tono="secundario" antes={Dish01Icon} onClick={() => avisar({ titulo: 'Mesa 10 · lista para servir', detalle: '4 piezas en el pase', icono: Dish01Icon })}>
          Sacar al pase
        </Boton>
      </Estado>
      <Estado nombre="Pide atención">
        <Boton tono="secundario" antes={Invoice01Icon} onClick={() => avisar({ titulo: 'La mesa 3 pidió la cuenta', detalle: mxn(1284), tono: 'alerta', icono: Invoice01Icon })}>
          Pedir la cuenta
        </Boton>
      </Estado>
      <Estado nombre="Algo falló">
        <Boton
          tono="secundario"
          antes={Alert02Icon}
          onClick={() => avisar({ titulo: 'La comanda de la mesa 5 no llegó a cocina', detalle: 'Sin conexión. Se manda sola cuando vuelva la red.', tono: 'mal', icono: Alert02Icon })}
        >
          Perder la conexión
        </Boton>
      </Estado>
    </Tarjeta>
  )
}

// ─── Materiales de tarjeta ──────────────────────────────────────────────────

type Forzar = { borde?: string; relleno?: string; dir?: string; brillo?: string; desenfoque?: string; vidrioso?: string; transparencia?: number; luz?: boolean }

/** Una muestra de material. Fuerza su técnica con atributos propios, así que se ve igual sin importar lo que diga el panel. */
function MuestraMaterial({ nombre, nota, forzar, i }: { nombre: string; nota: string; forzar: Forzar; i: number }) {
  return (
    <Estado nombre={nota} className="w-full">
      <section
        className="a-cristal a-entra flex min-h-[10.5rem] w-full flex-col p-5"
        data-talla="ficha"
        data-borde={forzar.borde ?? 'no'}
        data-borde-luz={forzar.luz ? 'si' : undefined}
        data-relleno={forzar.relleno ?? 'no'}
        data-relleno-dir={forzar.dir}
        data-brillo={forzar.brillo ?? 'si'}
        data-desenfoque={forzar.desenfoque ?? 'no'}
        data-vidrioso={forzar.vidrioso}
        data-esmerilado={forzar.vidrioso === 'si' && (forzar.transparencia ?? 0) >= 0.5 ? '' : undefined}
        style={{ ...(forzar.transparencia === undefined ? null : { '--a-transparencia': forzar.transparencia }), '--i': i } as CSSProperties}
      >
        <p className="a-etiqueta">{nombre}</p>
        <p className="a-cifra mt-1.5 text-[2.25rem]">$1,284</p>
        <p className="mt-1 text-[0.875rem] text-suave">Venta de la comida</p>
        <p className="mt-auto pt-3 text-[0.75rem] text-tenue">+4.8% contra ayer</p>
      </section>
    </Estado>
  )
}

const MUESTRAS_BORDE: { borde: string; nombre: string; nota: string }[] = [
  { borde: 'esquina', nombre: 'Esquina', nota: 'Se enciende arriba a la derecha y corre por el filo' },
  { borde: 'mascara', nombre: 'Anillo', nota: 'Los tonos rodean la tarjeta, simétricos' },
  { borde: 'lados', nombre: 'Lados', nota: 'Cada lado se desvanece hacia su centro' },
  { borde: 'esquinas', nombre: 'Esquinas', nota: 'Escuadras en dos tonos cruzados' },
  { borde: 'opuestas', nombre: 'Opuestas', nota: 'Dos esquinas encontradas se encienden' },
  { borde: 'fundido', nombre: 'Fundido', nota: 'El filo se continúa en el cristal' },
  { borde: 'metal', nombre: 'Metal líquido', nota: 'Canto cromado; sus reflejos giran' },
  { borde: 'biselFino', nombre: 'Bisel fino', nota: 'Canto pulido de 1 px, luz y sombra' },
  { borde: 'bisel', nombre: 'Bisel', nota: 'Borde en relieve con grosor' },
]

function Materiales({ i }: { i: number }) {
  const grupo = 'grid gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-4'
  return (
    <div className="flex flex-col gap-8">
      <div>
        <p className="a-etiqueta mb-3">Bordes de gradiente: nueve técnicas, sin filtros. La luz que viaja recorre las destacadas; toca una para ver su canto.</p>
        <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
          {MUESTRAS_BORDE.map((m, k) => (
            <MuestraMaterial key={m.borde} i={i + (k % 3)} nombre={m.nombre} nota={m.nota} forzar={{ borde: m.borde, luz: true }} />
          ))}
        </div>
      </div>
      <div>
        <p className="a-etiqueta mb-3">Relleno de gradiente: se difumina hacia el cristal, con vidrio encima</p>
        <div className={grupo}>
          <MuestraMaterial i={i + 0} nombre="Esquina a esquina" nota="De arriba a la izquierda hacia el cristal" forzar={{ relleno: 'si', dir: 'diagonal' }} />
          <MuestraMaterial i={i + 1} nombre="Arriba hacia abajo" nota="El color baja y se vuelve vidrio" forzar={{ relleno: 'si', dir: 'vertical' }} />
          <MuestraMaterial i={i + 2} nombre="Lado a lado" nota="De izquierda a derecha" forzar={{ relleno: 'si', dir: 'horizontal' }} />
          <MuestraMaterial i={i + 3} nombre="Sólo esquinas" nota="Dos tonos en esquinas encontradas" forzar={{ relleno: 'si', dir: 'esquinas' }} />
        </div>
      </div>
      <div>
        <p className="a-etiqueta mb-3">Transparencia y efecto vidrioso: la tinta se refuerza para seguir legible</p>
        <div className={grupo}>
          <MuestraMaterial i={i + 0} nombre="Transparencia 0.4" nota="Por defecto" forzar={{ transparencia: 0.4 }} />
          <MuestraMaterial i={i + 1} nombre="0.7, sin vidrioso" nota="Un recuadro con poca opacidad" forzar={{ transparencia: 0.7, vidrioso: 'no' }} />
          <MuestraMaterial i={i + 2} nombre="0.7, vidrioso" nota="Canto que refracta y brillo fino" forzar={{ transparencia: 0.7, vidrioso: 'si' }} />
          <MuestraMaterial i={i + 3} nombre="Todo junto" nota="Metal, relleno en esquinas y 0.65" forzar={{ borde: 'metal', relleno: 'si', dir: 'esquinas', transparencia: 0.65, vidrioso: 'si', luz: true }} />
        </div>
      </div>
      <div>
        <p className="a-etiqueta mb-3">Brillo y desenfoque</p>
        <div className={grupo}>
          <MuestraMaterial i={i + 0} nombre="Brillo: sí" nota="Un lente de luz que se adelgaza a los lados" forzar={{ brillo: 'si' }} />
          <MuestraMaterial i={i + 1} nombre="Brillo: no" nota="Sin luz en el borde" forzar={{ brillo: 'no' }} />
          <MuestraMaterial i={i + 2} nombre="Desenfoque" nota="Vidrio con blur real (más caro)" forzar={{ desenfoque: 'si' }} />
          <MuestraMaterial i={i + 3} nombre="Transparencia 0.85" nota="El máximo" forzar={{ transparencia: 0.85 }} />
        </div>
      </div>
    </div>
  )
}

export default function Componentes() {
  return (
    <>
      <Suelta i={0} className="pt-6 pb-10 sm:pt-10">
        <h1 className="text-[clamp(2.25rem,5.4vw,3.75rem)] leading-[1.02] font-light tracking-[-0.035em]">Vitrina</h1>
        <p className="mt-3 max-w-[58ch] text-[1.0625rem] text-pretty text-suave">Cada pieza de MorphiqPOS por separado, con sus estados. Cambia el tema, la paleta o el movimiento desde el engrane y todo responde.</p>
      </Suelta>

      <Seccion i={1} titulo="Tarjeta de métrica" nota="Cristal lechoso: relleno translúcido, filo interior claro, brillo arriba y sombras largas teñidas. Estados: con dato, a la baja en material sólido, cargando y vacía.">
        <Metricas i={2} />
      </Seccion>

      <Seccion i={3} titulo="Cifra animada" nota="Enorme y delgada, con el signo y los centavos más chicos. La matriz de puntos es su variante de visor.">
        <CifraViva i={4} />
      </Seccion>

      <Seccion i={5} titulo="Mini gráficas" nota="Entran después de su tarjeta: las barras crecen, la línea se traza y los puntos brotan. Cada una trae su resumen para lector de pantalla.">
        <Graficas i={6} />
      </Seccion>

      <PiezasControles i={7} />

      <Seccion i={25} titulo="Hoja y modal" nota="Un diálogo nativo: el foco queda dentro, Esc lo cierra y tocar fuera también. Centrado, o como panel a la derecha; en el teléfono sube desde abajo.">
        <Hojas i={26} />
      </Seccion>

      <Seccion i={27} titulo="Avisos" nota="Dicen lo que pasó en otra parte y no se ve desde aquí, y se van solos. Lo que ya dice su propio botón o su recorrido no lleva aviso. Se detienen mientras el cursor o el foco estén encima, y se pueden cerrar.">
        <AvisosDeMuestra i={28} />
      </Seccion>

      <PiezasSenal i={28} />

      <PiezasIdaVuelta i={28} />

      <PiezasGerencia i={28} />

      <PiezasMesas i={29} />

      <Seccion i={32} titulo="Barra flotante" nota="Una cápsula de vidrio vivo. La marca oscura viaja con resorte hasta la pantalla elegida. La de abajo es la real; ésta es una muestra con las seis pantallas del POS.">
        <Suelta i={33}>
          <BarraDeMuestra />
        </Suelta>
      </Seccion>

      <Seccion i={34} titulo="Fondos" nota="Seis mallas de gradiente. Aquí van en su versión ligera (CSS); el fondo de la página es la malla en WebGL, que respira y se funde al cambiar.">
        <Fondos i={35} />
      </Seccion>

      <Seccion i={35} titulo="Fondo que responde" nota="Lo que pasa en el turno llega al fondo en cuatro niveles. La luz sale de donde pasó y es la misma malla más viva, no un destello; una reacción a la vez, y nada mientras se teclea una cifra. El vidrio la refracta sin cambiar de color. Se ajusta en el panel, en «Fondo».">
        <FondoQueResponde i={36} />
      </Seccion>

      <Seccion i={36} titulo="Materiales" nota="Las técnicas de la tarjeta lado a lado. Cada muestra fuerza la suya, sin importar lo que diga el panel (Tarjetas y vidrio). Cambia la paleta o el tema y se tiñen.">
        <Materiales i={37} />
      </Seccion>

      <Seccion i={38} titulo="Barra de acción" nota="Una píldora que se transforma en una barra con 2–4 acciones: la misma superficie cambia de tamaño, radio y color, y las etiquetas se cruzan con un desenfoque corto. Esc, Cancelar, tocar fuera o correr una acción la devuelven; cerrar a medias vuelve desde donde va. Con «Morph» apagado o en «calma» no viaja: se funde. La barra flotante de arriba usa la misma lente del segmentado.">
        <BarrasDeAccion i={39} />
      </Seccion>

      <Seccion i={40} titulo="Gráficas" nota="Entran cuando su tarjeta ya llegó y se ven en pantalla: las barras crecen desde la base, las líneas se trazan y luego se funde su área, los anillos y el medidor barren, el mapa de calor aparece en diagonal. Al cambiar los datos pasan del valor viejo al nuevo. Cada una trae su lectura para lector de pantalla, su silueta de carga y su estado vacío. Panel → Movimiento → «Gráficas animadas» las deja en su estado final.">
        <GraficasNuevas i={41} />
      </Seccion>

      <PiezasSuperficies i={42} />
    </>
  )
}
