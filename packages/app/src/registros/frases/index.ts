import type { Frases } from '../frase.ts';
import { FRASES_DEL_ALMACEN, FRASES_DEL_CATALOGO } from './almacen.ts';
import { FRASES_DE_CAJA, FRASES_DE_LAS_CAJAS } from './caja.ts';
import { FRASES_DE_CANCELACIONES } from './cancelaciones.ts';
import { FRASES_DE_LA_CARTA } from './carta.ts';
import { FRASES_DE_LA_LISTA, FRASES_DE_RESERVAS, FRASES_DE_TARJETAS } from './clientes.ts';
import { FRASES_DE_LA_DEMOSTRACION } from './demostracion.ts';
import { FRASES_DEL_NEGOCIO, FRASES_DE_PERSONAS } from './negocio.ts';
import { FRASES_DE_VENTA } from './venta.ts';

/** Cómo se cuenta cada acción. La que no esté aquí no sale en Registros. */
export const FRASES: Frases = {
  ...FRASES_DE_VENTA,
  ...FRASES_DE_CANCELACIONES,
  ...FRASES_DE_CAJA,
  ...FRASES_DE_LAS_CAJAS,
  ...FRASES_DEL_ALMACEN,
  ...FRASES_DEL_CATALOGO,
  ...FRASES_DE_LA_CARTA,
  ...FRASES_DE_TARJETAS,
  ...FRASES_DE_LA_LISTA,
  ...FRASES_DE_RESERVAS,
  ...FRASES_DE_PERSONAS,
  ...FRASES_DEL_NEGOCIO,
  ...FRASES_DE_LA_DEMOSTRACION,
};

/** Las que se anotan y a propósito no se cuentan, y por qué. */
export const NO_SE_CUENTAN: Readonly<Record<string, string>> = {
  'cuenta.tarjeta_en_terminal': 'Lo avisa el aparato solo: si pasó se cuenta al cobrar, y si no, al firmarlo.',
  'orden.guardar': 'Todavía no sale a cocina: se cuenta al mandarlo.',
  'cocina.mover': 'Son cientos al día y cada platillo ya dice sus horas en Cocina.',
  'cocina.regresar': 'Igual que mover.',
  'imagenes.apartar': 'Sólo la guarda: se cuenta al ponerla en un platillo o en el negocio.',
  'cocina.enterado': 'No cambia nada: alguien ya lo vio.',
  'mesa.por_limpiar': 'Va junto con cobrar o liberar.',
  'aparato.contar': 'Lo dice el aparato solo, varias veces al día.',
  'fidelidad.leer': 'Sólo lee el código: lo que se hizo con él se cuenta aparte.',
  'fidelidad.pase': 'Va impreso en el ticket.',
  'fidelidad.alta': 'Lo hace el cliente desde su teléfono.',
  'fidelidad.ticket': 'Lo hace el cliente desde su teléfono.',
  'fidelidad.borrar_la_mia': 'Lo hace el cliente desde su teléfono.',
  'publico.telefono_comprobado': 'Lo hace el cliente desde su teléfono.',
  'reservas.libro': 'Sólo lee.',
  'reservas.cuenta_dias': 'Sólo lee.',
  'reservas.avisar': 'Todavía no manda nada: contesta que falta con quién.',
  'reservas.dinero': 'Lo contesta el proveedor: se ve en su reserva.',
  'cuenta.nombrar': 'Pone o quita un nombre, que aquí no se dice.',
  'cuenta.poner_cliente': 'Pone o quita a un cliente, que aquí no se dice.',
  'para_llevar.cambiar': 'Corrige un nombre o un teléfono, que aquí no se dicen.',
  'demostracion.vuelta': 'Lo que hizo se cuenta solo: cada venta deja su renglón, a nombre de quien la atendió.',
  'demostracion.expo_ventas': 'Sólo la usa el guion del negocio de prueba, que escribe aparte el renglón de cada venta.',
};
