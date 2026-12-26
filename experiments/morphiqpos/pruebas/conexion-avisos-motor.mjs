// Lo que el servidor de mentira sabe de Avisos y sonido, con las reglas del de verdad (packages/app/src/avisos): cambia lo que venga y
// deja lo demás, sonido por sonido; la voz que sube un aparato no pisa la que alguien ya eligió, y prender el celular del cliente no la elige.
const DE_FABRICA = {
  llama: { a: 'mesero', sube: 2 },
  cuenta: { a: 'mesero', sube: 5 },
  lista: { a: 'mesero', sube: 5 },
  comanda: { a: 'cocina', sube: 0 },
  acaba: { a: 'gerencia', sube: 0 },
  corte: { a: 'duena', sube: 0 },
}
const NOMBRE = /^[a-z\d]{1,40}$/i
const mal = (mensaje) => Object.assign(new Error(mensaje), { codigo: 'ENTRADA_INVALIDA' })
export function conAvisos(srv) {
  srv.avisos = { reglas: structuredClone(DE_FABRICA), voz: { familia: 'seda', aMano: {}, portal: false }, vozElegida: false }
  srv.temas = {
    ...srv.temas,
    'ajustes-de-avisos': { hace: () => structuredClone(srv.avisos) },
    'fijar-avisos': {
      nombre: 'avisos.fijar_ajustes',
      roles: ['dueno', 'administrador', 'gerente'],
      hace: ({ reglas, voz, soloSiNadieEligio, ...otra }) => {
        if (Object.keys(otra).length || (!reglas && !voz) || [reglas, voz].some((x) => x && !Object.keys(x).length)) throw mal('Di qué cambia.')
        if (Object.values(reglas ?? {}).some((r) => Object.keys(r).some((k) => !['a', 'sube'].includes(k)) || !Number.isInteger(r.sube ?? 0))) throw mal('La regla no va así.')
        const { pon = {}, ...suya } = (soloSiNadieEligio && srv.avisos.vozElegida ? undefined : voz) ?? {}
        const quedan = Object.entries({ ...(suya.aMano ?? srv.avisos.voz.aMano), ...pon }).filter(([, r]) => r !== null)
        if (quedan.flat().some((x) => !NOMBRE.test(x)) || quedan.length > 80) throw mal('Ese sonido no va así.')
        srv.avisos = {
          reglas: { ...srv.avisos.reglas, ...Object.fromEntries(Object.entries(reglas ?? {}).map(([k, r]) => [k, { ...srv.avisos.reglas[k], ...r }])) },
          voz: { ...srv.avisos.voz, ...suya, aMano: Object.fromEntries(quedan) },
          vozElegida: srv.avisos.vozElegida || 'familia' in suya || 'aMano' in suya || Object.keys(pon).length > 0,
        }
        return structuredClone(srv.avisos)
      },
    },
  }
}
