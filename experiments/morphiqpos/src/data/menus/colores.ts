import type { CategoriaColor, Tema } from '~/tokens'

import type { CategoriaDeMenu } from './tipos'

// LOS COLORES DE LAS SECCIONES QUE NO TIENE LA CARTA DE FÁBRICA. La misma regla que los seis de tokens.ts: pasteles con la tinta
// oscura en claro, tonos hondos con la tinta clara en oscuro, y la tinta pasa de 4.5:1 sobre los dos extremos. Dentro de cada
// carta no hay dos que se confundan. Lo cuida pruebas/menus.test.mjs.

/** `de`, `a` y punto, en claro y en oscuro. La tinta es la de siempre en cada tema. */
/* @__NO_SIDE_EFFECTS__ */
const tono = (claro: string, oscuro: string): Record<Tema, CategoriaColor> => {
  const con = (tres: string, tinta: string): CategoriaColor => {
    const [de = '', a = '', punto = ''] = tres.split(' ')
    return { de, a, punto, tinta }
  }
  return { light: con(claro, '#15161c'), dark: con(oscuro, '#f8f0e8') }
}

export const COLORES_DE_MENUS: Readonly<Record<CategoriaDeMenu, Record<Tema, CategoriaColor>>> = {
  /** Quesos: amarillo de costra. */
  quesos: tono('#f2f1cb #dac963 #857501', '#3a370d #5c5000 #d5c356'),
  /** Tortas: pan tostado. */
  tortas: tono('#ffeada #f0bb97 #a36232', '#443121 #6a462e #eab48f'),
  /** Antojitos: verde de salsa cruda. */
  antojitos: tono('#e1f6d5 #b0d77c #5b8301', '#283c1b #405a13 #a9d173'),
  /** Para el centro: rojo de brasa. */
  centro: tono('#fee9e4 #feb0a7 #c44039', '#502921 #7e3731 #fea69c'),
  /** Caldos: guajillo. */
  caldos: tono('#fee8ea #feadbb #be4162', '#4e282c #7a3746 #ffa2b3'),
  /** Desayunos: yema y naranja. */
  desayunos: tono('#feebd4 #ffb66a #a56301', '#492f09 #724301 #fcae58'),
  /** Aguas: jarra fría. */
  aguas: tono('#c8f9fc #47e0e0 #098585', '#003e41 #055c5c #30dbdb'),
  /** Cerveza: hielo. */
  cerveza: tono('#e2f1fe #8bd1fe #017db4', '#173852 #00567e #7acbff'),
  /** Agave: penca. */
  agave: tono('#d0fae7 #77e0ab #038a5a', '#0e3f2e #035f3d #6bdba4'),
  /** Coctelería: violeta de barra. */
  cocteleria: tono('#eeecfe #c0c0ff #6c60d3', '#353052 #4a4684 #b9b9ff'),
  /** Antipasti: aceituna. */
  antipasti: tono('#e5f6d2 #bad475 #688000', '#2c3b17 #475808 #b3ce6b'),
  /** Ensaladas: hoja. */
  ensaladas: tono('#d6f9e0 #8dde99 #008d37', '#193e27 #205e2e #83d890'),
  /** Sopas: naranja de olla. */
  sopas: tono('#ffead9 #ffb57c #ad5c00', '#4c2e0d #783f00 #ffab69'),
  /** Pasta: sémola y huevo. */
  pasta: tono('#f4f1ca #dec761 #887405', '#3b360c #5e4f01 #d9c155'),
  /** Risotti: salvia. */
  risotti: tono('#cef9f2 #6adfc7 #008874', '#093e38 #045d50 #5ddac1'),
  /** Pizzas rojas: jitomate. */
  'pizza-roja': tono('#ffe9e3 #feb1a3 #cb3728', '#52281c #813429 #fea798'),
  /** Pizzas blancas: harina fría. */
  'pizza-blanca': tono('#e0f1fe #9fcfe9 #397d9e', '#273843 #325567 #97c9e4'),
  /** Carnes y pescados: rosa de corte. */
  segundos: tono('#ffe8e8 #ffaeb7 #b9495e', '#4c2a2b #773a43 #fea3ae'),
  /** Café: tueste. */
  cafeteria: tono('#f9ecdf #e3c0a3 #956a44', '#3f3326 #624a36 #ddb99b'),
  /** Vinos: tinto. */
  vinos: tono('#ffe8ee #ffaacf #bd3b7f', '#4f2735 #793456 #ff9fc9'),
  /** Barra fría: hielo y vitrina. */
  'barra-fria': tono('#d7f4ff #4fdcfa #058298', '#013c4b #005a6a #3cd6f5'),
  /** Aguachiles: limón y serrano. */
  aguachiles: tono('#dbf8d6 #a0db7e #468801', '#213e1c #335c15 #98d574'),
  /** Tostadas: maíz. */
  tostadas: tono('#f7f0ca #e4c560 #8d7102', '#3e350b #614e00 #dfbe54'),
  /** Tiraditos: jade. */
  tiraditos: tono('#c9faf6 #4fe1d2 #04877c', '#023e3c #005d55 #3cdccc'),
  /** Rollos: salmón. */
  rollos: tono('#ffe9e2 #ffb1a1 #c14631', '#4e2a1f #7b392d #fea795'),
  /** Calientes: naranja de wok. */
  calientes: tono('#ffead9 #ffb57c #ad5c00', '#4c2e0d #783f00 #ffab69'),
  /** Arroces: grano. */
  arroces: tono('#eef1de #cbcb9c #797839', '#353725 #525231 #c4c594'),
  /** Del carbón: brasa apagada. */
  carbon: tono('#fce9e8 #e8baba #9a6365', '#42302f #654747 #e2b3b4'),
  /** Sake y vino: cerezo. */
  sake: tono('#ffe7ef #f7aed0 #aa517f', '#482b36 #6e3e56 #f2a7ca'),
}
