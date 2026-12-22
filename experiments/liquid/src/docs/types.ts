// El modelo de una página de documentación: datos sencillos, sin React. Es el mismo del kit original
// (src/docs/content.ts de Liquid Glass UI), con los textos en español en lugar de EN/TR.
// En los textos, `código` y **negritas** se pintan como tales (site/chrome.tsx → Inline).

export type PropRow = { name: string; type: string; default?: string; description: string }

export type Block =
  | { type: 'p'; text: string }
  | { type: 'h'; text: string }
  | { type: 'list'; items: string[] }
  | { type: 'note'; text: string }
  /** Una demo en vivo (docs/demos/<id>.tsx) con su código debajo. */
  | { type: 'demo'; id: string; title?: string }
  | { type: 'code'; code: string; title?: string }
  /** El comando para instalarlo con la CLI de shadcn desde el registro original. */
  | { type: 'install'; item: string }
  | { type: 'props'; rows: PropRow[] }
  /** «Úsalo para / No lo uses para»: lo que lo distingue de los demás. */
  | { type: 'when'; use: string[]; avoid: string[] }

export type DocPage = {
  slug: string
  /** Cómo se llama en la documentación ("Button"). */
  title: string
  /** Componentes: lo que se importa (`GlassButton`). */
  name?: string
  description: string
  /** Componentes: el verbo que dice qué hace (Presionar, Fundir, Viajar…). */
  verb?: string
  /** Una línea: lo único que hace este componente y ningún otro. */
  signature?: string
  /** La demo que abre la página y que sirve de vista previa en el índice. */
  hero?: string
  /** Componentes con prop `tempo`: la vista previa ofrece Normal / Rápido. */
  tempo?: boolean
  /** Necesita @ui-sdk/core y @ui-sdk/react. */
  sdk?: boolean
  blocks: Block[]
}
