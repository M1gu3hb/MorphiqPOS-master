// POS líquido · el catálogo de Café Volcán (marca inventada): categorías, productos con precio de
// mostrador (IVA incluido, como se exhibe en México), lo que se vende empacado con su código de
// barras (EAN-13 con prefijo 750, el de México) y los pedidos en línea de la demo.

import {
  BubbleTeaIcon,
  ChocolateIcon,
  CinnamonRollIcon,
  Coffee01Icon,
  Coffee02Icon,
  Coffee03Icon,
  Coffee04Icon,
  CoffeeBeansIcon,
  CookieIcon,
  CroissantIcon,
  Bread01Icon,
  Bread04Icon,
  EggFriedIcon,
  GlassWaterIcon,
  HoneyIcon,
  MilkCartonIcon,
  SaladIcon,
  SandwichIcon,
  SoftDrink01Icon,
  Taco01Icon,
  TeaIcon,
  PackageIcon,
} from '@hugeicons/core-free-icons'

type Icon = typeof Coffee01Icon

/** La marca de la demo. */
export const MARCA = {
  nombre: 'Café Volcán',
  sucursal: 'Roma Norte',
  direccion: 'Av. Álvaro Obregón 118, Roma Nte., CDMX',
  rfc: 'CVO210315KQ4',
  caja: 'Caja 02',
  cajero: 'Diego Hernández',
  pin: '1234',
} as const

export type Categoria = 'cafe' | 'frio' | 'pan' | 'comida' | 'tienda'

/**
 * El color plano de cada categoría: la tarjeta, el cuadro del ícono y el ícono, en claro y en
 * oscuro. Colores opacos y sin degradados (el vidrio que pase encima los dobla tal cual).
 */
export const TINTAS: Record<Categoria, { tarjeta: string; cuadro: string; icono: string; punto: string; gota: string }> = {
  cafe: {
    tarjeta: 'bg-[#f5ede4] hover:bg-[#efe3d6] dark:bg-[#1c1611] dark:hover:bg-[#241c15]',
    cuadro: 'bg-[#e9d8c4] dark:bg-[#33271c]',
    icono: 'text-[#7b4a1e] dark:text-[#e5b583]',
    punto: 'bg-[#a8662c] dark:bg-[#e5b583]',
    gota: '#b8743a',
  },
  frio: {
    tarjeta: 'bg-[#e7f2f8] hover:bg-[#dcebf4] dark:bg-[#0f1a23] dark:hover:bg-[#13212c]',
    cuadro: 'bg-[#cde3f0] dark:bg-[#17303f]',
    icono: 'text-[#0b6c9b] dark:text-[#80c9ef]',
    punto: 'bg-[#1287bf] dark:bg-[#80c9ef]',
    gota: '#1a8fc6',
  },
  pan: {
    tarjeta: 'bg-[#f8f0de] hover:bg-[#f3e7cc] dark:bg-[#1f190e] dark:hover:bg-[#272011]',
    cuadro: 'bg-[#efdcb2] dark:bg-[#3a2d13]',
    icono: 'text-[#94600b] dark:text-[#f0c062]',
    punto: 'bg-[#c4820f] dark:bg-[#f0c062]',
    gota: '#d08a12',
  },
  comida: {
    tarjeta: 'bg-[#eaf3e7] hover:bg-[#deedd9] dark:bg-[#111d14] dark:hover:bg-[#162519]',
    cuadro: 'bg-[#d1e7cb] dark:bg-[#1d3522]',
    icono: 'text-[#2e7a3b] dark:text-[#89d597]',
    punto: 'bg-[#3a9a4b] dark:bg-[#89d597]',
    gota: '#3a9a4b',
  },
  tienda: {
    tarjeta: 'bg-[#f0ebf8] hover:bg-[#e7e0f4] dark:bg-[#17142a] dark:hover:bg-[#1d1934]',
    cuadro: 'bg-[#ddd3f2] dark:bg-[#2a2347]',
    icono: 'text-[#6440b0] dark:text-[#bca6f3]',
    punto: 'bg-[#7a52cc] dark:bg-[#bca6f3]',
    gota: '#7a52cc',
  },
}

export const CATEGORIAS: readonly { value: Categoria; label: string }[] = [
  { value: 'cafe', label: 'Café' },
  { value: 'frio', label: 'Fríos' },
  { value: 'pan', label: 'Pan' },
  { value: 'comida', label: 'Comida' },
  { value: 'tienda', label: 'Tienda' },
]

export type Producto = {
  id: string
  nombre: string
  /** Precio de mostrador, IVA incluido. */
  precio: number
  nota: string
  categoria: Categoria
  icono: Icon
  /** Código de barras (sólo lo empacado). */
  ean?: string
}

/** El dígito verificador de un EAN-13 a partir de sus primeros 12 dígitos. */
function ean13(base: string) {
  const suma = base.split('').reduce((total, d, i) => total + Number(d) * (i % 2 ? 3 : 1), 0)
  return base + ((10 - (suma % 10)) % 10)
}

export const PRODUCTOS: readonly Producto[] = [
  { id: 'americano', nombre: 'Americano', precio: 48, nota: 'Chiapas, 12 oz', categoria: 'cafe', icono: Coffee01Icon },
  { id: 'olla', nombre: 'Café de olla', precio: 45, nota: 'Canela y piloncillo', categoria: 'cafe', icono: Coffee02Icon },
  { id: 'capuchino', nombre: 'Capuchino', precio: 62, nota: 'Leche entera o de avena', categoria: 'cafe', icono: Coffee03Icon },
  { id: 'latte', nombre: 'Latte de vainilla', precio: 68, nota: 'Vainilla de Papantla', categoria: 'cafe', icono: Coffee04Icon },
  { id: 'espresso', nombre: 'Espresso doble', precio: 42, nota: 'Veracruz, de altura', categoria: 'cafe', icono: CoffeeBeansIcon },
  { id: 'chocolate', nombre: 'Chocolate de Oaxaca', precio: 58, nota: 'Con agua o con leche', categoria: 'cafe', icono: ChocolateIcon },

  { id: 'coldbrew', nombre: 'Cold brew', precio: 65, nota: '16 horas de infusión', categoria: 'frio', icono: GlassWaterIcon },
  { id: 'frappe', nombre: 'Frappé de cajeta', precio: 78, nota: 'Con crema batida', categoria: 'frio', icono: BubbleTeaIcon },
  { id: 'horchata', nombre: 'Agua de horchata', precio: 38, nota: '500 ml', categoria: 'frio', icono: SoftDrink01Icon },
  { id: 'jamaica', nombre: 'Té helado de jamaica', precio: 42, nota: 'Endulzado con miel', categoria: 'frio', icono: TeaIcon },
  { id: 'malteada', nombre: 'Malteada de café', precio: 82, nota: 'Helado de vainilla', categoria: 'frio', icono: MilkCartonIcon },

  { id: 'concha', nombre: 'Concha de vainilla', precio: 26, nota: 'Recién horneada', categoria: 'pan', icono: Bread01Icon },
  { id: 'croissant', nombre: 'Croissant', precio: 48, nota: 'De mantequilla', categoria: 'pan', icono: CroissantIcon },
  { id: 'rol', nombre: 'Rol de canela', precio: 45, nota: 'Glaseado de queso crema', categoria: 'pan', icono: CinnamonRollIcon },
  { id: 'galleta', nombre: 'Galleta de avena', precio: 28, nota: 'Con chispas de chocolate', categoria: 'pan', icono: CookieIcon },
  { id: 'banderilla', nombre: 'Banderilla', precio: 24, nota: 'Hojaldre con azúcar', categoria: 'pan', icono: Bread04Icon },

  { id: 'chilaquiles', nombre: 'Chilaquiles verdes', precio: 135, nota: 'Con pollo y crema', categoria: 'comida', icono: Taco01Icon },
  { id: 'molletes', nombre: 'Molletes', precio: 98, nota: 'Con pico de gallo', categoria: 'comida', icono: SandwichIcon },
  { id: 'huevos', nombre: 'Huevos al gusto', precio: 115, nota: 'Con frijoles y tortillas', categoria: 'comida', icono: EggFriedIcon },
  { id: 'bowl', nombre: 'Bowl de fruta', precio: 85, nota: 'Con granola y miel', categoria: 'comida', icono: SaladIcon },

  { id: 'grano', nombre: 'Café en grano 250 g', precio: 189, nota: 'Chiapas, tostado medio', categoria: 'tienda', icono: CoffeeBeansIcon, ean: ean13('750123450001') },
  { id: 'molido', nombre: 'Café molido 454 g', precio: 295, nota: 'Veracruz, tostado oscuro', categoria: 'tienda', icono: PackageIcon, ean: ean13('750123450002') },
  { id: 'galletas', nombre: 'Galletas de nata', precio: 64, nota: 'Paquete de 12', categoria: 'tienda', icono: CookieIcon, ean: ean13('750123450003') },
  { id: 'miel', nombre: 'Miel de Yucatán 300 g', precio: 120, nota: 'Flor de tajonal', categoria: 'tienda', icono: HoneyIcon, ean: ean13('750123450004') },
]

/** Lo que el lector de códigos puede leer: lo empacado, en este orden (la demo los va rotando). */
export const ESCANEABLES = PRODUCTOS.filter((p) => p.ean)

export const porId = (id: string) => PRODUCTOS.find((p) => p.id === id)

/** Pedidos en línea que llegan durante la demo (la app de la marca; para recoger en mostrador). */
export const PEDIDOS = [
  { folio: 'A-318', cliente: 'Mariana T.', recoge: 15, resumen: '2 capuchinos y 1 concha', total: 150 },
  { folio: 'A-319', cliente: 'Luis R.', recoge: 20, resumen: 'Cold brew y chilaquiles', total: 200 },
  { folio: 'A-320', cliente: 'Fernanda O.', recoge: 10, resumen: '3 americanos para llevar', total: 144 },
] as const

/** Billetes de México para el cobro en efectivo. */
export const BILLETES = [50, 100, 200, 500] as const
