import { FilterHorizontalIcon, SmartPhone01Icon, VolumeHighIcon, VolumeOffIcon } from '@hugeicons/core-free-icons'
import { useRef, useState, type ComponentProps, type ReactNode } from 'react'

import type { Comanda } from '~/data/cocina'
import { colgadas, montones } from '~/data/estacion'
import { MENU } from '~/data/menus'
import { guardarEstaciones, laEstacion, useEstaciones } from '~/site/estaciones'
import { useEnLinea } from '~/site/idavuelta'
import { MOTOR } from '~/site/datos/encendido'
import { direccionDe, ponerMia, useMia, type Modo } from '~/site/mi-estacion'
import { setPersonal, usePrefs } from '~/site/prefs'
import { decir } from '~/sonido/voz'
import { avisar } from '~/ui/aviso'
import { Ico, useMedia } from '~/ui/base'
import { useSeccion } from '~/ui/cambia'
import { Boton, Segmentado } from '~/ui/controles'
import { Deslizador, FilaInterruptor } from '~/ui/entradas'
import { useEstirar } from '~/ui/estirar'
import { Hoja } from '~/ui/hoja'
import { qrEnTrazo } from '~/ui/imagenes-papel'
import { Desplegable, DesplegableBoton, DesplegableCaja, DesplegableTitulo, Menu, MenuBoton, MenuGrupoRadio, MenuLista, MenuRadio } from '~/ui/menus'
import { Suelta } from '~/ui/tarjeta'

import { useToques, useVistas } from './estacion-estado'
import { PapelDeComanda, PapelDeMonton } from './estacion-papel'
import { ElPaseDeHoy } from './estacion-pase'

// UNA ESTACIÓN (P29): sus comandas de papel colgadas del riel y, abajo, el pase donde se junta cada mesa. Se lee de lejos y se
// toca con la mano mojada: el renglón entero es el botón y con un toque el platillo se va al pase.

export type OpcionDeEstacion = { value: string; label: ReactNode; 'aria-label'?: string }
const MODOS: readonly { value: Modo; label: string }[] = [
  { value: 'comanda', label: 'Por comanda' },
  { value: 'platillo', label: 'Por platillo' },
]

/** Lo que se oye en este aparato: si lee las comandas y qué tan fuerte. */
function LaVoz() {
  const cocina = useEstaciones()
  const { volumen } = usePrefs()
  return (
    <Desplegable>
      <DesplegableBoton redondo icono={cocina.lee ? VolumeHighIcon : VolumeOffIcon} aria-label={cocina.lee ? 'Voz y volumen: lee las comandas' : 'Voz y volumen: no las lee'} />
      <DesplegableCaja sobre="edge" align="end" className="et-voz">
        <DesplegableTitulo>En este aparato</DesplegableTitulo>
        <FilaInterruptor titulo="Leer las comandas al llegar" activo={cocina.lee} alCambiar={(lee) => guardarEstaciones({ ...cocina, lee })} />
        {cocina.lee && <FilaInterruptor titulo="Y cuando una se atrasa" activo={cocina.avisa} alCambiar={(avisa) => guardarEstaciones({ ...cocina, avisa })} />}
        <Deslizador etiqueta="Volumen" valor={volumen} paso={5} texto={`${volumen} por ciento`} alCambiar={(v) => setPersonal('volumen', v)} />
        <Boton tono="secundario" talla="chico" antes={VolumeHighIcon} onClick={() => decir(MENU ? `Mesa siete. Dos de ${MENU.pase.tacos.corto.toLowerCase()}.` : 'Mesa siete. Dos de tacos de rib eye.', { ya: true })}>
          Oír
        </Boton>
      </DesplegableCaja>
    </Desplegable>
  )
}

/** Con el motor, un teléfono entra a su estación con un código de un solo uso, y esas rutas todavía no están abiertas. */
const faltaElTelefono = () => avisar({ titulo: 'El teléfono todavía no se conecta', detalle: 'Falta conectarlo al servidor. Mientras, entra con tu PIN en ese aparato.', tono: 'alerta' })
const BotonTelefono = ({ id, ...resto }: { id: string } & ComponentProps<'button'>) => (
  <button type="button" className="a-menu-boton" data-redondo="" aria-label={`Abrir ${laEstacion(id).nombre} en un teléfono`} {...resto}>
    <Ico icon={SmartPhone01Icon} />
  </button>
)
function ConectarTelefono({ id }: { id: string }) {
  const [abierta, setAbierta] = useState(false)
  const { lado, d } = qrEnTrazo(direccionDe(id))
  const { nombre } = laEstacion(id)
  return (
    <>
      <BotonTelefono id={id} aria-haspopup="dialog" onClick={() => setAbierta(true)} />
      <Hoja abierta={abierta} alCerrar={() => setAbierta(false)} titulo={`${nombre} en un teléfono`} nota="Escanéalo con la cámara del teléfono.">
        <svg className="et-qr" viewBox={`0 0 ${lado} ${lado}`} shapeRendering="crispEdges" role="img" aria-label={`Código para abrir ${nombre}`}>
          <path d={d} />
        </svg>
      </Hoja>
    </>
  )
}

/** Con otra estación, o vista de otro modo, éste se va con sus papeles y llega el otro. */
function Riel({ nombre, van, children }: { nombre: string; van: readonly string[]; children: ReactNode }) {
  const riel = useRef<HTMLUListElement>(null)
  useSeccion(riel)
  const estira = useEstirar(riel, van.join(), { entra: false })
  return (
    <ul ref={riel} {...estira} data-cambia="funde" aria-label={`Comandas de ${nombre}`}>
      {children}
    </ul>
  )
}

export function Estacion({ id, cocina, ahora, opciones, compacto, alCambiar }: { id: string; cocina: readonly Comanda[]; ahora: number; opciones: readonly OpcionDeEstacion[]; /** Las estaciones no caben en botones. */ compacto: boolean; alCambiar: (id: string) => void }) {
  const { modo } = useMia()
  const toques = useToques(modo === 'comanda' ? id : undefined)
  const telefono = useMedia('(max-width: 699.98px)')
  const angosto = useMedia('(max-width: 359.98px)')
  const enLinea = useEnLinea()
  const { nombre } = laEstacion(id)
  const papeles = colgadas(cocina, id, toques.quedan)
  const vistas = useVistas(papeles)
  const porPlatillo = modo === 'platillo' ? montones(papeles, id, toques.quedan) : []
  return (
    <div className="ac et" data-modo={modo}>
      <Suelta i={0} className="et-cabeza">
        <h1 tabIndex={-1}>{nombre}</h1>
        {compacto ? (
          <Menu>
            <MenuBoton icono={angosto ? undefined : FilterHorizontalIcon} flecha aria-label={`Estación: ${nombre}`}>
              {nombre}
            </MenuBoton>
            <MenuLista align="start">
              <MenuGrupoRadio value={id} onValueChange={(v) => alCambiar(String(v))}>
                {opciones.map((o) => (
                  <MenuRadio key={o.value} value={o.value} aria-label={o['aria-label']}>
                    <span>{o.label}</span>
                  </MenuRadio>
                ))}
              </MenuGrupoRadio>
            </MenuLista>
          </Menu>
        ) : (
          <Segmentado etiqueta="Estación" talla="md" opciones={opciones} valor={id} alCambiar={alCambiar} />
        )}
        {!enLinea && <p role="status">Sin conexión. Lo que termines se manda al volver.</p>}
        <span className="et-suyo">
          <Segmentado etiqueta="Cómo se ven" talla="md" opciones={telefono ? MODOS.map((m) => ({ ...m, label: m.label.slice(4).replace(/^./, (x) => x.toUpperCase()) })) : MODOS} valor={modo} alCambiar={(m) => ponerMia({ modo: m })} />
          <LaVoz />
          {!telefono && (MOTOR ? <BotonTelefono id={id} onClick={faltaElTelefono} /> : <ConectarTelefono id={id} />)}
        </span>
      </Suelta>
      <Suelta i={1} className="et-riel">
        <i aria-hidden />
        <Riel key={`${id}${modo}`} nombre={nombre} van={modo === 'platillo' ? porPlatillo.map((m) => m.platillo) : papeles.map((c) => c.id)}>
          {modo === 'platillo' ? porPlatillo.map((m) => <PapelDeMonton key={m.platillo} m={m} ahora={ahora} toques={toques} />) : papeles.map((c) => <PapelDeComanda key={c.id} c={c} id={id} nueva={!c.vista && !vistas.has(c.id)} ahora={ahora} toques={toques} />)}
        </Riel>
        {!papeles.length && (
          <p className="et-nada">
            <strong>{nombre} al corriente</strong>
            <span>Lo que manden se cuelga aquí</span>
          </p>
        )}
      </Suelta>
      <Suelta i={2} className="et-abajo">
        <ElPaseDeHoy cocina={cocina} id={id} ahora={ahora} toques={toques} />
      </Suelta>
    </div>
  )
}
