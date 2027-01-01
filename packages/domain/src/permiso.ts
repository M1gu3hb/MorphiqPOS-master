/**
 * Lo que un puesto puede hacer: `libre` (lo hace solo), `con_pin` (lo hace si gerencia lo autoriza con
 * su PIN en ese momento) o `no`. Un puesto que no se conoce no puede nada.
 */
export type Permiso = 'libre' | 'con_pin' | 'no';

/** Los puestos que responden por el negocio: autorizan a los demás y no se piden permiso a sí mismos. */
export const GERENCIA: readonly string[] = ['gerente', 'administrador', 'dueno'];

export function esDeGerencia(rol: string): boolean {
  return GERENCIA.includes(rol);
}

/** Quien trabaja en el piso: abre mesas, toma la orden, reserva. */
export function atiendeElPiso(rol: string): boolean {
  return rol === 'mesero' || rol === 'cajero' || esDeGerencia(rol);
}

/**
 * Quien, al ir con una mesa que no es de nadie, se queda con ella. Sólo el mesero, porque quien la atiende recibe su propina: la caja
 * o la gerencia que la ayudan de paso la dejan como estaba. Si alguien más sí la va a atender, se le pasa (`mesa.pasar`).
 */
export function seQuedaConLaMesa(rol: string): boolean {
  return rol === 'mesero';
}

/** Lo que baja una cuenta: gerencia sola; mesero y caja, con PIN; los demás, no. */
export function conPinDeGerencia(rol: string): Permiso {
  if (esDeGerencia(rol)) return 'libre';
  return atiendeElPiso(rol) ? 'con_pin' : 'no';
}
