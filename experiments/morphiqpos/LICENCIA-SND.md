# Licencia de SND · SND02 «piano»

Los sonidos de la familia «Seda» de MorphiqPOS son del kit **SND02 «piano»** de **SND** (https://snd.dev, de Dentsu Inc.),
que en el sitio se acredita a la música **Ayako Taniguchi** (https://ayakotaniguchi.jp/). Se usan como parte de esta
aplicación, procesados, que es lo que sus términos de uso permiten; no se venden ni se reparten por separado.
Este archivo es el crédito que los términos piden, si se puede, junto con el enlace al sitio: https://snd.dev.

Los sonidos propios de Apple no se usan en ninguna familia.

## Qué se copió y de dónde

- **Fuente:** https://snd.dev · descarga `https://snd.dev/assets/sounds/SND02_piano.zip` (carpeta `SND02_piano/`,
  27 WAV mono de 16 bits a 44.1 kHz).
- **Fecha en que se bajó:** 18 de diciembre de 2026.
- **Cómo:** se copiaron 25 de los 27 archivos a `assets/sonidos/seda/`, con el nombre de abajo, y se les hizo lo que dice
  «Qué se les hizo». No se usan `swipe_01` ni `swipe_05` (son los más brillantes).
- **Qué se copió → cómo se llama aquí** (todo en `assets/sonidos/seda/`, con extensión `.wav`):

  | En el kit (`SND02_piano/`) | Aquí |
  | --- | --- |
  | `tap_01` … `tap_05` | `tap-1` … `tap-5` |
  | `type_01` … `type_05` | `type-1` … `type-5` |
  | `swipe_02`, `swipe_03`, `swipe_04` | `swipe-1`, `swipe-2`, `swipe-3` |
  | `button` | `button` |
  | `select` | `select` |
  | `caution` | `caution` |
  | `disabled` | `disabled` |
  | `notification` | `notification` |
  | `celebration` | `celebration` |
  | `toggle_on` | `toggle-on` |
  | `toggle_off` | `toggle-off` |
  | `transition_up` | `transition-up` |
  | `transition_down` | `transition-down` |
  | `progress_loop` | `progress` |
  | `ringtone_loop` | `ringtone` |

- **También se revisaron y no se usan:** los otros dos kits de SND, **SND01 «sine»** y **SND03 «industrial»** (mismos términos).

## Qué se les hizo

Con ffmpeg y un guion propio, una sola vez, a cada archivo:

- pasado a mono, 32 kHz y 16 bits (WAV PCM);
- recortado el silencio de los lados (lo que queda por debajo de −52 dB respecto al pico);
- el pico normalizado a −3 dBFS;
- 1 ms de entrada y 30 ms de salida para que no truenen.

Bajar a 32 kHz quita lo que hubiera arriba de 16 kHz; fuera de eso no se cambió el timbre ni la forma. Los archivos de `assets/sonidos/seda/` están, pues, procesados respecto de los del kit.

Al sonar, el motor del POS los afina sin tocar el archivo (`src/sonido/muestras.ts`): sonoridad pareja, tono, un ataque más
suave, una cola más corta, un filtro que redondea y una sala corta. Lo que lleva cada uno está en `src/sonido/biblioteca.ts`;
qué suena en cada momento, en `src/sonido/familias/seda.ts`.

## Por qué se puede usar

Los términos permiten el uso comercial sin avisar; prohíben redistribuir o vender los materiales por sí solos y sin procesar,
y usarlos sin procesar como logotipo sonoro de una marca. Aquí van dentro de la aplicación, procesados, y no se ofrecen para
descarga por separado. Los términos piden, si se puede, dar crédito o enlazar el sitio: este archivo es ese crédito.

Para actualizar: volver a bajar el kit, comparar los términos de https://snd.dev con el texto de abajo (pueden cambiar sin
previo aviso), anotar aquí la fecha nueva y volver a preparar los archivos con el mismo guion.

## Texto de los términos

Copiado de https://snd.dev el 18 de diciembre de 2026, en inglés, tal como está (en el sitio, la ventana de descarga los
titula «Terms of Service»; el texto dice «Terms of Use»):

```text
All the UI sound assets on this website (hereinafter referred to as the "the materials") are made available for free personal, business, commercial, and non-commercial uses under the Terms of Use.
You do not need to notify us of your use of the materials. However, we would appreciate it if you could link or credit this site to the extent possible so that more people can learn about it.

The following acts are prohibited when using the materials.
・Redistributing or selling the materials by itself as unprocessed.
・Using the materials as a sound logo in an unprocessed form as a trademark (including trademark registration).
Use of the materials is prohibited for purposes that are:
・Against the laws and regulations of the public order and good morals.
・Associated with any political, religious, anti-social, or illegal activities.
・Otherwise judged inappropriate by the copyright holder or operator of website Dentsu Inc. (hereinafter referred to as "the company")

Copyrights
The materials may be used free of charge, but the copyright and all other intellectual property rights belong to the credited sound designer (author) or the company.

Disclaimer
The company shall not be liable for any trouble or damage caused by the use of the materials, unless the company is intentionally or grossly negligent.
In the event that the use of the materials violates or is deemed by the company to violate any of the prohibited items, the use of the materials may be suspended.
In the event that a user causes damage to the company due to an act in violation of these Terms of Use.
The user shall be required to compensate for all damages.

The provisions of these Terms of Use are subject to change without prior notice.
```

Aviso que el sitio pone junto al botón de descarga:

```text
Be sure to read the Terms of Use before downloading the data. You may freely use the downloaded materials without permission from the copyright holder, as long as you do not engage in any of the prohibited acts stipulated in the Terms and Conditions of Use.
```

Descripción del kit en el sitio (de donde sale el crédito):

```text
All sounds are played with a Steinway grand piano. Not only by usual techniques, but also experimental techniques such as hammering and scratching surface. Simple but with rich lustrous sound asset that only live instruments can provide.

Ayako Taniguchi, Musician
```
