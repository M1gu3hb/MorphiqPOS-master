/** La página de la tarjeta. Con `pase`, además suma esa cuenta; va después de `#`: así no viaja al abrirla ni se queda en ningún registro. */
export const enlaceDeTarjeta = (pase?: string) => `${location.origin}/morphiqpos/tarjeta${pase ? `#t=${pase}` : ''}`
