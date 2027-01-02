/** Las imágenes del negocio. El aparato la corta en sus tamaños y la manda; con la dirección que contesta, se pone donde va. */

export interface SubirImagen {
  readonly uso: 'platillo' | 'logo' | 'portada';
  /** Cada tamaño, en base 64. Cuáles son los dice `PIEZAS` (@morphiqpos/domain/imagenes). */
  readonly piezas: Readonly<Record<string, string>>;
}

/** La respuesta de `subir-imagen`. */
export interface ImagenGuardada {
  readonly id: string;
  /** La de su primer tamaño. De ella salen las demás. */
  readonly direccion: string;
}

export interface LogoDelNegocio {
  /** La del que va sobre claro. */
  readonly direccion: string;
  /** Ancho entre alto. El del ticket lleva la suya. */
  readonly forma: number;
  readonly formaTinta: number;
  /** En una tinta se entiende. */
  readonly seLee: boolean;
  /** Ya trae el nombre escrito: no se repite a un lado. */
  readonly conNombre: boolean;
}

/** El mismo, para las páginas de los clientes. */
export interface LogoEnPagina {
  readonly claro: string;
  readonly oscuro: string;
}
