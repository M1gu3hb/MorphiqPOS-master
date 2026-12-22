# Bitácora

Qué se hizo y qué sigue. Lo más nuevo arriba.

## 22 de diciembre de 2026 · Fases 0 y 1

**Fase 0, preparar**
- Herramientas y sesiones comprobadas: Git, GitHub, Node, pnpm, Vercel y Supabase.
- Autoría: identidad de Miguel, atribución apagada y candado `.githooks/commit-msg`. Probado: rechaza un mensaje con coautoría, rechaza otra identidad y deja pasar un commit limpio.
- Base: respaldo completo (estructura, datos, papeles, tareas programadas y archivos), guardado fuera del repositorio. Se restauró en una base local desechable: 180 tablas y 26,093 filas, con los mismos conteos y los mismos totales de ventas por negocio. A la base no se le cambió nada.
- El trabajo del viejo que sólo vivía en esta computadora (DP-26) tiene copia comprobada en otra carpeta.

**Fase 1, la copia**
- Copiado desde `morphiq-lab` `ec9cc88`, sin cambios, con la lista probada de `docs/01` del encargo.
- `npm ci` con el candado de versiones. Ninguna dependencia actualizada.
- Construcción comparada archivo por archivo contra la del laboratorio: 192 iguales. Sólo cambia `js/sw.js`, que lleva el sello de versión.
- Proyecto nuevo en Vercel, `morphiqpos-master`, conectado a este repo: `main` va a producción.

**Sigue**
1. Que Miguel decida si el repo pasa a privado. Hasta entonces no se suben `packages/` ni `api/motor`.
2. Quitar lo que es sólo del laboratorio: portada, comandos de `package.json` que apuntan a archivos que no vinieron, y la dirección `morphiqlab.vercel.app`.
3. Fase 2: probar un comando pequeño del motor en una función de Vercel antes de traer los paquetes.
4. Primera tanda de imágenes: P00, P01 y P04.

## Para poner a andar el repo en otra computadora

```
git config user.name  "Miguel"
git config user.email "118588634+M1gu3hb@users.noreply.github.com"
git config core.hooksPath .githooks
git config core.autocrlf false
npm ci
npm run build
```

`core.autocrlf false` importa en Windows: si Git cambia los finales de línea, la construcción deja de ser igual a la del laboratorio.
