// `import texto from './archivo?raw'`: el contenido del archivo como texto (plugin `raw` de scripts/build.mjs).
declare module '*?raw' {
  const text: string
  export default text
}
