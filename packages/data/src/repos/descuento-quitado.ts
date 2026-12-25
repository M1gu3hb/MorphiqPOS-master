import type { DescuentoDeCuenta, DescuentoPuesto } from './cuentas.ts';

/** El descuento que se le quitó solo a una cuenta, y cuándo. Se guarda entero para poder regresarlo. */
export interface DescuentoQuitado {
  readonly descuento: DescuentoPuesto;
  readonly en: Date;
}

/** Como está en la base. El dinero va en texto: un número de JSON pierde centavos en lo muy grande. */
interface Guardado {
  readonly tipo: DescuentoDeCuenta['tipo'];
  readonly valor: string;
  readonly motivo: string;
  readonly pide_id: string;
  readonly autoriza_id: string;
  readonly tope_bp: number | null;
  readonly tope_centavos: string | null;
  readonly en: string;
}

export function porGuardar({ tipo, valor, motivo, pideId, autorizaId, tope }: DescuentoDeCuenta, en: Date) {
  const guardado: Guardado = {
    tipo,
    valor: String(valor),
    motivo,
    pide_id: pideId,
    autoriza_id: autorizaId,
    tope_bp: tope?.topeBp ?? null,
    tope_centavos: tope?.topeCentavos == null ? null : String(tope.topeCentavos),
    en: en.toISOString(),
  };
  return JSON.stringify(guardado);
}

export function comoSeQuito(columna: unknown): DescuentoQuitado | null {
  if (columna === null) return null;
  const { tipo, valor, motivo, pide_id, autoriza_id, tope_bp, tope_centavos, en } = columna as Guardado;
  return {
    descuento: {
      tipo,
      valor: BigInt(valor),
      motivo,
      pideId: pide_id,
      autorizaId: autoriza_id,
      tope:
        tope_bp === null
          ? null
          : { topeBp: tope_bp, topeCentavos: tope_centavos === null ? null : BigInt(tope_centavos) },
      // Ya no lo tiene puesto: no rebaja nada.
      baseCentavos: 0n,
      montoCentavos: 0n,
    },
    en: new Date(en),
  };
}
