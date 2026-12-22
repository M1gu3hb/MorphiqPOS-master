# Decisiones

Una por renglón: qué, por qué y cómo se deshace.

| # | Fecha | Decisión | Por qué | Cómo se deshace |
|---|---|---|---|---|
| 1 | 22-12-2026 | La primera copia va sin ningún arreglo, ni siquiera la dirección del laboratorio | Para poder comparar archivo por archivo | Los arreglos van en commits aparte |
| 2 | 22-12-2026 | `core.autocrlf false` en este repo | Git en Windows cambia los finales de línea y altera la construcción | Quitar el ajuste local |
| 3 | 22-12-2026 | La puerta usa un código nuevo y una clave nueva | El código del laboratorio está atado a la clave de allá y no se puede leer | Cambiar `GATE_PIN` en Vercel |
| 4 | 22-12-2026 | El repo se queda público, también con el motor adentro | Lo decidió Miguel: «Déjalo público» | Pasarlo a privado en GitHub; lo ya publicado pudo copiarse |
| 4b | 22-12-2026 | Cada pieza del motor se revisa antes de subirla: sin llaves, sin datos ni nombres de clientes | El repo es público | No se deshace |
| 5 | 22-12-2026 | El negocio que Miguel usa en el sistema viejo se trata como real | El encargo lo contaba como demostración | Sólo si Miguel lo pide por su nombre |
| 6 | 22-12-2026 | El motor se empaqueta con esbuild al construir (condición `react-server`) y la función de `api/` importa ese paquete | Probado en una vista previa: así respondió bien, con Argon2id, Kysely y zod. Dejar que Vercel compile los `.ts` por su cuenta termina en error 500 | Cambiar el paso de construcción |
| 7 | 22-12-2026 | Las funciones del motor van en `cle1` (Ohio) | La base está en `us-east-2`, Ohio; Vercel las pone en Virginia si no se le dice | `regions` en `vercel.json` |
| 8 | 22-12-2026 | Node 24 en Vercel y en `engines` | El motor se probó en la 24; sin fijarla, Vercel usaba la 26 | `engines` en `package.json` |
| 9 | 22-12-2026 | Los paquetes del motor son áreas de trabajo de npm (`packages/*`) y se prueban con vitest; la pantalla, con `node --test` | Conservan sus nombres y sus pruebas sin reescribirlas | `workspaces` en `package.json` |
| 10 | 22-12-2026 | Cada pantalla nueva trae dos versiones: completa (3D) y ligera. Se elige en el panel de la demostración, junto a los colores | Lo pidió Miguel: no todos los aparatos aguantan el 3D, y la completa tiene prioridad | Quitar el ajuste del panel; queda la completa |
