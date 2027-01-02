// La carta que se edita en un servidor de mentira, con las reglas del de verdad que aquí importan (packages/app/src/carta). La usan
// conexion-carta.test.mjs y conexion-carta-duena.test.mjs.
export function cartaDeMentira(srv) {
  const c = {
    secciones: [{ id: 's-tacos', nombre: 'Tacos', estacionId: 'e-brasa' }, { id: 's-desayunos', nombre: 'Desayunos', estacionId: 'e-brasa' }, { id: 's-beb', nombre: 'Bebidas', estacionId: 'e-barra' }],
    estaciones: [{ id: 'e-brasa', nombre: 'Parrilla' }, { id: 'e-barra', nombre: 'Barra' }],
    grupos: [{ id: 'g-salsa', nombre: 'Salsa', minimo: 1, maximo: 1, version: 1, opciones: [{ id: 'o-1', nombre: 'Verde', precioCentavos: 0, agotada: false, gasta: [{ insumoId: 'i1', cantidad: '20' }] }, { id: 'o-2', nombre: 'Roja', precioCentavos: 0, agotada: false, gasta: [] }] }],
    platillos: [],
    quitadas: [],
    gruposQuitados: [],
    ops: new Map(),
    serie: 0,
  }
  const pon = (id, nombre, seccionId, precioCentavos, mas = {}) => c.platillos.push({ id, nombre, seccionId, precioCentavos, descripcion: null, estacionId: null, medidas: [], grupoIds: [], seVe: { puntoDeVenta: true, portal: true, paraLlevar: true }, agotado: false, activo: true, version: 1, vende: { tipo: 'pieza' }, ...mas })
  pon('p-ribeye', 'Taco de ribeye', 's-tacos', 9_500, { descripcion: 'Con guacamole', grupoIds: ['g-salsa'] })
  pon('p-pastor', 'Taco al pastor', 's-tacos', 3_800)
  pon('p-hongos', 'Taco de hongos', 's-tacos', 4_200, { seVe: { puntoDeVenta: false, portal: true, paraLlevar: false } })
  pon('p-huevos', 'Huevos al gusto', 's-desayunos', 9_000)
  pon('p-mezcal', 'Mezcal', 's-beb', 12_000, { medidas: [{ id: 'm-1', nombre: 'Copa', precioCentavos: 12_000, recetaPb: 10_000 }, { id: 'm-2', nombre: 'Doble', precioCentavos: 22_000, recetaPb: 20_000 }] })
  pon('p-viejo', 'Taco de temporada', 's-tacos', 5_000, { activo: false })
  const no = (mensaje, regla = 'CATALOGO_INVALIDO', datos) => {
    throw Object.assign(new Error(mensaje), { regla, datos })
  }
  const suSeccion = (id) => c.secciones.find((s) => s.id === id) ?? no('Esa sección ya no está en la carta.')
  const otroNombre = (nombre, menos) => c.secciones.some((s) => s.id !== menos && s.nombre.toLowerCase() === nombre.toLowerCase()) && no(`Ya hay otra sección que se llama ${nombre}.`)
  const de = (id) => c.platillos.find((p) => p.id === id && p.activo) ?? no('Ese platillo ya no está en la carta.')
  const enCarta = (p) => ({ id: p.id, nombre: p.nombre, precioCentavos: p.precioCentavos, agotado: p.agotado, seVe: p.seVe, foto: p.foto ?? null, costoCentavos: p.id === 'p-pastor' ? 1_140 : null, falta: p.id === 'p-pastor' ? null : 'receta', alcanzaPara: p.id === 'p-pastor' ? 14 : null })
  const ficha = (p) => structuredClone({ ...enCarta(p), descripcion: p.descripcion, seccionId: p.seccionId, estacionId: p.estacionId, vende: p.vende, medidas: p.medidas, grupoIds: p.grupoIds, marcas: [], vendidosEnTreintaDias: 0, precioAnterior: null, version: p.version })
  const grupo = (g) => ({ ...g, loUsan: c.platillos.filter((p) => p.activo && p.grupoIds.includes(g.id)).map(({ id, nombre }) => ({ id, nombre })) })
  const GERENCIA = ['dueno', 'administrador', 'gerente']
  const PISO = [...GERENCIA, 'cajero', 'mesero']
  srv.temas = {
    carta: { roles: PISO, hace: ({ donde }) => ({ categorias: c.secciones.map((s) => ({ id: s.id, nombre: s.nombre, platillos: c.platillos.filter((p) => p.activo && p.seccionId === s.id && p.seVe[donde === 'llevar' ? 'paraLlevar' : 'puntoDeVenta']).map((p) => ({ id: p.id, nombre: p.nombre, descripcion: p.descripcion, precioCentavos: p.precioCentavos, agotado: p.agotado, foto: p.foto ?? null, vende: p.vende, medidas: p.medidas, grupos: p.grupoIds.flatMap((id) => c.grupos.find((g) => g.id === id) ?? []).map((g) => ({ ...g, tipo: g.maximo === 1 ? 'unica' : 'multiple', obligatorio: g.minimo > 0 })) })) })).filter((s) => s.platillos.length) }) },
    'carta-para-editar': { roles: GERENCIA, hace: () => structuredClone({ fotos: 'sin', secciones: c.secciones.map((s) => ({ ...s, platillos: c.platillos.filter((p) => p.activo && p.seccionId === s.id).map(enCarta) })), grupos: c.grupos.map(grupo), estaciones: c.estaciones, archivados: c.platillos.filter((p) => !p.activo).map((p) => ({ id: p.id, nombre: p.nombre, seccion: c.secciones.find((s) => s.id === p.seccionId).nombre, precioCentavos: p.precioCentavos })), seccionesQuitadas: c.quitadas.map(({ id, nombre }) => ({ id, nombre })), gruposQuitados: c.gruposQuitados.map(({ id, nombre }) => ({ id, nombre })) }) },
    'guardar-seccion': { nombre: 'carta.guardar_seccion', roles: GERENCIA, hace({ id, nombre, antes }) {
      const era = id && suSeccion(id)
      if (era && antes !== undefined && antes !== era.nombre) no(`Alguien más le cambió el nombre: ahora se llama ${era.nombre}.`, 'CONFLICTO_ESTADO')
      otroNombre(nombre, id)
      if (era) return { ...Object.assign(era, { nombre }) }
      const nueva = { id: `s-${++c.serie}`, nombre, estacionId: 'e-brasa' }
      c.secciones.push(nueva)
      return { ...nueva }
    } },
    'ordenar-secciones': { nombre: 'carta.ordenar_secciones', roles: GERENCIA, hace({ seccionIds, antes }) {
      const son = c.secciones.map((s) => s.id)
      if ([...son].sort().join() !== [...seccionIds].sort().join() || antes.join() !== son.join()) no('Las secciones de la carta cambiaron mientras las acomodabas.', 'CONFLICTO_ESTADO')
      c.secciones = seccionIds.map(suSeccion)
      return { seccionIds }
    } },
    'quitar-seccion': { nombre: 'carta.quitar_seccion', roles: GERENCIA, hace({ id, pasarA }) {
      const de = suSeccion(id)
      const suyos = c.platillos.filter((p) => p.seccionId === id)
      if (suyos.length && !pasarA) no(`${de.nombre} tiene ${suyos.length} platillos. Di a qué otra sección pasan.`, undefined, { platillos: suyos.length, enLaCarta: suyos.filter((p) => p.activo).length })
      if (suyos.length) for (const p of suyos) Object.assign(p, { seccionId: suSeccion(pasarA).id, version: p.version + 1 })
      c.quitadas.unshift({ ...de, lugar: c.secciones.indexOf(de), pasaronA: suyos.length ? pasarA : null, platillos: suyos.map((p) => p.id) })
      c.secciones = c.secciones.filter((s) => s !== de)
      return { id, pasaronA: suyos.length ? pasarA : null, platillos: suyos.length }
    } },
    'volver-seccion': { nombre: 'carta.volver_seccion', roles: GERENCIA, hace({ id }) {
      const era = c.quitadas.find((s) => s.id === id) ?? no('Esa sección no se ha quitado de la carta.')
      otroNombre(era.nombre, id)
      c.quitadas = c.quitadas.filter((s) => s !== era)
      c.secciones.splice(era.lugar, 0, { id, nombre: era.nombre, estacionId: era.estacionId })
      const vuelven = era.platillos.filter((p) => c.de(p).seccionId === era.pasaronA)
      for (const p of vuelven) c.de(p).seccionId = id
      return { id, nombre: era.nombre, estacionId: era.estacionId, platillos: vuelven.length, seQuedaron: era.platillos.filter((p) => !vuelven.includes(p)).map((p) => ({ id: p, nombre: c.de(p).nombre })) }
    } },
    'quitar-grupo': { nombre: 'carta.quitar_grupo', roles: GERENCIA, hace({ id, version, loUsan }) {
      const suyo = c.grupos.find((g) => g.id === id) ?? no('Esas opciones ya no están en la biblioteca.')
      if (suyo.version !== version) no(`Alguien más cambió ${suyo.nombre} mientras lo editabas.`, 'CONFLICTO_ESTADO')
      const usan = grupo(suyo).loUsan
      if (usan.map((p) => p.id).sort().join() !== [...loUsan].sort().join()) no(`${suyo.nombre}: ahora lo usan ${usan.map((p) => p.nombre).join(' y ')}. Revisa y vuelve a quitarlo.`, 'CONFLICTO_ESTADO')
      c.gruposQuitados.unshift({ ...suyo, usaban: loUsan })
      c.grupos = c.grupos.filter((g) => g !== suyo)
      for (const p of c.platillos) p.grupoIds = p.grupoIds.filter((g) => g !== id)
      return { id, nombre: suyo.nombre, loUsaban: usan }
    } },
    'volver-grupo': { nombre: 'carta.volver_grupo', roles: GERENCIA, hace({ id }) {
      const { usaban, ...era } = c.gruposQuitados.find((g) => g.id === id) ?? no('Esas opciones no se han quitado de la biblioteca.')
      c.gruposQuitados = c.gruposQuitados.filter((g) => g.id !== id)
      c.grupos.push(era)
      for (const p of usaban) c.de(p).grupoIds.push(id)
      return grupo(era)
    } },
    'ficha-de-platillo': { roles: GERENCIA, hace: ({ id }) => ficha(de(id)) },
    'guardar-platillo': { nombre: 'carta.guardar_platillo', roles: GERENCIA, hace({ id, version, cambio }) {
      const p = de(id)
      if (p.version !== version) no(`Alguien más cambió ${p.nombre} mientras lo editabas.`, 'CONFLICTO_ESTADO')
      if (cambio.medidas?.length === 1) no('Una sola medida no es una medida.')
      if (p.medidas.length && cambio.precioCentavos !== undefined && !cambio.medidas) no('Tiene medidas: cambia el precio en cada una.')
      Object.assign(p, cambio, { version: version + 1, ...(cambio.medidas?.length && { precioCentavos: cambio.medidas[0].precioCentavos }) })
      return ficha(p)
    } },
    'crear-platillo': { nombre: 'carta.crear_platillo', roles: GERENCIA, hace({ nombre, precioCentavos, seccionId }) {
      if (c.platillos.some((p) => p.activo && p.seccionId === seccionId && p.nombre === nombre)) no(`Ya hay otro ${nombre} en esa parte de la carta.`)
      const id = `p-nuevo-${++c.serie}`
      pon(id, nombre, seccionId, precioCentavos)
      return ficha(de(id))
    } },
    'archivar-platillo': { nombre: 'carta.archivar_platillo', roles: GERENCIA, hace: ({ id }) => ((de(id).activo = false), { id }) },
    'volver-platillo': { nombre: 'carta.volver_platillo', roles: GERENCIA, hace: ({ id }) => ((c.platillos.find((p) => p.id === id).activo = true), ficha(de(id))) },
    'ordenar-carta': { nombre: 'carta.ordenar', roles: GERENCIA, hace({ seccionId, platilloIds, antes }) {
      const suyos = c.platillos.filter((p) => p.activo && p.seccionId === seccionId).map((p) => p.id)
      if (antes.join() !== suyos.join()) no('Esa parte de la carta cambió mientras la acomodabas.', 'CONFLICTO_ESTADO')
      const otros = c.platillos.filter((p) => !platilloIds.includes(p.id))
      c.platillos = [...platilloIds.map((id) => de(id)), ...otros]
      return {}
    } },
    'cambiar-precios': { nombre: 'carta.cambiar_precios', roles: GERENCIA, hace(e) {
      const ids = e.soloVer ? e.platilloIds : e.platillos.map((p) => p.id)
      const nuevo = (n) => Math.max(e.redondeo, Math.round((e.por.centavos !== undefined ? n + e.por.centavos : Math.round((n * (10_000 + e.por.puntosBase)) / 10_000)) / e.redondeo) * e.redondeo)
      const precios = ids.map((id) => ({ id, version: de(id).version, antesCentavos: de(id).precioCentavos, ahoraCentavos: nuevo(de(id).precioCentavos) }))
      if (e.soloVer) return { precios, hecho: null }
      if (precios.some((p, i) => p.version !== e.platillos[i].version)) no('Alguien más cambió uno.', 'CONFLICTO_ESTADO')
      const operacionId = `op-${++c.serie}`
      c.ops.set(operacionId, precios)
      for (const p of precios) Object.assign(de(p.id), { precioCentavos: p.ahoraCentavos, version: p.version + 1 })
      return { precios, hecho: { operacionId, deshacer: { como: 'solo' } } }
    } },
    'deshacer-operacion': { nombre: 'inventario.deshacer', roles: GERENCIA, hace({ operacionId }) {
      const seQuedaron = []
      for (const p of c.ops.get(operacionId)) {
        const suyo = de(p.id)
        if (suyo.precioCentavos === p.ahoraCentavos) Object.assign(suyo, { precioCentavos: p.antesCentavos, version: suyo.version + 1 })
        else seQuedaron.push({ id: p.id, nombre: suyo.nombre, porque: 'cambio' })
      }
      return { operacionId: 'x', deshacer: { no: '' }, dineroEn: null, seQuedaron }
    } },
    'guardar-grupo': { nombre: 'carta.guardar_grupo', roles: GERENCIA, hace({ id, version, soloEn, ...g }) {
      if (new Set(g.opciones.map((o) => o.nombre)).size !== g.opciones.length) no('Dos opciones se llaman igual.')
      const conAgotada = { ...g, opciones: g.opciones.map((o) => ({ ...o, agotada: false })) }
      if (id === null) {
        const nuevo = { id: `g-${++c.serie}`, version: 1, ...conAgotada }
        c.grupos.push(nuevo)
        de(soloEn).grupoIds.push(nuevo.id)
        return grupo(nuevo)
      }
      const suyo = c.grupos.find((x) => x.id === id)
      if (suyo.version !== version) no(`Alguien más cambió ${suyo.nombre} mientras lo editabas.`, 'CONFLICTO_ESTADO')
      Object.assign(suyo, conAgotada, { version: version + 1 })
      return grupo(suyo)
    } },
    agotar: { nombre: 'carta.agotar', roles: [...PISO, 'cocina'], hace: ({ id, agotado }) => ((de(id).agotado = agotado), { id, agotado, tambien: [] }) },
  }
  c.de = (id) => c.platillos.find((p) => p.id === id)
  return c
}
