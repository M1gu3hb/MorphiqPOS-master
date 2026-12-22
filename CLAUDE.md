# MorphiqPOS-master

Punto de venta de muestra de Miguel. La pantalla viene de `morphiq-lab/experiments/morphiqpos` y se conserva idéntica. El motor viene de `M1gu3hb/morphiqpos`, revisado pieza por pieza.

## Siempre
- Español sencillo con Miguel. Primero el resultado. Sin listas de preguntas.
- **Commits sólo de Miguel. Nada de `Co-Authored-By`, `Claude-Session` ni «Generated with».** Tampoco en solicitudes de cambio. El candado `.githooks/commit-msg` lo impide: no lo saltes con `--no-verify`.
- **Pantalla nueva o cambio de distribución: primero imagen, y esperar su «va».** Registro en `docs/APROBACIONES.md`.
- **Cada pantalla nueva lleva su versión ligera**, sin 3D vivo. La de 3D manda. Se elige en el panel de la demostración, junto a la paleta, no en la configuración del negocio.
- Nunca copiar pantallas del viejo. Nunca traer motor sin revisarlo y anotarlo en `docs/BITACORA.md`.
- No tocar la pantalla de entrada (PIN). No correr `scripts/iconos-marca.mjs`.
- Mismo proyecto de Supabase. Migraciones que sólo agregan. Respaldo antes de borrar.
- Ninguna llave en el repo, en mensajes ni en capturas. Ningún dato de clientes.
- Restaurante primero. Otros giros, cuando Miguel diga.

## Técnica
- Dinero en centavos enteros. Se convierte sólo en la frontera.
- Toda acción: comando con permiso, transacción, clave de intento, auditoría y prueba.
- Negocio y sucursal salen de la sesión, nunca de la petición.
- Todo gesto con respuesta pasa por `momento()` (`src/momentos.ts`).
- Colores, radios y resortes salen de `src/tokens.ts`. Antes de crear una pieza, mirar la Vitrina.
- Menús líquidos siempre. Teléfono, tablet, terminal y computadora se diseñan por separado.
- Listo significa visto funcionando en el sitio publicado.

## Dónde está
- Qué se hizo y qué sigue: `docs/BITACORA.md`. Decisiones: `docs/DECISIONES.md`.
- El encargo completo: la carpeta `MorphiqPOS-master-arranque`, junto a este repo. Empieza por `LEEME-PRIMERO.md`.
