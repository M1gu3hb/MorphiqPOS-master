import { Add01Icon, ArrowRight01Icon, ChefHatIcon, NoteEditIcon, Table01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { useState } from 'react'

import { mxn, mxn0 } from '~/data/restaurante'
import { cx, Ico } from '~/ui/base'
import { Cifra, Matriz } from '~/ui/cifra'
import { Boton, BotonLiquido, Pildora, Segmentado } from '~/ui/controles'
import { Bloque } from '~/ui/bloque'
import { aIso, Calendario, fechaLarga } from '~/ui/calendario'
import { Dial } from '~/ui/dial'
import { Contador, Deslizador, FilaInterruptor, Interruptor, Teclado, teclear } from '~/ui/entradas'
import { Comparacion, Estado as EstadoTono, type TonoEstado } from '~/ui/estado'
import { horaTexto, LineaTiempo } from '~/ui/linea-tiempo'
import { OtraCifra } from '~/ui/otra-cifra'
import { Perilla } from '~/ui/perilla'
import { Repartir } from '~/ui/repartir'
import { Progreso } from '~/ui/progreso'
import { Suelta, Tarjeta } from '~/ui/tarjeta'
import type { EstiloEstados } from '~/site/prefs'

import { Estado, Seccion } from './marco'
import { PiezaReglaSinFin } from './regla-sin-fin'
import { PiezaRelojRuleta } from './reloj-ruleta'

// Las piezas de control de la librería (Componentes): estados, píldoras, botones, segmentado, contador, interruptor,
// deslizadores, perillas, dial, progreso, línea de tiempo, fecha y teclado, cada una con sus estados (normal, encima,
// presionado, deshabilitado y cargando). «Encima» y «presionado» se fuerzan con `forzar` para verlos sin cursor.
// La página las pone en su lugar con <PiezasControles>.

const VISTAS = [
  { value: 'dia', label: 'Día' },
  { value: 'semana', label: 'Semana' },
  { value: 'mes', label: 'Mes' },
] as const
const ICONOS = [
  { value: 'mesas', label: 'Mesas', icon: <Ico icon={Table01Icon} size={16} /> },
  { value: 'orden', label: 'Orden', icon: <Ico icon={NoteEditIcon} size={16} /> },
  { value: 'cocina', label: 'Cocina', icon: <Ico icon={ChefHatIcon} size={16} /> },
] as const

// ─── Estados ────────────────────────────────────────────────────────────────

const ESTILOS: { estilo: EstiloEstados; nombre: string; nota: string }[] = [
  { estilo: 'tipo', nombre: 'Tipográfico', nota: 'La palabra en su tono junto a la cifra. Por defecto.' },
  { estilo: 'grabado', nombre: 'Grabado', nota: 'Placa con bisel y un filete de color incrustado.' },
  { estilo: 'luz', nombre: 'Luz en el vidrio', nota: 'Cápsula clara; la luz del tono entra por su borde.' },
  { estilo: 'canto', nombre: 'Canto', nota: 'Se enciende el filo de abajo de su tarjeta.' },
  { estilo: 'instrumento', nombre: 'Instrumento', nota: 'Un dial con aguja; para comparar, una regla.' },
]
const MUESTRAS: { tono: TonoEstado; texto: string; de: string; vivo?: boolean }[] = [
  { tono: 'bien', texto: 'En tiempo', de: 'Mesa 8' },
  { tono: 'alerta', texto: '3 por cobrar', de: 'Salón' },
  { tono: 'mal', texto: 'Atrasada 6 min', de: 'Mesa 12', vivo: true },
  { tono: 'neutro', texto: 'Libre', de: 'Mesa 4' },
]

// ─── Contador ───────────────────────────────────────────────────────────────

function Contadores({ i }: { i: number }) {
  const [piezas, setPiezas] = useState(2)
  const [ultima, setUltima] = useState(1)
  const [comensales, setComensales] = useState(4)
  return (
    <Tarjeta i={i} className="space-y-7 p-6 sm:p-8">
      <div className="flex flex-wrap items-end gap-x-10 gap-y-7">
        <Estado nombre="Cantidad">
          <Contador etiqueta="Tacos de rib eye" valor={piezas} alCambiar={setPiezas} />
        </Estado>
        <Estado nombre="Última pieza: el menos quita">
          <Contador etiqueta="Guacamole" valor={ultima} alCambiar={(v) => setUltima(Math.max(1, v))} quita />
        </Estado>
        <Estado nombre="Grande, de 1 a 12">
          <Contador talla="grande" etiqueta="Comensales" valor={comensales} min={1} max={12} alCambiar={setComensales} />
        </Estado>
      </div>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-7">
        <Estado nombre="Encima">
          <Contador etiqueta="Encima" valor={3} forzar="encima" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Presionado">
          <Contador etiqueta="Presionado" valor={3} forzar="presionado" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="En el tope">
          <Contador etiqueta="Mezcal" valor={6} max={6} alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Cargando">
          <Contador etiqueta="Guardando…" valor={3} cargando alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Deshabilitado">
          <Contador etiqueta="Cuenta cerrada" valor={3} deshabilitado alCambiar={() => {}} />
        </Estado>
      </div>
    </Tarjeta>
  )
}

// ─── Interruptor, deslizador, perilla y teclado ─────────────────────────────

function Interruptores({ i }: { i: number }) {
  const [ticket, setTicket] = useState(true)
  const [sonido, setSonido] = useState(false)
  const [suelto, setSuelto] = useState(true)
  return (
    <Tarjeta i={i} className="grid gap-x-14 gap-y-6 p-6 sm:p-8 md:grid-cols-2">
      <div className="divide-y divide-raya">
        <FilaInterruptor titulo="Imprimir el ticket" nota="Sale en la impresora de la barra." activo={ticket} alCambiar={setTicket} />
        <FilaInterruptor titulo="Sonar cuando entra una comanda" activo={sonido} alCambiar={setSonido} />
        <FilaInterruptor titulo="Cobrar servicio" nota="Lo decide el dueño." activo={false} alCambiar={() => {}} disabled />
      </div>
      <div className="flex flex-wrap items-end gap-x-9 gap-y-6 md:pt-3.5">
        <Estado nombre={suelto ? 'Encendido' : 'Apagado'}>
          <Interruptor etiqueta="Interruptor de muestra" activo={suelto} alCambiar={setSuelto} />
        </Estado>
        <Estado nombre="Apagado">
          <Interruptor etiqueta="Interruptor apagado" activo={false} alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Encima">
          <Interruptor etiqueta="Interruptor encima" activo={false} forzar="encima" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Presionado">
          <Interruptor etiqueta="Interruptor presionado" activo={false} forzar="presionado" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Cargando">
          <Interruptor etiqueta="Interruptor guardando" activo cargando alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Deshabilitado">
          <Interruptor etiqueta="Interruptor deshabilitado" activo alCambiar={() => {}} disabled />
        </Estado>
        <Estado nombre="Deshabilitado, apagado">
          <Interruptor etiqueta="Interruptor deshabilitado apagado" activo={false} alCambiar={() => {}} disabled />
        </Estado>
      </div>
    </Tarjeta>
  )
}

const PROPINAS = [0, 10, 15, 20, 25].map((valor) => ({ valor, texto: `${valor}\u00a0%` }))
const FUEGOS = ['Apagada', 'Brasa baja', 'Brasa media', 'Brasa alta', 'Llama viva'] as const

function Deslizadores({ i }: { i: number }) {
  const [propina, setPropina] = useState(15)
  const [fuego, setFuego] = useState(6)
  const cuenta = 3491
  return (
    <div className="grid gap-4 md:grid-cols-5">
      <Tarjeta i={i} hueco="md:col-span-3" className="p-6 sm:p-8">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="a-etiqueta">Propina</p>
            <Cifra valor={propina} sufijo="%" lectura={`${propina} por ciento`} className="mt-1 text-[3.25rem]" />
          </div>
          <p className="pb-1.5 text-right">
            <span className="block text-[1.0625rem] font-medium tabular-nums">{mxn((cuenta * propina) / 100)}</span>
            <span className="a-etiqueta">sobre {mxn(cuenta)}</span>
          </p>
        </div>
        <Deslizador className="mt-6" etiqueta="Propina" valor={propina} alCambiar={setPropina} min={0} max={25} texto={`${propina} por ciento`} marcas={PROPINAS} />
      </Tarjeta>
      <Tarjeta i={i + 1} hueco="md:col-span-2" className="flex flex-col p-6 sm:p-8">
        <p className="a-etiqueta">Parrilla 2</p>
        <p className="mt-1 text-[1.75rem] leading-tight font-light tracking-[-0.03em]">{FUEGOS[Math.min(4, Math.ceil(fuego / 3))]}</p>
        <Deslizador className="mt-auto pt-6" etiqueta="Fuego de la parrilla 2" valor={fuego} alCambiar={setFuego} min={0} max={12} texto={FUEGOS[Math.min(4, Math.ceil(fuego / 3))]} />
      </Tarjeta>
      <Tarjeta i={i + 2} hueco="md:col-span-5" className="grid gap-x-10 gap-y-6 p-6 sm:grid-cols-3 sm:p-8">
        <Estado nombre="Encima" className="w-full">
          <Deslizador className="w-full" etiqueta="Deslizador encima" valor={7} min={0} max={12} forzar="encima" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Presionado: la barra se ensancha" className="w-full">
          <Deslizador className="w-full" etiqueta="Deslizador presionado" valor={7} min={0} max={12} forzar="presionado" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Deshabilitado" className="w-full">
          <Deslizador className="w-full" etiqueta="Deslizador deshabilitado" valor={7} min={0} max={12} deshabilitado alCambiar={() => {}} />
        </Estado>
      </Tarjeta>
    </div>
  )
}

function Perillas({ i }: { i: number }) {
  const [fondo, setFondo] = useState(2000)
  const [grados, setGrados] = useState(240)
  const [molino, setMolino] = useState(18)
  return (
    <Tarjeta i={i} className="space-y-10 p-6 sm:p-10">
      <div className="flex flex-wrap items-center justify-around gap-x-10 gap-y-10">
        <Estado nombre="Fondo de caja: de $1,000 a $4,000, de cien en cien" className="items-center gap-5">
          <Perilla etiqueta="Fondo de caja para mañana" valor={fondo} alCambiar={setFondo} min={1000} max={4000} paso={100} texto={mxn(fondo)}>
            <Matriz texto={String(fondo)} alto={24} />
            <span className="a-etiqueta mt-2 text-[0.6875rem]">pesos</span>
          </Perilla>
        </Estado>
        <Estado nombre="Anillo punteado: molienda del café" className="items-center gap-5">
          <Perilla variante="puntos" marcas={41} tamano={224} etiqueta="Molienda" valor={molino} alCambiar={setMolino} min={1} max={30} texto={`Nivel ${molino}`}>
            <Matriz texto={String(molino).padStart(2, '0')} alto={34} />
            <span className="a-etiqueta mt-2.5 text-[0.6875rem]">molienda</span>
          </Perilla>
        </Estado>
        <Estado nombre="Más chica: temperatura del horno" className="items-center gap-5">
          <Perilla etiqueta="Temperatura del horno" valor={grados} alCambiar={setGrados} min={120} max={320} paso={5} tamano={164} marcas={31} texto={`${grados} grados`}>
            <Matriz texto={String(grados)} alto={20} />
            <span className="a-etiqueta mt-1.5 text-[0.6875rem]">°C</span>
          </Perilla>
        </Estado>
      </div>
      <div className="flex flex-wrap items-center justify-around gap-x-10 gap-y-8">
        <Estado nombre="Encima" className="items-center gap-4">
          <Perilla etiqueta="Perilla encima" forzar="encima" valor={30} alCambiar={() => {}} min={0} max={60} tamano={132} marcas={25}>
            <Matriz texto="30" alto={16} />
          </Perilla>
        </Estado>
        <Estado nombre="Presionada" className="items-center gap-4">
          <Perilla etiqueta="Perilla presionada" forzar="presionado" valor={30} alCambiar={() => {}} min={0} max={60} tamano={132} marcas={25}>
            <Matriz texto="30" alto={16} />
          </Perilla>
        </Estado>
        <Estado nombre="Deshabilitada" className="items-center gap-4">
          <Perilla etiqueta="Perilla deshabilitada" deshabilitado valor={30} alCambiar={() => {}} min={0} max={60} tamano={132} marcas={25}>
            <Matriz texto="30" alto={16} />
          </Perilla>
        </Estado>
        <Estado nombre="Punteada, deshabilitada" className="items-center gap-4">
          <Perilla variante="puntos" etiqueta="Molienda deshabilitada" deshabilitado valor={12} alCambiar={() => {}} min={1} max={30} tamano={132} marcas={31}>
            <Matriz texto="12" alto={18} />
          </Perilla>
        </Estado>
      </div>
      <p className="a-etiqueta max-w-[60ch] text-pretty">Se gira arrastrando alrededor, como una perilla de verdad, y tiene tope en los dos extremos. Con teclado: flechas, Re Pág, Av Pág, Inicio y Fin.</p>
    </Tarjeta>
  )
}

// ─── Deslizador de bloque, dial, progreso, tiempo y fecha ───────────────────

function Bloques({ i }: { i: number }) {
  const [aceite, setAceite] = useState(180)
  const [plancha, setPlancha] = useState(220)
  return (
    <Tarjeta i={i} className="grid gap-x-8 gap-y-6 p-6 sm:p-8 md:grid-cols-2">
      <Estado nombre="Normal: se arrastra, se toca o con flechas" className="w-full">
        <Bloque etiqueta="Temperatura del aceite" valor={aceite} alCambiar={setAceite} min={120} max={220} paso={5} />
      </Estado>
      <Estado nombre="Plancha, de 150 a 300" className="w-full">
        <Bloque etiqueta="Plancha" valor={plancha} alCambiar={setPlancha} min={150} max={300} paso={10} />
      </Estado>
      <Estado nombre="Encima" className="w-full">
        <Bloque etiqueta="Bloque encima" valor={64} unidad="%" forzar="encima" min={0} max={100} alCambiar={() => {}} />
      </Estado>
      <Estado nombre="Presionado" className="w-full">
        <Bloque etiqueta="Bloque presionado" valor={64} unidad="%" forzar="presionado" min={0} max={100} alCambiar={() => {}} />
      </Estado>
      <Estado nombre="Deshabilitado" className="w-full md:col-span-2">
        <Bloque etiqueta="Fritura apagada" valor={40} unidad="%" deshabilitado min={0} max={100} alCambiar={() => {}} />
      </Estado>
    </Tarjeta>
  )
}

function Diales({ i }: { i: number }) {
  const [clima, setClima] = useState(24)
  return (
    <Tarjeta i={i} className="flex flex-wrap items-start justify-around gap-x-10 gap-y-10 p-6 sm:p-10">
      <Estado nombre="Salón: de 16 a 30 °C" className="items-center gap-5">
        <Dial etiqueta="Temperatura del salón" valor={clima} alCambiar={setClima} min={16} max={30} unidad="°C" texto={`${clima} grados`} />
      </Estado>
      <div className="flex flex-wrap items-start gap-x-10 gap-y-8">
        <Estado nombre="Encima" className="items-center gap-5">
          <Dial etiqueta="Dial encima" valor={21} alCambiar={() => {}} min={16} max={30} tamano={156} forzar="encima" botones={false} />
        </Estado>
        <Estado nombre="Presionado" className="items-center gap-5">
          <Dial etiqueta="Dial presionado" valor={21} alCambiar={() => {}} min={16} max={30} tamano={156} forzar="presionado" botones={false} />
        </Estado>
        <Estado nombre="Deshabilitado" className="items-center gap-5">
          <Dial etiqueta="Dial deshabilitado" valor={21} alCambiar={() => {}} min={16} max={30} tamano={156} deshabilitado botones={false} />
        </Estado>
      </div>
    </Tarjeta>
  )
}

function Progresos({ i }: { i: number }) {
  const [hechas, setHechas] = useState(38)
  return (
    <Tarjeta i={i} className="space-y-7 p-6 sm:p-8">
      <Estado nombre="Con meta: comandas del turno" className="w-full">
        <div className="w-full">
          <div className="mb-1 flex items-baseline justify-between gap-4">
            <span className="a-etiqueta">Comandas despachadas</span>
            <span className="text-[0.9375rem] font-medium tabular-nums">{hechas} de 50</span>
          </div>
          <Progreso etiqueta="Comandas despachadas" valor={hechas} max={60} meta={50} rotuloMeta="Meta 50" texto={`${hechas} de 50 comandas`} />
        </div>
      </Estado>
      <div className="flex flex-wrap items-center gap-3">
        <Boton talla="chico" tono="secundario" onClick={() => setHechas((h) => Math.max(0, h - 6))}>
          6 menos
        </Boton>
        <Boton talla="chico" tono="secundario" onClick={() => setHechas((h) => Math.min(60, h + 6))}>
          6 más
        </Boton>
      </div>
      <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2">
        <Estado nombre="Meta lograda" className="w-full">
          <Progreso className="w-full" etiqueta="Propinas del día" valor={52} max={60} meta={50} rotuloMeta="Meta 50" texto="52 de 50" />
        </Estado>
        <Estado nombre="Sin meta" className="w-full">
          <Progreso className="w-full" etiqueta="Cuenta pagada" valor={65} texto="65 por ciento" />
        </Estado>
        <Estado nombre="Cargando: no se sabe cuánto falta" className="w-full">
          <Progreso className="w-full" etiqueta="Sincronizando el corte" cargando />
        </Estado>
        <Estado nombre="Vacía" className="w-full">
          <Progreso className="w-full" etiqueta="Mesa sin pedido" valor={0} texto="0 por ciento" />
        </Estado>
      </div>
    </Tarjeta>
  )
}

function Tiempos({ i }: { i: number }) {
  const [hora, setHora] = useState(20 * 60 + 15)
  return (
    <Tarjeta i={i} className="space-y-7 p-6 sm:p-8">
      <div>
        <p className="a-etiqueta">Reservación a las</p>
        {/* Sin región viva: la línea de tiempo ya dice la hora al moverse (aria-valuetext); aquí se anunciaría dos veces. */}
        <p className="a-cifra mt-1 text-[3rem]">{horaTexto(hora)}</p>
      </div>
      <Estado nombre="De 12:00 a 24:00, a cuartos de hora: arrastra la regla" className="w-full">
        <LineaTiempo etiqueta="Hora de la reservación" valor={hora} alCambiar={setHora} />
      </Estado>
      <div className="grid gap-x-8 gap-y-6 sm:grid-cols-3">
        <Estado nombre="Encima" className="w-full">
          <LineaTiempo etiqueta="Línea encima" valor={19 * 60 + 30} forzar="encima" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Arrastrando" className="w-full">
          <LineaTiempo etiqueta="Línea presionada" valor={19 * 60 + 30} forzar="presionado" alCambiar={() => {}} />
        </Estado>
        <Estado nombre="Deshabilitada" className="w-full">
          <LineaTiempo etiqueta="Línea deshabilitada" valor={19 * 60 + 30} deshabilitado alCambiar={() => {}} />
        </Estado>
      </div>
    </Tarjeta>
  )
}

const dias = (iso: string, n: number) => {
  const [a, m, d] = iso.split('-').map(Number)
  return aIso(new Date(a, m - 1, d + n))
}

function Fechas({ i }: { i: number }) {
  const hoy = aIso(new Date())
  const [fecha, setFecha] = useState(dias(hoy, 6))
  return (
    <Tarjeta i={i} className="grid gap-x-12 gap-y-8 p-6 sm:p-8 md:grid-cols-[22rem_minmax(0,1fr)]">
      <Calendario etiqueta="Fecha de la reservación" valor={fecha} alCambiar={setFecha} hoy={hoy} min={hoy} />
      <div className="space-y-6">
        <div>
          <p className="a-etiqueta">Fecha elegida</p>
          <p className="mt-1 text-[1.75rem] leading-tight font-light tracking-[-0.03em]" aria-live="polite">
            {fechaLarga(fecha)}
          </p>
        </div>
        <Estado nombre="Estados de un día: normal, hoy, encima, presionado, deshabilitado, de otro mes" className="w-full max-w-sm">
          <div aria-hidden className="a-calendario-fila w-full">
            <span className="a-calendario-dia">12</span>
            <span className="a-calendario-dia" data-hoy="">
              13
            </span>
            <span className="a-calendario-dia" data-forzar="encima">
              14
            </span>
            <span className="a-calendario-dia" data-forzar="presionado">
              15
            </span>
            <span className="a-calendario-dia" aria-disabled="true">
              16
            </span>
            <span className="a-calendario-dia" data-ajeno="">
              1
            </span>
          </div>
        </Estado>
        <p className="a-etiqueta max-w-[44ch] text-pretty">
          Con teclado es una rejilla de fechas: flechas de día en día y de semana en semana, Inicio y Fin para el lunes y el domingo, Re Pág y Av Pág cambian de mes (con Mayús, de año). Enter o Espacio eligen. Los días anteriores a hoy están deshabilitados.
        </p>
      </div>
    </Tarjeta>
  )
}

function Teclados({ i }: { i: number }) {
  const [escrito, setEscrito] = useState('500')
  const total = 386.5
  const recibido = Number(escrito || 0)
  // Lo escrito, con separador de miles en la parte entera (los centavos se dejan como se van tecleando).
  const [entero, decimal] = escrito.split('.')
  const escritoTexto = `${new Intl.NumberFormat('es-MX').format(Number(entero || 0))}${decimal !== undefined ? `.${decimal}` : ''}`
  return (
    <Tarjeta i={i} className="grid items-center gap-x-12 gap-y-8 p-6 sm:p-8 md:grid-cols-[minmax(0,1fr)_20rem]">
      <div>
        <p className="a-etiqueta">Recibido</p>
        <p className="a-cifra mt-1 text-[3.5rem]">
          <span className="mr-[0.08em] align-top text-[0.42em] font-normal text-suave">$</span>
          {escritoTexto}
        </p>
        {/* Lo que el cajero necesita oír a cada tecla: cuánto falta o cuánto hay que dar de cambio. */}
        <p className="a-etiqueta mt-4" aria-live="polite" aria-atomic="true">
          Cuenta de {mxn(total)}.{' '}
          <span className={cx('font-medium tabular-nums', recibido >= total ? 'text-bien' : 'text-alerta')}>{recibido >= total ? `Cambio ${mxn(recibido - total)}` : `Faltan ${mxn(total - recibido)}`}</span>
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          {[400, 500, 1000].map((b) => (
            <Boton key={b} tono="secundario" talla="chico" onClick={() => setEscrito(String(b))}>
              {mxn0(b)}
            </Boton>
          ))}
          <Boton tono="fantasma" talla="chico" onClick={() => setEscrito('')}>
            Limpiar
          </Boton>
        </div>
      </div>
      <div>
        <Teclado etiqueta="Monto recibido" alPulsar={(t) => setEscrito((e) => teclear(e, t))} />
        <div aria-hidden className="mt-5 grid grid-cols-4 gap-2">
          <Estado nombre="Normal" className="w-full">
            <span className="a-tecla w-full">5</span>
          </Estado>
          <Estado nombre="Encima" className="w-full">
            <span className="a-tecla w-full" data-forzar="encima">
              5
            </span>
          </Estado>
          <Estado nombre="Presionado" className="w-full">
            <span className="a-tecla w-full" data-forzar="presionado">
              5
            </span>
          </Estado>
          <Estado nombre="Deshabilitado" className="w-full">
            <button type="button" tabIndex={-1} disabled className="a-tecla w-full">
              5
            </button>
          </Estado>
        </div>
      </div>
    </Tarjeta>
  )
}

// ─── Cifras rápidas con «Otra», y repartir ──────────────────────────────────

const RAPIDAS = [0, 10, 15, 20].map((p) => ({ value: String(p), label: p === 0 ? 'Sin propina' : `${p} %` }))
const CONSUMO = 1840

function Cifras({ i }: { i: number }) {
  const [p, setP] = useState<{ modo: string; valor: number }>({ modo: 'pct', valor: 15 })
  const rapida = p.modo === 'pct' && RAPIDAS.some((o) => Number(o.value) === p.valor) ? String(p.valor) : 'otra'
  const monto = p.modo === 'pct' ? Math.round(CONSUMO * p.valor) / 100 : p.valor
  const texto = p.modo === 'pct' ? `${p.valor} %` : mxn0(p.valor)
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <div className="flex items-baseline justify-between gap-3">
        <p className="a-etiqueta">Propina de una cuenta de {mxn(CONSUMO)}</p>
        <p className="font-medium tabular-nums">{mxn(monto)}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Segmentado etiqueta="Propina rápida" opciones={RAPIDAS} valor={rapida} alCambiar={(v) => setP({ modo: 'pct', valor: Number(v) })} />
        <OtraCifra
          titulo="Otra propina"
          nota={`Consumo ${mxn(CONSUMO)}`}
          modos={[
            { id: 'pct', nombre: 'Porcentaje', unidad: 'porcentaje', tope: 100, pasado: 'Hasta 100 %', equivale: (v) => mxn((CONSUMO * v) / 100), teclado: 'Porcentaje de propina' },
            { id: 'monto', nombre: 'Monto', unidad: 'pesos', tope: CONSUMO, pasado: 'Más que el consumo', equivale: (v) => `${Math.round((v / CONSUMO) * 1000) / 10} %`, teclado: 'Monto de propina' },
          ]}
          actual={p}
          propia={rapida === 'otra'}
          etiqueta={rapida === 'otra' ? texto : 'Otra'}
          nombre={rapida === 'otra' ? `Propina propia: ${texto}. Cambiarla` : 'Otra propina'}
          accion="Usar esta propina"
          alUsar={(modo, valor) => setP({ modo, valor })}
        />
      </div>
      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Estado nombre="Con una cifra propia">
          <span className="a-menu-boton a-otra-cifra pointer-events-none" data-talla="chico" data-propia="">
            $250
          </span>
        </Estado>
      </div>
    </Tarjeta>
  )
}

function Repartos({ i }: { i: number }) {
  const [cocina, setCocina] = useState(30)
  return (
    <Tarjeta i={i} className="grid gap-x-12 gap-y-8 p-6 sm:p-8 md:grid-cols-2">
      <div>
        <p className="a-etiqueta">Propina del turno: {mxn(5212.5)}</p>
        <Repartir className="mt-3" valor={cocina} alCambiar={setCocina} total={5212.5} izquierda="Cocina" derecha="Piso" etiqueta="Parte de la propina para cocina" />
      </div>
      <Estado nombre="Presionada">
        <Repartir className="w-full" valor={45} alCambiar={() => {}} total={5212.5} izquierda="Cocina" derecha="Piso" etiqueta="Repartir presionado" forzar="presionado" />
      </Estado>
    </Tarjeta>
  )
}

// ─── Botones: la matriz de estados ──────────────────────────────────────────

const TONOS = [
  { tono: 'primario', nombre: 'Primario', texto: 'Cobrar mesa', icono: ArrowRight01Icon },
  { tono: 'acento', nombre: 'Acento', texto: 'Agregar', antes: Add01Icon },
  { tono: 'secundario', nombre: 'Secundario', texto: 'Dividir' },
  { tono: 'fantasma', nombre: 'Fantasma', texto: 'Cancelar' },
] as const

function MatrizBotones({ i }: { i: number }) {
  return (
    <Tarjeta i={i} className="space-y-6 p-6 sm:p-8">
      {TONOS.map((t) => {
        const props = { tono: t.tono, icono: 'icono' in t ? t.icono : undefined, antes: 'antes' in t ? t.antes : undefined }
        return (
          <div key={t.tono} className="grid gap-y-3">
            <p className="a-etiqueta">{t.nombre}</p>
            <div className="flex flex-wrap items-end gap-x-5 gap-y-5">
              <Estado nombre="Normal">
                <Boton {...props}>{t.texto}</Boton>
              </Estado>
              <Estado nombre="Encima">
                <Boton {...props} forzar="encima">
                  {t.texto}
                </Boton>
              </Estado>
              <Estado nombre="Presionado">
                <Boton {...props} forzar="presionado">
                  {t.texto}
                </Boton>
              </Estado>
              <Estado nombre="Cargando">
                <Boton {...props} cargando>
                  {t.texto}
                </Boton>
              </Estado>
              <Estado nombre="Deshabilitado">
                <Boton {...props} disabled>
                  {t.texto}
                </Boton>
              </Estado>
            </div>
          </div>
        )
      })}
    </Tarjeta>
  )
}

// ─── Las secciones ──────────────────────────────────────────────────────────

export function PiezasControles({ i }: { i: number }) {
  const [vista, setVista] = useState<(typeof VISTAS)[number]['value']>('semana')
  const [zona, setZona] = useState<(typeof ICONOS)[number]['value']>('mesas')
  const [vivo, setVivo] = useState<'vivo' | 'quieto'>('vivo')
  const [guardado, setGuardado] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const guardar = () => {
    setGuardando(true)
    window.setTimeout(() => setGuardando(false), 1600)
  }
  return (
    <>
      <Seccion
        i={i}
        titulo="Estados"
        nota="Sin ficha ni punto. Cinco maneras de decir cómo va algo, que se eligen en el panel (Estados y avisos); aquí se ven todas. La palabra siempre está: el estado nunca es sólo color."
      >
        <Tarjeta i={i + 1} className="divide-y divide-raya px-6 py-2 sm:px-8">
          {ESTILOS.map((e) => (
            <div key={e.estilo} className="grid gap-x-8 gap-y-3 py-5 md:grid-cols-[11rem_1fr] md:items-center">
              <div>
                <p className="text-[0.9375rem] font-medium">{e.nombre}</p>
                <p className="a-etiqueta mt-0.5 text-pretty">{e.nota}</p>
              </div>
              {e.estilo === 'canto' ? (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {MUESTRAS.map((m) => (
                    <div key={m.texto} className="a-cristal rounded-ficha p-3.5" data-talla="ficha">
                      <p className="a-etiqueta">{m.de}</p>
                      <p className="mt-2">
                        <EstadoTono tono={m.tono} vivo={m.vivo} estilo="canto">
                          {m.texto}
                        </EstadoTono>
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                  {MUESTRAS.map((m) => (
                    <EstadoTono key={m.texto} tono={m.tono} vivo={m.vivo} estilo={e.estilo}>
                      {m.texto}
                    </EstadoTono>
                  ))}
                  <Comparacion cambio={0.124} contra="ayer" estilo={e.estilo} />
                  <Comparacion cambio={-0.031} estilo={e.estilo} />
                </div>
              )}
            </div>
          ))}
        </Tarjeta>
      </Seccion>

      <Seccion i={i + 2} titulo="Píldoras" nota="Lo que queda en cápsula es contexto con material (hundida, cristal, acento, sólida), nunca un estado: no llevan punto ni color de alerta.">
        <Tarjeta i={i + 3} className="space-y-6 p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <Pildora>Neutra</Pildora>
            <Pildora tono="cristal">Cristal</Pildora>
            <Pildora tono="acento">Acento</Pildora>
            <Pildora tono="solido">Sólida</Pildora>
            <Pildora tono="cristal" talla="grande" icono={ChefHatIcon}>
              Cocina
            </Pildora>
          </div>
        </Tarjeta>
      </Seccion>

      <Seccion i={i + 4} titulo="Botones" nota="Cápsulas con volumen: luz arriba, sombra teñida abajo. Encima se levantan un pixel; al presionar se hunden, se encogen y la sombra pasa adentro. Cargando conserva su ancho. Deshabilitado se aplana pero se lee.">
        <MatrizBotones i={i + 5} />
        <Tarjeta i={i + 6} className="mt-4 space-y-7 p-6 sm:p-8">
          <div className="flex flex-wrap items-end gap-x-5 gap-y-6">
            <Estado nombre="Chico">
              <Boton talla="chico" tono="secundario" icono={ArrowRight01Icon}>
                Ver detalle
              </Boton>
            </Estado>
            <Estado nombre="Chico, cargando">
              <Boton talla="chico" tono="secundario" icono={ArrowRight01Icon} cargando>
                Ver detalle
              </Boton>
            </Estado>
            <Estado nombre="Cambia al presionar">
              <Boton tono={guardado ? 'secundario' : 'primario'} antes={guardado ? Tick02Icon : undefined} onClick={() => setGuardado((g) => !g)}>
                {guardado ? 'Propina guardada' : 'Guardar propina'}
              </Boton>
            </Estado>
            <Estado nombre="Carga de verdad (1.6 s)">
              <Boton tono="acento" cargando={guardando} onClick={guardar}>
                Enviar a cocina
              </Boton>
            </Estado>
            <Estado nombre="Redondo">
              <span className="flex gap-2.5">
                <button type="button" className="a-redondo" aria-label="Agregar">
                  <Ico icon={Add01Icon} size={18} />
                </button>
                <button type="button" className="a-redondo" data-tono="tinta" aria-label="Siguiente">
                  <Ico icon={ArrowRight01Icon} size={18} />
                </button>
                <button type="button" className="a-redondo" aria-label="Agregar, deshabilitado" disabled>
                  <Ico icon={Add01Icon} size={18} />
                </button>
              </span>
            </Estado>
          </div>
        </Tarjeta>
      </Seccion>

      <Seccion
        i={i + 7}
        titulo="Botón líquido"
        nota="Vidrio WebGL2 sin tarjeta detrás: refracta la malla del fondo. Vivo vuelve a mirar la página en cada cuadro (es lo caro: quieto toma una sola foto, y el vidrio se apaga con el modo de ahorro). Se hincha al pasar y se hunde al presionar."
      >
        <Suelta i={i + 8} className="flex flex-wrap items-center gap-x-5 gap-y-6 py-4">
          <Estado nombre={vivo === 'vivo' ? 'Vivo' : 'Quieto'}>
            <BotonLiquido key={vivo} vivo={vivo === 'vivo'} icono={ArrowRight01Icon}>
              Enviar a cocina
            </BotonLiquido>
          </Estado>
          <Estado nombre="Sólo texto">
            <BotonLiquido key={vivo} vivo={vivo === 'vivo'}>
              Abrir mesa
            </BotonLiquido>
          </Estado>
          <Estado nombre="Presionado">
            <BotonLiquido key={vivo} vivo={vivo === 'vivo'} forzar="presionado">
              Abrir mesa
            </BotonLiquido>
          </Estado>
          <Estado nombre="Cargando">
            <BotonLiquido key={vivo} vivo={vivo === 'vivo'} cargando>
              Abrir mesa
            </BotonLiquido>
          </Estado>
          <Estado nombre="Deshabilitado">
            <BotonLiquido key={vivo} vivo={vivo === 'vivo'} disabled>
              Sin conexión
            </BotonLiquido>
          </Estado>
          <Segmentado
            className="ml-auto"
            etiqueta="Cómo mira el vidrio"
            talla="md"
            opciones={[
              { value: 'vivo', label: 'Vivo' },
              { value: 'quieto', label: 'Quieto' },
            ]}
            valor={vivo}
            alCambiar={setVivo}
          />
        </Suelta>
      </Seccion>

      <Seccion i={i + 9} titulo="Control segmentado" nota="La selección viaja como una lente de vidrio que dobla y agranda las opciones por las que pasa. Flechas del teclado para moverla.">
        <Tarjeta i={i + 10} className="flex flex-wrap items-end gap-x-8 gap-y-6 p-6 sm:p-8">
          <Estado nombre="Grande">
            <Segmentado etiqueta="Periodo" opciones={VISTAS} valor={vista} alCambiar={setVista} />
          </Estado>
          <Estado nombre="Mediano, con íconos">
            <Segmentado etiqueta="Zona" opciones={ICONOS} valor={zona} alCambiar={setZona} talla="md" />
          </Estado>
          <Estado nombre="Chico">
            <Segmentado etiqueta="Periodo, chico" opciones={VISTAS} valor={vista} alCambiar={setVista} talla="sm" />
          </Estado>
          <Estado nombre="Deshabilitado">
            <Segmentado etiqueta="Periodo, deshabilitado" opciones={VISTAS} valor="semana" alCambiar={() => {}} talla="md" deshabilitado />
          </Estado>
        </Tarjeta>
      </Seccion>

      <Seccion i={i + 11} titulo="Contador" nota="Menos, número y más dentro de un carril hundido; las teclas sobresalen y se hunden. El número rueda al cambiar. Cargando congela las teclas y deja un indicador en lugar del número.">
        <Contadores i={i + 12} />
      </Seccion>

      <Seccion i={i + 13} titulo="Interruptor" nota="Un perno que sobresale de un carril hundido. Al presionar se estira hacia donde va a caer y llega con resorte. Tocar el texto de la fila también lo mueve.">
        <Interruptores i={i + 14} />
      </Seccion>

      <Seccion i={i + 15} titulo="Deslizador de barras" nota="De horno: cada valor es una barra. Las de abajo del valor se encienden y la del valor crece y toma el acento; al arrastrar se ensancha. Se arrastra o se toca en cualquier punto.">
        <Deslizadores i={i + 16} />
      </Seccion>

      <Seccion i={i + 18} titulo="Deslizador de bloque" nota="Un bloque grande que se llena hasta el valor con la cifra adentro. La cifra va dos veces y la capa de arriba se recorta con clip-path: cada letra cambia de color justo donde pasa el borde, y nada se redimensiona.">
        <Bloques i={i + 19} />
      </Seccion>

      <Seccion i={i + 20} titulo="Perilla" nota="Un disco de aluminio con canto moleteado y muesca, rodeado de un anillo que se enciende hasta el valor. Dos anillos: de marcas, con visor hundido, o de puntos, con la cifra en matriz sobre el disco.">
        <Perillas i={i + 21} />
      </Seccion>

      <Seccion i={i + 22} titulo="Dial de temperatura" nota="Un anillo de marcas finas con un brillo que sigue al valor. El brillo es un degradado que gira (transform), no un filtro; se apaga con «brillo: no» y en calma se queda quieto. Los botones de abajo son para el dedo.">
        <Diales i={i + 23} />
      </Seccion>

      <Seccion i={i + 24} titulo="Barra de progreso" nota="Un carril hundido, el avance y un punto en la punta. Con meta lleva su marca, que se enciende al alcanzarla. Sin valor es indeterminada; en calma se queda quieta.">
        <Progresos i={i + 25} />
      </Seccion>

      <Seccion i={i + 26} titulo="Línea de tiempo" nota="Una regla de horas que se arrastra bajo una aguja fija y cae en cuartos de hora al soltar. Es un slider: flechas de 15 en 15 minutos, Re Pág y Av Pág de hora en hora.">
        <Tiempos i={i + 27} />
      </Seccion>

      <PiezaReglaSinFin i={i + 28} />

      <PiezaRelojRuleta i={i + 30} />

      <Seccion i={i + 28} titulo="Selector de fecha" nota="El mes en rejilla de seis semanas, la fecha elegida en una píldora que viaja con resorte y flechas para cambiar de mes. Se maneja entero con teclado.">
        <Fechas i={i + 29} />
      </Seccion>

      <Seccion i={i + 30} titulo="Teclado de cobro" nota="Teclas grandes con canto, que se hunden dos pixeles. Con el foco dentro también escucha los números del teclado físico.">
        <Teclados i={i + 31} />
      </Seccion>

      <Seccion i={i + 32} titulo="Otra cifra" nota="Las de siempre en el segmentado y «Otra» para una propia: el botón se vuelve una tarjeta (menú líquido) con el modo, la cifra que se teclea, lo que equivale y «Usar». Ya elegida, el botón lleva la cifra con el filo de tinta. La usan la propina de Cobrar y el fondo de caja del Corte.">
        <Cifras i={i + 33} />
      </Seccion>

      <Seccion i={i + 34} titulo="Repartir" nota="Un monto entero en una barra, partido donde está la perilla: a la izquierda con el color de su sección, a la derecha el cristal hundido, cada parte con su porcentaje y su monto. Una raya marca hasta dónde se puede. Es un rango de verdad: flechas, Inicio y Fin. La usa la propina para cocina del Corte.">
        <Repartos i={i + 35} />
      </Seccion>
    </>
  )
}
