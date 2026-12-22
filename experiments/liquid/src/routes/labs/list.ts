// Los laboratorios de afinación, en el orden del índice. `title` es el nombre del componente o del efecto y lo que
// se afina de él; `what`, en una o dos frases, las perillas que trae; `tag`, de qué tipo es lo que se afina:
// Pantalla (mueve la página entera), Transición (lleva un elemento de una vista a otra), Vidrio (el material, en
// cualquier componente) o Componente (uno del kit). LabHead (lab-head.tsx) los pone arriba de cada laboratorio.
export type LabEntry = { key: string; title: string; what: string; tag: string }

export const LABS: LabEntry[] = [
  {
    key: 'sweep-lab',
    tag: 'Pantalla',
    title: 'Sweep: el giro de la página',
    what: 'La banda de color que hace girar la página, en la portada o en el Action Button: de dónde sale, sus colores, cuánto se inclina la página mientras deslizas, sus tiempos y su forma.',
  },
  {
    key: 'toast-lab',
    tag: 'Pantalla',
    title: 'Toast: la llegada de un aviso',
    what: 'La página que se inclina hacia la esquina y la onda que la recorre, el resorte con que sube el aviso, cómo se va, el esmerilado tras el encabezado de la lista y el vidrio del Toast.',
  },
  {
    key: 'wave-lab',
    tag: 'Transición',
    title: 'Wave: de una vista a la otra',
    what: 'La ola de distorsión que lleva una tarjeta de una vista a la siguiente: su tipo y su color, sus tiempos, el tirón antes de salir, el oleaje, el desenfoque, los bordes y las partículas.',
  },
  {
    key: 'pull-lab',
    tag: 'Vidrio',
    title: 'Pull: el vidrio que se deja jalar',
    what: 'Cuánto sigue un botón al puntero cuando lo mantienes presionado y arrastras lejos de él, según su tamaño, y el reflejo que su borde toma de los vecinos a los que se acerca.',
  },
  {
    key: 'cohesion-lab',
    tag: 'Vidrio',
    title: 'Cohesión: vidrios que se funden',
    what: 'Cómo dos vidrios que se acercan se funden en uno y se separan como gotas: qué tan suave es el puente entre ellos y cuánta luz de un clic pasa del uno al otro.',
  },
  {
    key: 'light-lab',
    tag: 'Vidrio',
    title: 'Luz del puntero',
    what: 'La luz que enciende una presión justo donde cae el clic: su fuerza en página clara y oscura, su radio y cómo se enciende y se apaga, en doce componentes.',
  },
  {
    key: 'mirror-lab',
    tag: 'Vidrio',
    title: 'Reflejo del borde',
    what: 'Lo que el borde de un vidrio transparente toma de un vecino de color: cuánto se ve, qué tan adentro llega, qué tan lejos mira y cuánto color toma su lado lejano.',
  },
  {
    key: 'card-lab',
    tag: 'Componente',
    title: 'Card: tinte y líneas',
    what: 'El tinte, la línea interior, el contorno, el esmerilado y la saturación de la Card, en vidrio claro y oscuro, sobre una página clara y una oscura a la vez.',
  },
  {
    key: 'tune',
    tag: 'Componente',
    title: 'Card: el afinador del vidrio',
    what: 'Todo el material de la Card (esmerilado, refracción, luz y sombra) en tres vistas: una lente que se arrastra, la tarjeta antes y después, y un Dialog sobre una página de texto.',
  },
  {
    key: 'dialog-lab',
    tag: 'Componente',
    title: 'Dialog: la subida del panel',
    what: 'El Dialog que sube en medio de la pantalla: dónde está el botón que lo abre, la cámara lenta para verlo subir y si la página se oscurece detrás.',
  },
  {
    key: 'menu-lab',
    tag: 'Componente',
    title: 'Menu: el vidrio que crece',
    what: 'El vidrio del botón que crece hasta ser el menú: su resorte de ida y de vuelta, su forma en el camino, cuándo entran la etiqueta y el contenido, y hacia qué lado se abre.',
  },
  {
    key: 'popover-lab',
    tag: 'Componente',
    title: 'Popover: la superficie que se transforma',
    what: 'Cómo un botón se transforma en la superficie que abre, en un Popover o en un Dropdown Menu: su peso, su forma mientras crece, el camino de la tarjeta, el cierre suave y la luz de la presión.',
  },
  {
    key: 'popup-lab',
    tag: 'Componente',
    title: 'Popups: antes y después',
    what: 'Los popups del kit junto a su versión revisada, sobre las mismas cinco demos de Dropdown Menu, Popover y Select, con la lista de cada cambio y dónde vive en el código.',
  },
  {
    key: 'search-lab',
    tag: 'Componente',
    title: 'Search: las gotas y el campo',
    what: 'Cómo brotan las capas de la búsqueda como gotas, el ritmo con que el campo se abre y se cierra, su vidrio y lo que tiene detrás, junto a un Button y una Card para comparar.',
  },
  {
    key: 'select-lab',
    tag: 'Componente',
    title: 'Select: el estirón y la luz',
    what: 'El estirón pegajoso con que la lista del Select se despega de su botón y la luz que deja entrar una presión, en botones anchos y en botones pequeños.',
  },
]

export const labByKey = (key: string) => LABS.find((l) => l.key === key)
