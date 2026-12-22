// Las imágenes que van dentro del programa: esbuild las vuelve una dirección `data:`.
declare module '*.webp' {
  const direccion: string
  export default direccion
}
