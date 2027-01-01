/** @morphiqpos/domain: reglas puras. Aquí no hay base de datos, red ni pantalla; los tipos tampoco los incluyen. */
export * as dinero from './dinero/index.ts';
export * as tiempo from './tiempo/index.ts';
export * as sala from './sala/index.ts';
export * as venta from './venta/index.ts';
export * as cocina from './cocina/index.ts';
export * as caja from './caja/index.ts';
export { pideSuPin, puedeCambiarA, puestosQueDa } from './puestos.ts';
export { GERENCIA, atiendeElPiso, conPinDeGerencia, esDeGerencia, seQuedaConLaMesa, type Permiso } from './permiso.ts';
