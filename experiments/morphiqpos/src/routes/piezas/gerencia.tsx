import { useState } from 'react'

import { MOTIVOS_CANCELAR, MOTIVOS_DESCUENTO } from '~/data/caja'
import { COMANDA_EJEMPLO } from '~/data/menu'
import { mxn } from '~/data/restaurante'
import { topeDe } from '~/data/ventas'
import { useVentaGuardada } from '~/site/venta-guardada'
import { pedirAutorizacion } from '~/ui/autorizar'
import { Boton } from '~/ui/controles'
import { HojaRepartir, consumoPorPersona, type Reparto } from '~/ui/cuenta/repartir'
import { Teclado, teclear } from '~/ui/entradas'
import { Motivos } from '~/ui/motivos'
import { Tarjeta } from '~/ui/tarjeta'
import { Tecleada, vistoDe } from '~/ui/tecleada'

import { Estado, Seccion } from './marco'

// Gerencia y cuenta en la librería (Componentes): lo que la ronda 5 sumó para descuentos, cortesías y
// cancelaciones. Aquí nada toca el turno: la autorización sólo contesta, y el reparto vive en esta muestra.

const PERSONAS = 3

function Autorizar({ i }: { i: number }) {
  const tope = topeDe(useVentaGuardada()).puntosBase / 100
  const [firma, setFirma] = useState<string | null>(null)
  const pedir = async () => {
    const quien = await pedirAutorizacion({ que: 'Descuento de 20 %', detalle: `Mesa 5 · arriba del tope de ${tope} %`, siempre: true })
    setFirma(quien ? `Autorizó ${quien.corto}` : 'Se cerró sin autorizar')
  }
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <p className="a-etiqueta">Lo autoriza gerencia</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Boton tono="secundario" onClick={() => void pedir()}>
          Pedir autorización
        </Boton>
        <p aria-live="polite" className="text-[0.875rem] text-suave">
          {firma ? (
            <span key={firma} className="a-cambia">
              {firma}
            </span>
          ) : (
            'Con el PIN de gerencia: el mismo gesto de la entrada.'
          )}
        </p>
      </div>
    </Tarjeta>
  )
}

function Porques({ i }: { i: number }) {
  const [descuento, setDescuento] = useState<(typeof MOTIVOS_DESCUENTO)[number] | null>('Cliente frecuente')
  const [cancelar, setCancelar] = useState<(typeof MOTIVOS_CANCELAR)[number] | null>(null)
  return (
    <Tarjeta i={i} className="grid gap-7 p-6 sm:p-8">
      <Motivos titulo="Por qué el descuento" opciones={MOTIVOS_DESCUENTO} valor={descuento} alElegir={setDescuento} />
      <Motivos titulo="Por qué se cancela" nota="Sin elegir" opciones={MOTIVOS_CANCELAR} valor={cancelar} alElegir={setCancelar} />
    </Tarjeta>
  )
}

function CifraTecleada({ i }: { i: number }) {
  const [escrito, setEscrito] = useState('1250.5')
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <div className="flex flex-wrap items-start gap-x-12 gap-y-6">
        <div className="flex flex-wrap gap-x-10 gap-y-5">
          <Estado nombre="Con lo tecleado">
            <Tecleada texto={vistoDe(escrito || '0')} apagada={!escrito} />
          </Estado>
          <Estado nombre="Sin escribir">
            <Tecleada texto="0" apagada />
          </Estado>
          <Estado nombre="Un porcentaje">
            <Tecleada texto="15" prefijo="" sufijo="%" />
          </Estado>
        </div>
        <Teclado alPulsar={(t) => setEscrito((e) => teclear(e, t))} etiqueta="Teclado de la cifra de muestra" className="w-full max-w-[16rem]" />
      </div>
    </Tarjeta>
  )
}

function Repartir({ i }: { i: number }) {
  const [abierta, setAbierta] = useState(false)
  const [reparto, setReparto] = useState<Reparto>({})
  const consumos = consumoPorPersona(COMANDA_EJEMPLO, 0, reparto, PERSONAS)
  return (
    <Tarjeta i={i} className="p-6 sm:p-8">
      <p className="a-etiqueta">Cada quien lo suyo · {PERSONAS} personas</p>
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
        <Boton tono="secundario" onClick={() => setAbierta(true)}>
          Repartir platillos
        </Boton>
        <p className="text-[0.875rem] text-suave tabular-nums">{consumos.map((c, k) => `Persona ${k + 1} ${mxn(c)}`).join(' · ')}</p>
      </div>
      <HojaRepartir abierta={abierta} alCerrar={() => setAbierta(false)} lineas={COMANDA_EJEMPLO} previo={0} personas={PERSONAS} reparto={reparto} alRepartir={setReparto} />
    </Tarjeta>
  )
}

export function PiezasGerencia({ i }: { i: number }) {
  return (
    <Seccion
      i={i}
      titulo="Gerencia y cuenta"
      nota="Lo que no decide quien atiende lo firma gerencia con su PIN, y siempre lleva su porqué a un toque. Una cifra que se teclea se lee como va, sin contar desde cero. Una cuenta se reparte tocando qué pidió cada quien."
    >
      <div className="grid gap-4">
        <Autorizar i={i + 1} />
        <Porques i={i + 1} />
        <CifraTecleada i={i + 2} />
        <Repartir i={i + 2} />
      </div>
    </Seccion>
  )
}
