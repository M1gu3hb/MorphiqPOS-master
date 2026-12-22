# Licencia de React Bits · Sound Lab

Los sonidos de MorphiqPOS son de **React Bits · Sound Lab**, de David Haz. Se usan como parte de esta aplicación,
que es lo que su licencia permite; no se venden ni se reparten por separado.

## Qué se copió y de dónde

- **Fuente:** el registro de shadcn de React Bits, `https://reactbits.dev/r/SoundEngine-TS.json` (el motor) y
  `https://reactbits.dev/r/Sound<Nombre>-TS.json` (cada sonido).
- **Versión:** repositorio `DavidHDev/react-bits`, rama `main`, commit
  `6d8aba2fb120c47160fa415418daff032386372a` (16 de diciembre de 2026, 15:29 +02:00). Los JSON del registro
  publicado son idénticos byte por byte a `public/r/*.json` de ese commit.
- **Fecha en que se copió:** 17 de diciembre de 2026.
- **Cómo:** se copió el contenido de cada archivo del registro tal cual, sin cambiar nada, a
  `src/sonido/sound-lab/` (64 archivos: `react-bits-sound.ts` y 63 sonidos). Nada de Sound Lab se edita: el
  POS los carga y los afina sólo con las perillas del propio motor (`Tune`: volumen, tono, variación).
- **Los 63 sonidos:** advance, arrive, bead, bloom, boop, breeze, callout, check, chiclet, chime, clasp, coin,
  daylight, dawn, dew, dispatch, dusk, felt, flick, fold, glide, glimmer, halo, hint, hold, keycap, lantern,
  leaf, level, mark, marble, nib, nightfall, notch, nudge, pebble, ping, place, pluck, plush, popover, puff,
  rebound, receipt, release, retreat, roll, rocker, seal, settle, shake, shrug, signal, snap, stack, sweep, tab,
  thock, tine, tink, unclasp, undo, unfold.

Para actualizar: volver a copiar los mismos archivos del registro, anotar aquí el commit nuevo y comprobar que
son idénticos al JSON.

## Texto de la licencia

Copiado de `LICENSE.md` del mismo commit:

---

MIT + Commons Clause License Condition v1.0

Copyright (c) 2026 David Haz

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, and distribute the Software **as part of an application, website, or product**, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

## Commons Clause Restriction

You may use this Software, including for any commercial purpose, **so long as you do not sell, sublicense, or redistribute the components themselves-whether alone, in a bundle, or as a ported version.**

The same restriction covers the React Bits tools (Background Studio, Texture Lab, Shape Magic, Center Stage, Sound Lab and any tools added later) and the sounds in the sound library. **You may not sell, sublicense, or redistribute the tools or the sounds themselves, or offer the tools or a substantially similar copy of them as a hosted service-whether alone, in a bundle, or as a ported version.**

What you make with the tools is yours to use. You can use exported code, images, videos, and audio files in any personal or commercial application, website, or product, including paid ones. **You may not sell or redistribute the exports on their own, either individually or as the product itself, such as a sound, texture, background, or template pack.**

## No Warranty

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
