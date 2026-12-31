# El servidor del motor

Cómo entra cada quien, qué se revisó de lo viejo y qué se decidió. El código: `packages/contracts`, `data` y `app`; la entrada, `api/motor/[accion].js`.

## Entrar con PIN

**Qué cambia.** En el viejo se elige a la persona y luego se compara su PIN. Aquí sólo llegan cuatro dígitos: el
servidor tiene que encontrar de quién son, dentro de un negocio.

### Cómo encuentra a la persona
1. **El negocio** sale de la configuración del servidor (`ORGANIZACION`, su `slug`). Nunca de la petición.
2. **La huella.** `credenciales_pin` gana una columna `huella` = HMAC-SHA256(pimienta, `pin-de-negocio:` + negocio + PIN).
   Con ella se busca a la persona en una sola lectura, sin probar el PIN contra todos. La pimienta vive sólo en el
   servidor: quien se robe la base no puede calcularla.
3. **Único por negocio:** índice único sobre `huella` (el negocio va dentro de la cuenta: dos negocios pueden repetir PIN).
4. **Argon2id sigue mandando:** encontrada la persona, el PIN se compara con su `pin_hash`. Si la huella no es de nadie,
   se compara contra un hash de mentira, para que tarde lo mismo.
5. **La app vieja escribe la misma tabla** y no conoce la huella. Por eso se guarda también de qué `pin_hash` es
   (`huella_de`): si la vieja cambia el PIN, dejan de coincidir y la huella ya no vale. Sin disparadores sobre una tabla
   que usa la producción de hoy.

### Los límites
Se cuentan en la base, en una sola sentencia, **antes** de comparar, y se devuelven si el PIN fue bueno. Por eso veinte
intentos a la vez no pasan como uno. Si la base no puede contar, no se entra (el viejo dejaba pasar).

| Quién | Tope de fallos | Por qué |
| --- | --- | --- |
| Aparato conocido (ya entró alguien en él) | 10 en 5 min, 60 en 4 h y 120 en 24 h | Es la caja o la tableta del salón. Tiene su propia cuenta: un ataque de fuera no la frena |
| Aparato nuevo, por dirección | 5 en 15 min | Nadie da de alta un aparato fallando cinco veces |
| Aparatos nuevos, todos juntos | 40 en 24 h | Contra quien reparte el ataque entre muchas direcciones |

- La dirección que ya topó no gasta la cuenta de «todos juntos»: una sola máquina no puede cerrar la puerta a los nuevos.
- Se respeta `bloqueada_hasta`, que pone la app vieja, pero contesta «PIN incorrecto»: decir «bloqueada» confirmaría que
  el PIN era bueno.
- **Una respuesta para todo error:** PIN de nadie, mal escrito, de alguien dado de baja o bloqueado → el mismo 401 y el
  mismo texto. El 429 («espera») sólo depende de cuántos intentos van, nunca de si el PIN era bueno.

**Para un negocio real, los aparatos nuevos deben darse de alta.** Cuatro cifras bastan sólo para la demostración. El lugar donde entra el alta ya está marcado en `entrar.ts`.

## Revisión de cada pieza

Las siete preguntas de `docs/02` §5, en una tabla por pieza. «Igual», «corregida» o «rehecha» es la decisión.

### 1. Contratos (ámbito, resultado, módulos, salón) — corregida
| Pregunta | Respuesta |
| --- | --- |
| Regla | Negocio y sucursal viven en el ámbito, que arma el servidor. La respuesta es `ok` con datos o un error con código |
| Quién puede | No aplica: son formas |
| Dos toques / dos aparatos | La clave de idempotencia es parte de la llamada |
| Se va la red | `reintento` dice si la respuesta es la de una vez anterior |
| Corte y registros | `correlationId` une respuesta, registro y auditoría |
| Dependencias | `zod`. Fuera: ids fijos de negocios, PIN de demostración, transporte vinculado y `contracts/negocios` |

### 2. Envoltorio de comandos — corregida
| Pregunta | Respuesta |
| --- | --- |
| Regla | Permiso, datos bien escritos, una transacción y auditoría, siempre en ese orden |
| Quién puede | Lo dice cada acción: puestos y módulo encendido. La sucursal ajena se rechaza |
| Dos toques | Con la misma clave, la segunda contesta lo mismo sin repetir el efecto |
| Dos aparatos | La segunda espera; a los 3 s contesta `COMANDO_EN_CURSO` |
| Se va la red | Se repite con la misma clave |
| Corte y registros | Un renglón en `auditoria`, también en los rechazos; sin PIN ni datos sensibles |
| Dependencias | Fuera: modo presentación, espejo, `server-only`, puente viejo. Se quitó `paquetes`: aquí todo es restaurante |

### 3. Puerta HTTP y cookies — corregida
| Pregunta | Respuesta |
| --- | --- |
| Regla | Sólo POST, JSON, del mismo sitio, de tamaño chico y a una acción de la lista |
| Quién puede | Cualquiera llega; cada acción revisa |
| Dos toques / dos aparatos | Lo resuelve el envoltorio |
| Se va la red | Un fallo de la base contesta 500 sin detalles; el detalle va al registro con el `correlationId` |
| Corte y registros | Un renglón por cada fallo inesperado. Un 401, 404 o 429 no deja renglón |
| Dependencias | Ninguna. Una cookie mal escrita daba 500 en el viejo: aquí es «sin sesión» |

### 4. Sesión — corregida
| Pregunta | Respuesta |
| --- | --- |
| Regla | La cookie sólo señala; manda la fila `sesiones`. Dar de baja a alguien o a un aparato lo saca al momento |
| Quién puede | Quien tenga empleo vigente, con la fecha del negocio (el viejo usaba la de Londres: de noche fallaba) |
| Dos toques | Salir dos veces no falla |
| Dos aparatos | Cada uno su sesión |
| Se va la red | La sesión sigue; no se cierra por un corte |
| Corte y registros | `sesion.entrar`. **Salir no deja rastro todavía** |
| Dependencias | Ninguna nueva. En el viejo, «vencida» y «revocada» se confundían: aquí son distintas |

### 5. Entrar con PIN — rehecha
| Pregunta | Respuesta |
| --- | --- |
| Regla | Sólo el PIN; único por negocio; una respuesta para todo error |
| Quién puede | Quien tenga empleo vigente y un PIN dado aquí |
| Dos toques | Dos sesiones; la primera se cierra al entrar la segunda, si el navegador ya mandó su cookie |
| Dos aparatos | Entran los dos. Treinta intentos malos a la vez cuentan como treinta. Límite conocido: si seis aparatos **nuevos** de la misma red entran en el mismo instante, el sexto puede recibir «espera», porque el intento se cuenta antes y se devuelve después |
| Se va la red | Si la base no puede contar, no entra nadie (el viejo dejaba pasar) |
| Corte y registros | `sesion.entrar` y `sesion.frenar` (una vez por ventana) |
| Dependencias | `@node-rs/argon2`, la misma versión del viejo |

### 6. Migraciones y conexión — corregida
| Pregunta | Respuesta |
| --- | --- |
| Regla | Sólo agregan; no se edita una aplicada; todo o nada |
| Quién puede | Quien tenga la llave de la base. Los guiones se niegan a tocar una de fuera sin decir su nombre |
| Dos toques | La segunda vez no hace nada |
| Dos aparatos | Un candado de la base hace esperar |
| Se va la red | No queda nada a medias |
| Corte y registros | `_migraciones` y `_migraciones_nuevas` |
| Dependencias | `pg`, `kysely`. 129 del viejo + 1 nueva; 042 y 043 fuera; nueve con el comentario limpio |

### 7. Ver las mesas — rehecha
| Pregunta | Respuesta |
| --- | --- |
| Regla | Sólo mesas activas de la sucursal de la sesión |
| Quién puede | Mesero, cajero, gerente, administrador y dueño. Cocina no |
| Dos toques / dos aparatos | Sólo lee |
| Se va la red | La pantalla decide; aquí no se guarda nada |
| Corte y registros | Nada: leer no deja auditoría |
| Dependencias | Ninguna |

**Pendiente:** un dueño con varias sucursales, en un aparato nuevo, entra pero no ve mesas: falta elegir sucursal.
**Pendiente:** `x` y `y` van en las medidas del viejo. Pasarlas al plano de la pantalla nueva es de quien conecte la pantalla.

### 8. Negocio de demostración — rehecha
Crea un negocio nuevo cada vez, sólo en una base de esta computadora. Los PIN se enseñan una vez y no se guardan.
Correrlo dos veces crea dos negocios. Del viejo no se trajo nada.

### 9. El pulso — nueva
Todo lo que una pantalla abierta pregunta sola va en una llamada, `pulso`, cada 4.5 segundos. Lo que no cambió se contesta con «sigue igual».

| Pregunta | Respuesta |
| --- | --- |
| Regla | Sólo las lecturas de `packages/app/src/pulso/lecturas.ts`. Cada una pasa por el mismo envoltorio que pedida sola |
| Quién puede | Quien pueda cada lectura. A quien no, el mismo «no» de siempre, traiga la versión que traiga |
| Dos toques / dos aparatos | Sólo lee. Todos preguntan a la misma hora del servidor: así se enciende una vez para todos |
| Se va la red | La pantalla espera, igual que antes. Si el servidor falla, espera el doble; si vuelve a fallar sólo el pulso, cada cosa se pide sola durante un minuto. Si contestó que no, espera un minuto |
| Cuándo no pregunta | Escondida, sin sesión, o dormida: el negocio cerrado según su horario, nada abierto y cinco minutos sin que nadie la toque. Dormida pregunta una vez cada diez minutos, para volver a la entrada si su sesión ya venció o la cerraron. Cocina no se duerme |
| Corte y registros | Lo mismo que pidiendo cada cosa sola |
| Dependencias | Ninguna, ni migración |

**Lo que cuesta:** en Vercel se cobra el tiempo que la función sigue encendida, y sigue encendida hasta que se cierra la última conexión a la base (`ESPERA_SIN_USO_MS`, en `packages/data/src/cliente.ts`). Una llamada nueva que se repita sola debe entrar al pulso, no llevar su propio reloj.
