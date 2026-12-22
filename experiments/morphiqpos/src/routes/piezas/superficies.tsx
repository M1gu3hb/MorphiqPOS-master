import { Chart01Icon, ChefHatIcon, CreditCardIcon, Invoice01Icon, NoteEditIcon, Settings01Icon, ShoppingBag01Icon, Table01Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { DEL_DIA, COMENSALES, OCUPACION, HORAS_PANAL, RESUMEN_DIA, SERVICIOS, SUGERENCIAS, TURNO, VENTA_SEMANA, ZONAS_PANAL } from '~/data/muestras'
import { mxn0 } from '~/data/restaurante'
import { Avatares } from '~/ui/avatares'
import { avisar } from '~/ui/aviso'
import { BarraIconos, type ItemBarra } from '~/ui/barra-iconos'
import { Carrusel } from '~/ui/carrusel'
import { FiguraMatriz } from '~/ui/figura-matriz'
import { Panal } from '~/ui/hexagonos'
import { Metrica } from '~/ui/metrica'
import { Pila } from '~/ui/pila'
import { Recibo } from '~/ui/recibo'
import { Servicio } from '~/ui/servicio'
import { Sugerencias } from '~/ui/sugerencias'
import { Suelta, Tarjeta } from '~/ui/tarjeta'

import { Estado, Seccion } from './marco'

// Las piezas de superficie y contenido de la librería (Componentes): barra vertical de íconos, pila de tarjetas,
// carrusel, avatares, tarjetas de plan y de ticket, burbujas de sugerencias, figura de matriz, hexágonos y tarjeta
// de métrica. La página las pone en su lugar con <PiezasSuperficies>.

const ITEMS: readonly ItemBarra[] = [
  { id: 'mesas', etiqueta: 'Mesas', icono: Table01Icon },
  { id: 'orden', etiqueta: 'Tomar orden', icono: NoteEditIcon },
  { id: 'cocina', etiqueta: 'Cocina', icono: ChefHatIcon },
  { id: 'cuentas', etiqueta: 'Cuentas', icono: Invoice01Icon },
  { id: 'reportes', etiqueta: 'Reportes', icono: Chart01Icon },
]
const ITEMS_DESHAB: readonly ItemBarra[] = ITEMS.map((x) => (x.id === 'cocina' ? { ...x, deshabilitado: true } : x))

const fila = 'flex flex-wrap items-start gap-x-10 gap-y-8'

function Barras({ i }: { i: number }) {
  const [a, setA] = useState('orden')
  const [b, setB] = useState('mesas')
  return (
    <Suelta i={i}>
      <div className={fila}>
        <Estado nombre="Normal: flechas arriba y abajo; el nombre sale en un globo">
          <BarraIconos items={ITEMS} valor={a} alCambiar={setA} etiqueta="Pantallas del turno" />
        </Estado>
        <Estado nombre="Encima (el globo)">
          <BarraIconos items={ITEMS} valor={b} alCambiar={setB} etiqueta="Pantallas, con el cursor encima" forzar="encima" forzarEn={2} />
        </Estado>
        <Estado nombre="Presionado">
          <BarraIconos items={ITEMS} valor="mesas" alCambiar={() => {}} etiqueta="Pantallas, presionada" forzar="presionado" forzarEn={3} />
        </Estado>
        <Estado nombre="Con una opción deshabilitada">
          <BarraIconos items={ITEMS_DESHAB} valor="mesas" alCambiar={() => {}} etiqueta="Pantallas, sin cocina" />
        </Estado>
        <Estado nombre="Cargando">
          <BarraIconos items={ITEMS} valor="mesas" alCambiar={() => {}} etiqueta="Pantallas" cargando />
        </Estado>
      </div>
    </Suelta>
  )
}

function Pilas({ i }: { i: number }) {
  return (
    <Suelta i={i}>
      <div className={fila}>
        <Estado nombre="Normal: botones, flechas o arrastre">
          <Pila cartas={RESUMEN_DIA} etiqueta="Resumen del día" />
        </Estado>
        <Estado nombre="Presionada">
          <Pila cartas={RESUMEN_DIA} etiqueta="Resumen del día, presionada" forzar="presionado" />
        </Estado>
        <Estado nombre="Deshabilitada">
          <Pila cartas={RESUMEN_DIA} etiqueta="Resumen del día, deshabilitada" deshabilitada />
        </Estado>
        <Estado nombre="Cargando">
          <Pila cartas={RESUMEN_DIA} etiqueta="Resumen del día" cargando />
        </Estado>
      </div>
    </Suelta>
  )
}

function diapositivas() {
  return DEL_DIA.map((p) => (
    <article key={p.id} className="s-diapo" data-categoria={p.cat}>
      <span className="flex items-center gap-2">
        <span aria-hidden className="s-diapo-punto" />
        <span className="a-etiqueta">Del día · {p.tiempo}</span>
      </span>
      <h3 className="mt-auto text-[1.25rem] leading-tight font-normal tracking-[-0.02em]">{p.nombre}</h3>
      <p className="a-etiqueta mt-1.5 text-pretty">{p.nota}</p>
      <p className="mt-3 text-[1.0625rem] font-light tabular-nums">{mxn0(p.precio)}</p>
    </article>
  ))
}

function Carruseles({ i }: { i: number }) {
  return (
    <Suelta i={i}>
      <div className="grid max-w-[52rem] gap-x-10 gap-y-8 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Estado nombre="Normal: desliza, usa los puntos o las flechas">
          <div className="w-full min-w-0">
            <Carrusel etiqueta="Platillos del día">
              {diapositivas()}
            </Carrusel>
          </div>
        </Estado>
        <div className="grid min-w-0 content-start gap-8">
          <Estado nombre="Deshabilitado">
            <div className="w-full min-w-0">
              <Carrusel etiqueta="Platillos del día, deshabilitado" deshabilitado>
                {diapositivas()}
              </Carrusel>
            </div>
          </Estado>
          <Estado nombre="Cargando">
            <div className="w-full min-w-0">
              <Carrusel etiqueta="Platillos del día" cargando>
                {diapositivas()}
              </Carrusel>
            </div>
          </Estado>
        </div>
      </div>
    </Suelta>
  )
}

function Equipos({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="flex flex-wrap items-end gap-x-12 gap-y-7 p-6 sm:p-8">
      <Estado nombre="Normal: «»» muestra al resto y «+» suma a uno">
        <Avatares equipo={TURNO.slice(0, 6)} pool={TURNO.slice(6)} />
      </Estado>
      <Estado nombre="Encima">
        <Avatares equipo={TURNO.slice(0, 6)} pool={TURNO.slice(6)} forzar="encima" />
      </Estado>
      <Estado nombre="Presionado">
        <Avatares equipo={TURNO.slice(0, 6)} pool={TURNO.slice(6)} forzar="presionado" />
      </Estado>
      <Estado nombre="Todos caben (sin «»»)">
        <Avatares equipo={TURNO.slice(0, 3)} pool={TURNO.slice(5)} />
      </Estado>
      <Estado nombre="Deshabilitado">
        <Avatares equipo={TURNO.slice(0, 6)} pool={TURNO.slice(6)} deshabilitado />
      </Estado>
      <Estado nombre="Cargando">
        <Avatares equipo={TURNO} cargando />
      </Estado>
    </Tarjeta>
  )
}

const ICONO_SERVICIO = { terminal: CreditCardIcon, cfdi: Invoice01Icon, linea: ShoppingBag01Icon } as const

function Servicios({ i }: { i: number }) {
  const [t, c, l] = SERVICIOS
  const abre = (n: string) => () => avisar({ titulo: n, detalle: 'Aquí se abriría el detalle del servicio.' })
  return (
    <Suelta i={i}>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Estado nombre="Activo" className="w-full">
          <Servicio {...t} icono={ICONO_SERVICIO[t.id]} accion="Administrar" alTocar={abre('Terminal de cobro')} />
        </Estado>
        <Estado nombre="Encima" className="w-full">
          <Servicio {...c} icono={ICONO_SERVICIO[c.id]} accion="Ver facturas" forzar="encima" />
        </Estado>
        <Estado nombre="Presionado" className="w-full">
          <Servicio {...t} nombre="Facturación electrónica" icono={ICONO_SERVICIO.cfdi} accion="Ver facturas" forzar="presionado" />
        </Estado>
        <Estado nombre="Pausado" className="w-full">
          <Servicio {...l} icono={ICONO_SERVICIO[l.id]} accion="Reactivar" alTocar={abre('Pedidos en línea')} />
        </Estado>
        <Estado nombre="Pago pendiente" className="w-full">
          <Servicio nombre="Terminal de cobro" plan="Plan Mostrador" precio={899} cargo="Venció el 5 de diciembre" estado="vencido" icono={CreditCardIcon} accion="Pagar ahora" />
        </Estado>
        <Estado nombre="Deshabilitado" className="w-full">
          <Servicio {...c} icono={ICONO_SERVICIO[c.id]} accion="Ver facturas" deshabilitado />
        </Estado>
        <Estado nombre="Cargando" className="w-full">
          <Servicio {...t} icono={CreditCardIcon} accion="Administrar" cargando />
        </Estado>
      </div>
    </Suelta>
  )
}

function Recibos({ i }: { i: number }) {
  return (
    <Suelta i={i}>
      <div className={fila}>
        <Estado nombre="Normal: se imprime o se envía">
          <Recibo />
        </Estado>
        <Estado nombre="Sin cobrar (acciones deshabilitadas)">
          <Recibo deshabilitado />
        </Estado>
        <Estado nombre="Cargando">
          <Recibo cargando />
        </Estado>
      </div>
    </Suelta>
  )
}

function Chats({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="grid gap-x-12 gap-y-9 p-6 sm:p-8 lg:grid-cols-2">
      <Estado nombre="Normal: tocar una la agrega" className="w-full">
        <Sugerencias titulo="Sugerencias para la mesa 5" nota="Lo que suele acompañar a lo que pidieron." opciones={SUGERENCIAS} />
      </Estado>
      <Estado nombre="Encima y presionado (la primera ficha)" className="w-full">
        <div className="grid gap-5">
          <Sugerencias titulo="Para cerrar la comida" opciones={SUGERENCIAS.slice(0, 3)} forzar="encima" />
          <Sugerencias titulo="Para cerrar la comida" opciones={SUGERENCIAS.slice(0, 3)} forzar="presionado" />
        </div>
      </Estado>
      <Estado nombre="Deshabilitado" className="w-full">
        <Sugerencias titulo="Mesa 9: ya pidió la cuenta" opciones={SUGERENCIAS.slice(0, 3)} deshabilitado />
      </Estado>
      <Estado nombre="Cargando" className="w-full">
        <Sugerencias titulo="Sugerencias para la mesa 5" opciones={SUGERENCIAS} cargando />
      </Estado>
    </Tarjeta>
  )
}

function Panales({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="grid gap-x-12 gap-y-9 p-6 sm:p-8 lg:grid-cols-2">
      <Estado nombre="Ocupación del salón por zona y hora (flechas para recorrerla)" className="w-full">
        <Panal filas={ZONAS_PANAL} columnas={HORAS_PANAL} valores={OCUPACION} etiqueta="Ocupación del salón por zona y hora, jueves" />
      </Estado>
      <div className="grid content-start gap-9">
        <Estado nombre="Cargando" className="w-full">
          <Panal filas={ZONAS_PANAL} columnas={HORAS_PANAL} valores={OCUPACION} etiqueta="Ocupación" cargando />
        </Estado>
        <Estado nombre="Sin datos" className="w-full">
          <Panal filas={ZONAS_PANAL} columnas={HORAS_PANAL} valores={[]} etiqueta="Ocupación" vacia="Todavía no hay mesas abiertas hoy; el panal se llena con la primera cuenta." />
        </Estado>
      </div>
    </Tarjeta>
  )
}

function Metricas({ i }: { i: number }) {
  const v = VENTA_SEMANA
  const c = COMENSALES
  const abre = (t: string) => () => avisar({ titulo: t, detalle: 'Aquí se abriría el detalle.' })
  return (
    <Suelta i={i}>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Estado nombre="Área: ventas de la semana" className="w-full">
          <Metrica etiqueta="Ventas de la semana" valor={v.valor} decimales={2} prefijo="$" cambio={v.cambio} contra="la semana anterior" datos={v.datos} textos={v.textos} marcas={v.marcas} alTocar={abre('Ventas de la semana')} />
        </Estado>
        <Estado nombre="Barras: comensales por hora" className="w-full">
          <Metrica etiqueta="Comensales hoy" valor={c.valor} cambio={c.cambio} contra="ayer" datos={c.datos} grafica="barras" alTocar={abre('Comensales')} />
        </Estado>
        <Estado nombre="Encima" className="w-full">
          <Metrica etiqueta="Ventas de la semana" valor={v.valor} decimales={2} prefijo="$" cambio={v.cambio} contra="la semana anterior" datos={v.datos} textos={v.textos} marcas={v.marcas} forzar="encima" />
        </Estado>
        <Estado nombre="Presionado" className="w-full">
          <Metrica etiqueta="Comensales hoy" valor={c.valor} cambio={c.cambio} contra="ayer" datos={c.datos} grafica="barras" forzar="presionado" />
        </Estado>
        <Estado nombre="Deshabilitado" className="w-full">
          <Metrica etiqueta="Comensales hoy" valor={c.valor} cambio={c.cambio} contra="ayer" datos={c.datos} grafica="barras" deshabilitada />
        </Estado>
        <Estado nombre="Cargando" className="w-full">
          <Metrica etiqueta="Ventas de la semana" valor={0} cambio={0} contra="" datos={[]} cargando />
        </Estado>
        <Estado nombre="Sin datos" className="w-full">
          <Metrica etiqueta="Propinas de hoy" valor={0} prefijo="$" cambio={0} contra="ayer" datos={[]} vacia="Las propinas aparecen con el primer cobro." />
        </Estado>
      </div>
    </Suelta>
  )
}

function Figuras({ i }: { i: number }) {
  return (
    <Suelta i={i}>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <Estado nombre="Normal" className="w-full">
          <FiguraMatriz titulo="Meta de ventas del mes" porcentaje={77} falta={12800} nota="por vender" alTocar={() => avisar({ titulo: 'Meta del mes', detalle: 'Aquí se abriría el avance.' })} />
        </Estado>
        <Estado nombre="Encima" className="w-full">
          <FiguraMatriz titulo="Meta de propinas" porcentaje={54} falta={3250} nota="por repartir" forzar="encima" />
        </Estado>
        <Estado nombre="Presionado" className="w-full">
          <FiguraMatriz titulo="Meta de propinas" porcentaje={54} falta={3250} nota="por repartir" forzar="presionado" />
        </Estado>
        <Estado nombre="Deshabilitado" className="w-full">
          <FiguraMatriz titulo="Meta de ventas del mes" porcentaje={77} falta={12800} nota="por vender" deshabilitada />
        </Estado>
        <Estado nombre="Cargando" className="w-full">
          <FiguraMatriz titulo="Meta de ventas del mes" porcentaje={77} falta={12800} nota="por vender" cargando />
        </Estado>
      </div>
    </Suelta>
  )
}

export function PiezasSuperficies({ i }: { i: number }) {
  return (
    <>
      <Seccion i={i} titulo="Barra vertical de íconos" nota="Cápsula de vidrio con una lente que se desliza con resorte hasta la opción elegida. Barra de herramientas: una parada con Tab y flechas para moverse.">
        <Barras i={i + 1} />
      </Seccion>
      <Seccion i={i + 2} titulo="Pila de tarjetas" nota="Una asoma detrás de otra. La de enfrente se pasa con el botón, con las flechas o arrastrándola; la de atrás sube. En calma el cambio es directo.">
        <Pilas i={i + 3} />
      </Seccion>
      <Seccion i={i + 4} titulo="Carrusel" nota="Scroll-snap nativo, con puntos que dicen cuál diapositiva es y cuántas hay, y botones de anterior y siguiente. Cada diapositiva se anuncia como «2 de 5».">
        <Carruseles i={i + 5} />
      </Seccion>
      <Seccion i={i + 6} titulo="Avatares del turno" nota="Iniciales sobre círculos con color, encimados. «»» muestra a los que no caben y «+» suma a uno del equipo.">
        <Equipos i={i + 7} />
      </Seccion>
      <Seccion i={i + 8} titulo="Tarjeta de servicio" nota="Plan, próximo cargo, estado y una acción. Toda la tarjeta se toca y se hunde un poco; el botón es el mismo gesto, para teclado y lector de pantalla.">
        <Servicios i={i + 9} />
      </Seccion>
      <Seccion i={i + 10} titulo="Recibo" nota="El último ticket, sobre la ranura de la impresora: el logo, la mesa y la orden, los platillos, las sumas, el total y el QR. «Imprimir» lo imprime de verdad: se llevan el anterior y sale uno nuevo, del que sólo se ve la última parte hasta que se corta. Qué contesta la impresora se elige en el panel (Impresora). El papel es opaco: se lee igual con cualquier transparencia.">
        <Recibos i={i + 11} />
      </Seccion>
      <Seccion i={i + 12} titulo="Burbujas de sugerencias" nota="Un mensaje y fichas redondas por categoría. Con «Color por categoría» cada ficha toma el degradado de su sección. Tocar una la agrega y lo avisa, con deshacer.">
        <Chats i={i + 13} />
      </Seccion>
      <Seccion i={i + 14} titulo="Mapa de calor en panal" nota="Hexágonos con una escala de cinco pasos de un solo tono; el valor también se lee en el tamaño de la celda. Cada celda dice su valor y el panal trae un resumen para lector de pantalla.">
        <Panales i={i + 15} />
      </Seccion>
      <Seccion i={i + 16} titulo="Métrica con mini gráfica" nota="Cifra, cambio y una gráfica pequeña (área o barras) de las gráficas del POS, con su silueta de carga y su estado vacío.">
        <Metricas i={i + 17} />
      </Seccion>
      <Seccion i={i + 18} titulo="Figura de matriz de puntos" nota="Cifra en matriz, línea de avance con su resto punteado, onda de puntos y una luz de canto que se apaga con «Brillo» del panel.">
        <Figuras i={i + 19} />
      </Seccion>
    </>
  )
}
