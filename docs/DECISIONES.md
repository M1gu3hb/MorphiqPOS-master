# Decisiones

Una por renglón: qué, por qué y cómo se deshace.

| # | Fecha | Decisión | Por qué | Cómo se deshace |
|---|---|---|---|---|
| 1 | 22-12-2026 | La primera copia va sin ningún arreglo, ni siquiera la dirección del laboratorio | Para poder comparar archivo por archivo | Los arreglos van en commits aparte |
| 2 | 22-12-2026 | `core.autocrlf false` en este repo | Git en Windows cambia los finales de línea y altera la construcción | Quitar el ajuste local |
| 3 | 22-12-2026 | La puerta usa un código nuevo y una clave nueva | El código del laboratorio está atado a la clave de allá y no se puede leer | Cambiar `GATE_PIN` en Vercel |
| 4 | 22-12-2026 | El motor no se sube mientras el repo sea público | Cualquiera podría leer cómo funciona el producto | Decide Miguel |
| 5 | 22-12-2026 | El restaurante que Miguel usa en el sistema viejo se trata como real | Tiene su menú, sus mesas y una caja abierta. El encargo lo contaba como demostración | Sólo si Miguel lo pide por su nombre |
