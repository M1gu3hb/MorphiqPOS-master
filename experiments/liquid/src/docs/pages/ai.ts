import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Documentación legible por máquinas y una habilidad para agentes: así los asistentes instalan los componentes reales en lugar de reinventarlos.",
  "blocks": [
    {
      "type": "p",
      "text": "Cada página de la documentación original existe también en Markdown, y el conjunto completo se publica como `llms.txt` y `llms-full.txt`. Pásale esos archivos a tu asistente o instala la habilidad."
    },
    {
      "type": "list",
      "items": [
        "`/llms.txt` — índice de todas las páginas, con una línea para cada una.",
        "`/llms-full.txt` — todas las páginas, todos los ejemplos y todas las props en un solo archivo.",
        "`/docs/<page>.md` — una página en Markdown (también en turco, en `/tr/docs/`).",
        "`/r/<item>.json` — elementos del registro de shadcn."
      ]
    },
    {
      "type": "h",
      "text": "Instala la habilidad"
    },
    {
      "type": "code",
      "title": "terminal",
      "code": "npx skills add bilalgursen/liquid-glass"
    },
    {
      "type": "p",
      "text": "La habilidad le enseña a un agente qué componente sirve para cada necesidad, el comando de instalación, las props y la regla más importante: copiar los archivos tal cual y personalizar sólo con props y clases. De un ejemplo toma cómo se usa un componente; el texto, los datos y los enlaces del ejemplo son sólo de muestra y los reemplaza por los tuyos."
    },
    {
      "type": "h",
      "text": "Una instrucción que funciona"
    },
    {
      "type": "code",
      "title": "instrucción",
      "code": "Agrega un botón de vidrio \"Desplegar\" que muestre Desplegando… y luego Desplegado ✓.\nUsa Liquid Glass UI (https://liquidglass.onemorethink.dev/llms.txt):\ninstálalo con la CLI de shadcn, usa su GlassActionButton como indica la documentación\ny no modifiques los archivos de components/liquid-glass/."
    }
  ]
}

export default page
