import { INSUMOS, PROVEEDORES, type ClaveDeInsumo, type ClaveDeProveedor, type Insumo } from './almacen-inventado.ts';
import { losDias, type Calendario } from './calendario.ts';
import { llaves } from './despensa.ts';
import { POR_ACABARSE } from './negocio-inventado.ts';

/**
 * Qué se compra cada vez que pasa un proveedor. Se decide con lo que se va a gastar de verdad, así el almacén nunca queda en
 * negativo ni se llena de más. Aquí no se toca la base.
 */

export interface RenglonDeCompra {
  readonly insumo: ClaveDeInsumo;
  /** Cuántas presentaciones; o, suelta, cuánto en su unidad. */
  readonly cuantas: number;
  readonly suelta: boolean;
  readonly centavos: number;
}
export interface CompraPlaneada {
  readonly dia: string;
  readonly proveedor: ClaveDeProveedor;
  readonly renglones: readonly RenglonDeCompra[];
}

/** Lo que se compra de más, por si llega más gente. */
const DE_MAS = 1.2;
/** Con cuánto amanece el día de la expo lo que se está acabando: lo de ese día y un poco. */
const LO_DEL_DIA_Y_ALGO = 1.5;
const PESO = 100;
/** Lo que se compra suelto se pide en cantidades que se leen. */
const ESCALON = { g: 50, ml: 50, pieza: 1 } as const;

/** Lo que ha subido, y desde cuántos días antes de la expo. */
const SUBIDAS: Readonly<Partial<Record<ClaveDeInsumo, readonly { readonly desde: number; readonly veces: number }[]>>> = {
  aguacate: [{ desde: 12, veces: 1.08 }, { desde: 5, veces: 1.19 }],
  camaron: [{ desde: 9, veces: 1.06 }],
  limon: [{ desde: 7, veces: 1.12 }],
  jitomate: [{ desde: 8, veces: 0.93 }],
};

const precioDe = (clave: ClaveDeInsumo, hace: number): number => {
  const veces = (SUBIDAS[clave] ?? []).filter(({ desde }) => hace <= desde).at(-1)?.veces ?? 1;
  return INSUMOS[clave].centavos * veces;
};

const enPesos = (centavos: number): number => Math.max(PESO, Math.round(centavos / PESO) * PESO);

export interface LoQueSeGasta {
  (dia: string, insumo: ClaveDeInsumo): number;
}

/** Las compras de todos los días, desde la de antes de abrir. El día de la expo no se compra: se ve lo que hace falta. */
export function planearCompras(calendario: Calendario, gasta: LoQueSeGasta, hasta: string): readonly CompraPlaneada[] {
  const { inicio, para } = calendario;
  const dias = losDias(inicio, hasta);
  const porVisita = new Map<string, RenglonDeCompra[]>();
  for (const clave of llaves(INSUMOS)) {
    const { trae, llevaCuenta }: Insumo = INSUMOS[clave];
    const pasa = (dia: string) =>
      dia === inicio || (dia !== para && (PROVEEDORES[trae].vieneLos as readonly number[]).includes(calendario.deSemana(dia)));
    if (!llevaCuenta) {
      apuntar(porVisita, inicio, trae, renglon(clave, 1, false, calendario.hace(inicio)));
      continue;
    }
    let hay = 0;
    for (const dia of dias) {
      if (pasa(dia)) {
        const compra = loQueFalta(clave, { calendario, gasta, dia, dias, hay, pasa });
        if (compra !== null) {
          apuntar(porVisita, dia, trae, compra);
          hay += compra.suelta ? compra.cuantas : compra.cuantas * INSUMOS[clave].cuanto;
        }
      }
      hay -= gasta(dia, clave);
    }
  }
  return dias.flatMap((dia) =>
    llaves(PROVEEDORES).flatMap((proveedor) => {
      const renglones = porVisita.get(`${dia} ${proveedor}`);
      return renglones === undefined ? [] : [{ dia, proveedor, renglones }];
    }),
  );
}

function apuntar(porVisita: Map<string, RenglonDeCompra[]>, dia: string, proveedor: ClaveDeProveedor, suyo: RenglonDeCompra): void {
  const clave = `${dia} ${proveedor}`;
  porVisita.set(clave, [...(porVisita.get(clave) ?? []), suyo]);
}

function renglon(clave: ClaveDeInsumo, cuantas: number, suelta: boolean, hace: number): RenglonDeCompra {
  const { cuanto } = INSUMOS[clave];
  return { insumo: clave, cuantas, suelta, centavos: enPesos((precioDe(clave, hace) * cuantas) / (suelta ? cuanto : 1)) };
}

interface EnLaVisita {
  readonly calendario: Calendario;
  readonly gasta: LoQueSeGasta;
  readonly dia: string;
  readonly dias: readonly string[];
  readonly hay: number;
  readonly pasa: (dia: string) => boolean;
}

/** Nulo: todavía alcanza hasta la siguiente vez que pase. */
function loQueFalta(clave: ClaveDeInsumo, { calendario, gasta, dia, dias, hay, pasa }: EnLaVisita): RenglonDeCompra | null {
  const { para } = calendario;
  const hace = calendario.hace(dia);
  const siguiente = dias.find((otro) => otro > dia && pasa(otro)) ?? dias.at(-1) ?? dia;
  const entre = (desde: string, hasta: string) =>
    dias.filter((otro) => otro >= desde && otro <= hasta).reduce((suma, otro) => suma + gasta(otro, clave), 0);

  const esLaUltima = dia < para && siguiente >= para;
  if (esLaUltima && (POR_ACABARSE as readonly string[]).includes(clave)) {
    const falta = entre(dia, calendario.dia(1)) + gasta(para, clave) * LO_DEL_DIA_Y_ALGO - hay;
    const escalon = ESCALON[INSUMOS[clave].unidad];
    return falta <= 0 ? null : renglon(clave, Math.ceil(falta / escalon) * escalon, true, hace);
  }
  const necesita = entre(dia, siguiente) * DE_MAS;
  if (hay >= necesita) return null;
  return renglon(clave, Math.ceil((necesita - hay) / INSUMOS[clave].cuanto), false, hace);
}
