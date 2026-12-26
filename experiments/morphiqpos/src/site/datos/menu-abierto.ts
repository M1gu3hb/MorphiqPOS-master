/** Un menú abierto: moverle las mesas de abajo cambiaría lo que se está eligiendo. */
const MENU = '[role="menu"]:popover-open, [data-glass-popup][role="dialog"]:popover-open'

/**
 * Si hay un menú que detenga lo que llega. El que se marca con `data-al-dia` enseña justo eso (qué mesa ya se puede cobrar): cada una
 * tiene su lugar fijo, y detenerlo esconde la que apenas pidió.
 */
export const menuQueDetiene = (en: Pick<ParentNode, 'querySelectorAll'> = document) => [...en.querySelectorAll(MENU)].some((menu) => menu.querySelector('[data-al-dia]') === null)
