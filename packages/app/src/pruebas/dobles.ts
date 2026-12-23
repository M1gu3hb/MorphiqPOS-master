import { MODULOS, type Ambito, type Modulo } from '@morphiqpos/contracts';

import type {
  EjecucionGuardada,
  FilaAuditoria,
  PerfilDelNegocio,
  RepositorioComandos,
} from '../repositorio.ts';

/**
 * Una base de mentira para probar el envoltorio. Lo que se escribe queda pendiente y sólo se confirma si
 * la transacción termina bien, como en Postgres; que Postgres de verdad lo haga lo prueban los archivos
 * `*.integracion.ts`.
 */
export interface TxFalsa {
  readonly id: number;
}

interface Pregunta {
  readonly sucursalId: string | null;
  readonly tabla: string;
  readonly ids: readonly string[];
}

export class BaseFalsa {
  perfil: PerfilDelNegocio | null = { esRestaurante: true, modulos: new Set(MODULOS) };
  deOtraSucursal: readonly string[] = [];
  /** Errores que lanzará cada transacción al empezar, en orden. */
  erroresAlEmpezar: Error[] = [];
  fallaElContador = false;
  fallaLaAuditoria = false;

  readonly auditoria: FilaAuditoria[] = [];
  readonly preguntas: Pregunta[] = [];
  readonly reintentos: string[] = [];
  transacciones = 0;
  confirmadas = 0;

  readonly #guardadas = new Map<string, EjecucionGuardada>();
  #pendientes: (() => void)[] = [];
  #huellas = new Map<string, string>();

  apagarModulo(modulo: Modulo): void {
    this.perfil = {
      esRestaurante: true,
      modulos: new Set(MODULOS.filter((m) => m !== modulo)),
    };
  }

  readonly conTransaccion = async <T>(fn: (tx: TxFalsa) => Promise<T>): Promise<T> => {
    this.transacciones += 1;
    this.#pendientes = [];
    const error = this.erroresAlEmpezar.shift();
    if (error !== undefined) throw error;
    const salida = await fn({ id: this.transacciones });
    for (const confirmar of this.#pendientes) confirmar();
    this.confirmadas += 1;
    return salida;
  };

  readonly repositorio: RepositorioComandos<TxFalsa> = {
    leerPerfil: async () => this.perfil,
    fueraDeLaSucursal: async (_tx, _organizacionId, sucursalId, tabla, ids) => {
      this.preguntas.push({ sucursalId, tabla, ids });
      return new Set(ids.filter((id) => this.deOtraSucursal.includes(id)));
    },
    reclamarClave: async (_tx, datos) => {
      const llave = llaveDe(datos.organizacionId, datos.comando, datos.idempotencyKey);
      if (this.#guardadas.has(llave)) return 'duplicada';
      this.#huellas.set(llave, datos.huellaEntrada);
      return 'reclamada';
    },
    leerEjecucion: async (_tx, organizacionId, comando, clave) =>
      this.#guardadas.get(llaveDe(organizacionId, comando, clave)) ?? null,
    completarEjecucion: async (_tx, datos) => {
      const llave = llaveDe(datos.organizacionId, datos.comando, datos.idempotencyKey);
      const huellaEntrada = this.#huellas.get(llave) ?? '';
      this.#pendientes.push(() => {
        this.#guardadas.set(llave, { huellaEntrada, respuesta: datos.respuesta });
      });
    },
    registrarReintento: async (_organizacionId, _comando, clave) => {
      if (this.fallaElContador) throw new Error('sin base');
      this.reintentos.push(clave);
    },
    escribirAuditoria: async (tx, fila) => {
      if (this.fallaLaAuditoria) throw new Error('sin base');
      if (tx === null) this.auditoria.push(fila);
      else this.#pendientes.push(() => this.auditoria.push(fila));
    },
  };
}

function llaveDe(organizacionId: string, comando: string, clave: string): string {
  return `${organizacionId}|${comando}|${clave}`;
}

/** La sesión de un cajero en su aparato. Los ids son inventados. */
export function ambitoDeCajero(cambios: Partial<Ambito> = {}): Ambito {
  return {
    organizacionId: '11111111-1111-4111-8111-111111111111',
    sucursalId: '22222222-2222-4222-8222-222222222222',
    terminalId: '33333333-3333-4333-8333-333333333333',
    identidadId: '44444444-4444-4444-8444-444444444444',
    empleoId: '55555555-5555-4555-8555-555555555555',
    rol: 'cajero',
    ...cambios,
  };
}
