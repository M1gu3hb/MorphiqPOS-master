import type { PageBody } from '../catalog'

// Texto de Liquid Glass UI (src/docs/content.ts del repositorio original), traducido al español.
const page: PageBody = {
  "description": "Un selector de fecha y hora hecho de ruedas que giran como un tambor. Impulsa una y sigue girando hasta detenerse en una opción; arrastra una más allá de su final y se estira y regresa. Cada rueda es un segmento del Date Input de UI SDK, así que el teclado, la escritura y el formulario funcionan como en cualquier campo de fecha.",
  "blocks": [
    {
      "type": "when",
      "use": [
        "Un momento cercano y más o menos conocido: enviar algo más tarde, un recordatorio, una reservación en las próximas semanas.",
        "Sólo una hora (`mode=\"time\"`), con un intervalo de minutos que coincida con lo que se puede reservar (`minuteStep`).",
        "Una pantalla táctil, donde girar una rueda es más rápido que escribir dígitos."
      ],
      "avoid": [
        "Una fecha que la gente se sabe de memoria (un cumpleaños) o una muy lejana: escribirla es más rápido. Usa el Date Input de UI SDK.",
        "Elegir un día según dónde cae en la semana o en el mes: un calendario lo muestra; una rueda, no."
      ]
    },
    {
      "type": "install",
      "item": "date-reel"
    },
    {
      "type": "note",
      "text": "El comportamiento (los segmentos en el orden de la configuración regional, las flechas, escribir dígitos, a.m. y p.m., el mínimo y el máximo, las fechas no disponibles, el input oculto que envía el formulario, el Field en el que está) viene del Date Input de UI SDK (Time Input con `mode=\"time\"`), así que Date Reel necesita `@ui-sdk/core` y `@ui-sdk/react`. El comando de instalación los agrega en la versión exacta con la que se construyó: UI SDK está en beta y su API todavía puede cambiar."
    },
    {
      "type": "h",
      "text": "Uso"
    },
    {
      "type": "code",
      "title": "app.tsx",
      "code": "import { GlassDateReel } from '@/components/liquid-glass/glass-date-reel'\n\n<GlassDateReel aria-label=\"Fecha y hora de envío\" defaultValue=\"2026-12-10T09:00\" minuteStep={5} onValueChange={(value) => schedule(value)} />"
    },
    {
      "type": "p",
      "text": "El valor es el de UI SDK: una cadena ISO, `\"2026-12-10T09:00\"` (`\"2026-12-10\"` con `mode=\"date\"`, `\"09:00\"` con `mode=\"time\"`), y `onValueChange` se ejecuta una vez que una rueda se detiene, no mientras gira. El mes, el día, la hora y el minuto dan la vuelta; el año, no. El reloj es el del idioma de la página: de 24 horas en español (`es`, el de esta página), sin rueda de a.m./p.m.; con un reloj de 12 horas (como en `es-MX` o en inglés), esa rueda tampoco da la vuelta. Tocar una opción por encima o por debajo de la banda hace girar la rueda hasta ella, y la rueda del mouse también hace girar las ruedas. Para fijar el valor desde otro lugar (un botón para mañana a las nueve), pasa el controlador de UI SDK (`createDateInputController()`): las ruedas giran hasta él una tras otra."
    },
    {
      "type": "p",
      "text": "El movimiento se midió cuadro por cuadro en el Date reel de Arc UI y se reconstruyó sobre el código propio del kit (`DATE_REEL`): cada fila equivale a 20° de giro del tambor y se angosta conforme se aleja girando; bajo el dedo, la cara del tambor se mueve con él; un impulso se frena por fricción y su trayectoria se ajusta un poco para detenerse justo en una opción, y una rueda que se suelta se asienta con un resorte que no rebota. La banda que cruza las ruedas es un relleno plano, no vidrio, y encima de ella una copia nítida de las ruedas muestra lo que contiene."
    },
    {
      "type": "h",
      "text": "Referencia de la API"
    },
    {
      "type": "props",
      "rows": [
        {
          "name": "mode",
          "type": "'datetime' | 'date' | 'time'",
          "default": "'datetime'",
          "description": "Qué ruedas: la fecha y la hora, sólo la fecha, o sólo la hora (sobre el Time Input de UI SDK)."
        },
        {
          "name": "value / defaultValue / onValueChange",
          "type": "string | null",
          "description": "Como en el Date Input de UI SDK, con el motivo de cada cambio. Si se omite, las ruedas empiezan en el momento actual."
        },
        {
          "name": "min / max",
          "type": "string",
          "description": "El valor más temprano y el más tardío (ISO); fuera de ellos, el valor es inválido y el texto de la banda se pone rojo. También limitan la rueda del año (por defecto, 100 años hacia atrás y 20 hacia adelante)."
        },
        {
          "name": "minuteStep",
          "type": "1 | 5 | 10 | 15 | 30",
          "default": "1",
          "description": "Los minutos entre dos opciones de la rueda de minutos. Las flechas van de opción en opción, y un minuto que se escribe entre dos se ajusta a la más cercana."
        },
        {
          "name": "hourCycle",
          "type": "12 | 24",
          "description": "Un reloj de 12 o de 24 horas. Por defecto, el de la configuración regional: 24 en español (`es`); 12 en español de México (`es-MX`) y en inglés de Estados Unidos."
        },
        {
          "name": "locale",
          "type": "string",
          "description": "El orden de las ruedas, los nombres de los meses y el reloj (a.m./p.m. sólo donde el idioma usa un reloj de 12 horas). Por defecto, el idioma de la página."
        },
        {
          "name": "unavailable",
          "type": "DateMatchers",
          "description": "Fechas que no se pueden elegir, como en el Calendar de UI SDK."
        },
        {
          "name": "intro",
          "type": "boolean",
          "default": "true",
          "description": "Las ruedas entran girando una tras otra la primera vez que se ve el selector."
        },
        {
          "name": "controller",
          "type": "DateInputController",
          "description": "El controlador de UI SDK, para fijar o borrar el valor, o darle el foco al selector, desde otro lugar: las ruedas giran hasta un valor fijado así."
        },
        {
          "name": "name / form / required / disabled / readOnly",
          "type": "UI SDK Date Input",
          "description": "Como en el Date Input de UI SDK: el formulario envía el valor ISO bajo `name`."
        }
      ]
    },
    {
      "type": "h",
      "text": "Accesibilidad"
    },
    {
      "type": "list",
      "items": [
        "Es el grupo de controles `spinbutton` de UI SDK, que toma su nombre de la etiqueta de su Field o de `aria-label`: cada rueda es el input de su segmento, con el nombre de su unidad, y se lee con su valor.",
        "Tab pasa de rueda en rueda; las flechas, Re Pág y Av Pág, Inicio y Fin, y los dígitos cambian la que tiene el foco, y la rueda gira hasta lo que fijan.",
        "En un celular, presionar hace girar la rueda y no abre el teclado.",
        "Con movimiento reducido, las ruedas van de inmediato a su opción y sólo aparecen con un fundido."
      ]
    }
  ]
}

export default page
