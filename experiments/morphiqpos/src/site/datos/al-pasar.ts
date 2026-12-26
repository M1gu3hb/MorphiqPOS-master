/** Cómo se pone al día la pantalla con cada acción que pasó. Va aparte y no importa nada: los comandos lo llenan al cargar su archivo. */
export const luego = new Map<string, () => unknown>()
/** Cada comando dice cómo se pone al día la pantalla: así también se hace si se supo después de recargar. */
export const alPasar = (accion: string, hacer: () => unknown) => void luego.set(accion, hacer)
