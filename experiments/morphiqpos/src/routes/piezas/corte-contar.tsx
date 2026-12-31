import { cuantasSon, type Anotado } from '~/data/billetes'
import { cuadra, nombreDe, type Denominacion } from '~/data/caja'
import { altoDe, huecoDe, NIVEL, type Pista, type PropinaDe } from '~/data/cierre'
import { enDinero, mxn } from '~/data/restaurante'
import { enEsteAparato } from '~/site/en-este-aparato'
import type { useGesto } from '~/site/sesion'
import { verVenta } from '~/site/tickets'
import { Boton } from '~/ui/controles'
import { EnDuda } from '~/ui/en-duda'
import { Teclado } from '~/ui/entradas'
import { Estado, type TonoEstado } from '~/ui/estado'
import { Cajon, Gaveta, type SeVe } from '~/ui/gaveta'
import { Tecleada, vistoDe } from '~/ui/tecleada'

import type { ElConteo } from './corte-conteo'

/** Si en este aparato se cuenta billete por billete, el cajón ya sale abierto. */
const gaveta = enEsteAparato('morphiqpos-corte-gaveta', (v) => v === true)
/** Desde qué parte de lo que debe haber se compara: antes, todavía se está contando. */
const CERCA = 0.1
/** Lo más alto que llega un montón. */
const TOPE = 0.92

/** Lo que dice la diferencia: cuadra, faltan o sobran (o que falta contar). */
function estadoDe(c: ElConteo): { tono: TonoEstado; texto: string } {
  if (c.sinContar) return { tono: 'neutro', texto: 'Sin contar' }
  if (!c.visto) return { tono: 'neutro', texto: 'Contando' }
  if (cuadra(c.diferencia)) return { tono: 'bien', texto: c.diferencia === 0 ? 'Cuadra al centavo' : 'Cuadra' }
  if (c.diferencia < 0) return { tono: c.diferencia < -50 ? 'mal' : 'alerta', texto: `Faltan ${mxn(-c.diferencia)}` }
  return { tono: 'alerta', texto: `Sobran ${mxn(c.diferencia)}` }
}
const enTexto = (n: number) => n.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

/** Cuando ya se puede comparar, los montones suben a la raya: si cuadra quedan parejos; si no, se queda el hueco o asoma lo que sobra. */
function comparar(c: ElConteo, esperado: number): { raya?: { nivel: number; cuadra: boolean }; seVe: (d: Denominacion, n: number) => SeVe } {
  const compara = c.manda === 'piezas' && c.visto && !c.sinContar && (c.primero !== null || Math.abs(c.diferencia) <= Math.max(50, esperado * CERCA))
  if (!compara) return { seVe: (_, n) => ({ alto: altoDe(n) }) }
  const h = huecoDe(c.diferencia, esperado)
  const seVe = (d: Denominacion, n: number): SeVe => {
    if (h?.valor !== d.valor) return { alto: n ? NIVEL : 0 }
    const alto = h.falta ? h.alto : Math.min(h.alto, TOPE - NIVEL)
    return { alto: h.falta ? NIVEL - alto : NIVEL + alto, hueco: { falta: h.falta, alto, desde: h.falta ? NIVEL - alto : NIVEL } }
  }
  return { raya: { nivel: NIVEL, cuadra: cuadra(c.diferencia) }, seVe }
}

/** Lo que se sabe por lo anotado al cobrar, y lo que no: el fondo y lo que se movió sin decir con qué billetes. */
function LoAnotado({ de, esperado }: { de: Anotado; esperado: number }) {
  const sinSaber = Math.round((esperado - de.vale) * 100) / 100
  return (
    <p className="co-anotado">
      Abajo de cada montón, {de.movidas ? 'lo que entró y lo que salió, anotado' : 'lo anotado'}{de.cobros > 0 && ` en ${de.cobros === 1 ? 'un cobro' : `${de.cobros} cobros`}`}: {enDinero(de.vale)} de {enDinero(esperado)}.
      {!cuadra(sinSaber) && ' Lo demás es el fondo y lo que se cobró o salió sin anotar.'}
    </p>
  )
}

/** «¿Cuánto contaste?»: la cifra de un jalón o, al jalar la gaveta, montón por montón. */
export function Contar({ c, esperado, pistas, anotado, gesto, alEntregar }: { c: ElConteo; esperado: number; pistas: readonly Pista[]; anotado: Anotado | null; /** En qué va decir lo contado. Sólo con el motor. */ gesto?: ReturnType<typeof useGesto>; alEntregar: (p: PropinaDe) => void }) {
  const abierta = gaveta.usa()
  const estado = estadoDe(c)
  const son = cuantasSon(c.piezas)
  const deLaGaveta = c.elegida !== null
  return (
    <div className="co">
      <div className="co-cuanto">
        <h2>¿Cuánto contaste?</h2>
        <button type="button" className="co-total" aria-pressed={!deLaGaveta} aria-label={`Escribir el total. ${c.sinContar ? 'Sin contar' : `Contado ${mxn(c.contado)}`}`} onClick={() => c.elegir(null)}>
          <Tecleada texto={c.manda === 'total' ? (c.total ? vistoDe(c.total) : '0') : enTexto(c.contado)} apagada={c.sinContar} className="co-cifra" />
        </button>
        <p aria-live="polite">
          <Estado key={estado.texto} tono={estado.tono} talla="grande" className="a-brinca">
            {estado.texto}
          </Estado>
        </p>
        {/* Lo que debe haber, sólo a quien puede verlo; y si algo salió después de contar, ya va descontado. */}
        <p className="a-etiqueta co-debe">
          {c.visto && (
            <>
              Debe haber <strong>{mxn(esperado)}</strong>
            </>
          )}
          {!c.sinContar && c.salio !== 0 && ` · después de contar ${c.salio < 0 ? 'salieron' : 'entraron'} ${mxn(Math.abs(c.salio))}`}
        </p>
      </div>
      <Gaveta
        abierta={abierta}
        alAbrir={(v) => {
          gaveta.guarda(() => v)
          c.elegir(null)
        }}
        resumen={son > 0 && `${son} ${son === 1 ? 'pieza' : 'piezas'} · ${enDinero(c.enPiezas)}`}
      >
        <Cajon etiqueta="El cajón, montón por montón" piezas={c.piezas} elegida={c.elegida} alElegir={c.elegir} alSumar={c.sumar} alTeclear={c.pulsar} anotado={c.visto ? anotado?.piezas : undefined} movidas={c.visto ? anotado?.movidas : undefined} {...comparar(c, esperado)} />
        {anotado && c.visto && <LoAnotado de={anotado} esperado={esperado} />}
      </Gaveta>
      <div className="co-teclas">
        <p className="a-etiqueta">{deLaGaveta ? `Cuántas de ${nombreDe({ valor: c.elegida!, tipo: 'billete' })}` : 'El total'}</p>
        <Teclado etiqueta={deLaGaveta ? `Cuántas de ${nombreDe({ valor: c.elegida!, tipo: 'billete' })}` : 'Efectivo contado'} entero={deLaGaveta} alPulsar={c.pulsar} className="a-teclado-chico" />
      </div>
      <div className="co-sigue">
        {c.manda === 'total' && son > 0 && c.enPiezas !== c.contado && (
          <Boton tono="secundario" onClick={c.usarPiezas}>
            Usar los {enDinero(c.enPiezas)} del cajón
          </Boton>
        )}
        {!c.visto && !c.sinContar && gesto?.fase !== 'nose' && (
          <Boton aria-busy={gesto?.fase === 'enviando' || undefined} onClick={c.yaConte}>
            Ya conté
          </Boton>
        )}
        {c.visto && !c.sinContar && (
          <Boton tono="secundario" talla="chico" onClick={c.vaciar}>
            Contar otra vez
          </Boton>
        )}
      </div>
      <EnDuda gesto={gesto} que="No sabemos si se guardó lo que contaste." className="mt-3" />
      {gesto?.fase === 'no' && (
        <p className="a-etiqueta mt-3 text-pretty text-alerta" role="alert">
          No se guardó lo que contaste. {gesto.porque}
        </p>
      )}
      {pistas.length > 0 && (
        <ul className="co-pistas" aria-label="Lo que vale justo la diferencia">
          {pistas.map((p) => (
            <li key={p.id}>
              {p.dice}
              {p.venta && (
                <Boton tono="secundario" talla="chico" onClick={(e) => verVenta(p.venta!, e.currentTarget)}>
                  Verla
                </Boton>
              )}
              {p.propina && (
                <Boton tono="secundario" talla="chico" onClick={() => alEntregar(p.propina!)}>
                  Anotarla
                </Boton>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
