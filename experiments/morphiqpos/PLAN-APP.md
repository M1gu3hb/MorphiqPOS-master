# MorphiqPOS en el teléfono · Plan

17 de diciembre de 2026. Es un plan: para escribirlo no se instaló nada, no se agregó manifiesto ni service worker y
el POS no cambió. Las fuentes se consultaron ese día y van al final, numeradas: [n].

> **Dónde va.** El paso 1 (la PWA) ya está hecho y el paso 2 ya tiene su herramienta: Panel → «Este aparato». Lo
> que se hizo y lo que se eligió distinto de este plan está en «El camino». «Lo que hay hoy» describe el POS de
> antes de la PWA.

## En corto

1. **Primero, PWA.** Es la misma web de hoy, instalable en Android y en iPhone, con su ícono y sin barra de
   navegador. Cubre lo que piden casi todas las pantallas: pantalla encendida, cámara para QR, avisos, compartir y
   pantalla completa. Se actualiza sola al publicar en Vercel.
2. **Después, pruebas en teléfonos de verdad.** Deciden lo que no se puede saber desde aquí: si el vidrio y el
   fondo van fluidos en el Safari de un iPhone, si un turno de ocho horas cabe en la batería, cómo suena con el
   interruptor de silencio y si la sesión sobrevive una semana.
3. **Y sólo si las pruebas lo piden**, uno de estos dos:
   - El *wrapper* `morphiq-pos-apps`, que ya existe para Windows y Android, si lo que falta es hardware.
   - Un prototipo nativo de una o dos pantallas (Cobrar y Mesas) en iOS 26, si lo que falta es tacto o fluidez.

La impresora y el cajón ya están resueltos donde se cobra: en la caja, con el `.exe` o el `.apk`. El teléfono del
mesero no necesita imprimir. Por eso la PWA basta para empezar.

## Lo que hay hoy

- **El POS web** (`experiments/morphiqpos`, ruta `/morphiqpos`, en Vercel):
  - No tiene manifiesto ni service worker.
  - De las APIs del aparato usa sólo pantalla completa (`site/pantalla-completa.tsx`), el portapapeles (exportar
    e importar la personalización) y Web Audio, para el sonido.
  - La impresión del ticket y del corte es una escena: todavía no le habla a `window.MorphiqApp`.
- **El wrapper** `M1gu3hb/morphiq-pos-apps` (último commit `37ec070`, 17 de noviembre de 2026, versión 1.0.2):
  - **Windows:** Electron 45.3.2 (`.exe`).
  - **Android:** Capacitor 7.6.10 con un plugin propio en Kotlin (`.apk`).
  - **Las dos** abren el POS de producción del cliente a pantalla completa y exponen el puente `window.MorphiqApp`
    v1:
    - imprimir por spooler, driver, red 9100, USB, Bluetooth SPP (incluida la InnerPrinter de los Sunmi) o serie;
    - abrir el cajón;
    - diagnóstico, ajustes del aparato y actualización desde GitHub Releases;
    - reimprimir el último ticket sin internet;
    - en Windows 1.0.2, guardar el PDF del corte.
  - **No hay app de iPhone.**
  - Capacitor va hoy en la 9.2.0 (npm, 16 de diciembre de 2026) [24]: el `.apk` está dos versiones mayores atrás.

## Qué pediría cada pantalla del teléfono

| Pantalla | Recurso | Para qué |
| --- | --- | --- |
| Todas | Háptica | Que el toque se sienta, al mismo paso que el sonido: un golpe por cada `momento()` según su peso (control, acción, hito). |
| Todas | Instalar y pantalla completa | Abrir como app, sin barra del navegador, con el ícono de la marca. |
| Mesas | Cámara (QR) | Abrir o unir una mesa escaneando el QR pegado en ella. |
| Mesas | Avisos | «Mesa 14 llama» cuando el mesero tiene el teléfono en la bolsa. |
| Orden | Háptica | Cada platillo que entra a la comanda. |
| Cocina | Pantalla encendida | La tableta de cocina no se apaga en todo el turno. |
| Cocina | Orientación | Horizontal fija en la tableta de la pared. |
| Cocina | Avisos | Comanda nueva si la pantalla está en otra app. |
| Cobrar | Háptica | El teclado de cifras y el cobro hecho. |
| Cobrar | Impresora y cajón | Ticket y cajón (hoy, en la caja con el `.exe` o el `.apk`). |
| Cobrar | Compartir | «Enviar por WhatsApp» con el ticket. |
| Cobrar | NFC | Etiquetas NFC en las mesas, como el QR. Cobrar con tarjeta por NFC no es esto: ver abajo. |
| Corte | Impresora | El corte impreso. |
| Corte | Compartir | El PDF del corte al dueño. |

## Qué se puede y dónde

`PWA-Android` es Chrome en Android, instalada o no. `PWA-iPhone` es Safari en iOS, añadida a la pantalla de inicio.
*Wrapper* es `morphiq-pos-apps`: hoy sólo existe en Android y Windows; en iPhone habría que hacerlo. *Nativo* es
una app escrita para el sistema.

| Recurso | PWA-Android | PWA-iPhone | Wrapper | Nativo | Marca | Fuentes |
| --- | --- | --- | --- | --- | --- | --- |
| Háptica | Sí (`navigator.vibrate`) | No. WebKit nunca la implementó. El `<input type=checkbox switch>` da un golpe al tocarlo desde iOS 18: no es estándar y no sirve para patrones. | Sí: plugin de Capacitor o Kotlin | Sí | **PWA-Android**; en iPhone, *wrapper* o nativo | [1] [2] [3] |
| Pantalla encendida | Sí (Wake Lock) | Sí desde iOS 18.4, también instalada (antes fallaba fuera de Safari) | Sí: nativo, sin depender del WebView | Sí | **PWA-Android y PWA-iPhone** | [4] [5] |
| Cámara para QR | Sí: `getUserMedia` y `BarcodeDetector` | Cámara sí; `BarcodeDetector` sólo tras una bandera, hasta iOS 27. Se lee con WASM (ZXing). | Sí: ML Kit en Capacitor | Sí: VisionKit | **PWA-Android y PWA-iPhone** (en iPhone, con librería) | [6] [7] [25] |
| Avisos (push) | Sí | Sí desde iOS 16.4, sólo instalada y pidiendo permiso tras un toque. *Declarative Web Push* desde 18.4. | Sí: FCM o APNs | Sí | **PWA-Android y PWA-iPhone** (necesitan servidor) | [8] [9] [10] |
| Impresora Bluetooth | BLE con Web Bluetooth. Las clásicas (SPP) con Web Serial por Bluetooth, previsto en Chrome 137 y **no en el WebView**. | No | Sí: SPP/RFCOMM hoy en el `.apk` | Sí: en iOS, BLE con CoreBluetooth; SPP sólo con accesorios MFi | **PWA-Android** a medias; **sólo wrapper** para lo demás | [11] [12] [13] |
| Impresora USB | Sí (WebUSB) | No | Sí: `UsbManager` hoy en el `.apk` | Sí en Android | **PWA-Android**; en iPhone, **sólo nativo** y con accesorios MFi | [13] [14] |
| Impresora de red (9100) | No: la web no abre sockets TCP | No | Sí: hoy en las dos apps | Sí | **Sólo wrapper** | contrato del puente |
| NFC (etiquetas) | Sí (Web NFC, NDEF) | No (Safari se opone) | Sí: Android NFC; iOS Core NFC | Sí | **PWA-Android** | [15] |
| Cobrar con tarjeta por NFC | No | No | Sólo con el SDK del procesador | Sí: Tap to Pay, con procesador | **Sólo nativo** | — |
| Orientación fija | Sí: instalada o en pantalla completa | Los datos se contradicen (caniuse lo da por bueno desde 16.4; web-features y Safari 16.4 dicen que no) | Sí | Sí | **PWA-Android**; en iPhone, **wrapper o nativo** | [16] [17] |
| Compartir | Sí (Web Share, con archivos) | Sí (Web Share) | Sí | Sí | **PWA-Android y PWA-iPhone** | [18] |
| Recibir lo compartido | Sí, instalada (`share_target`) | No | Sí | Sí | **PWA-Android** | [18] [19] |
| Instalar | Sí | Sí. Desde iOS 26 todo lo que se añade a la pantalla de inicio abre como web app. En la UE se mantuvo (marzo de 2024). | Archivo `.apk` o tienda | Tienda | **PWA-Android y PWA-iPhone** | [20] [21] |
| Sin internet | Service worker | Service worker | La pantalla «Sin internet» y reimprimir el último ticket ya existen | Sí | **Los cuatro** | contrato del puente |
| Vidrio líquido | El kit (CSS, SVG y WebGL), igual en todos | El kit; el vidrio del sistema no está al alcance de la web | El kit dentro del WebView | iOS 26: `.glassEffect()` y `GlassEffectContainer` de verdad | El del sistema es **sólo nativo** | [22] |

Dos cosas que la tabla no dice:

- **En iPhone, la app instalada guarda aparte de Safari.** Cookies y `localStorage` de la app de pantalla de
  inicio no son los de Safari [23]. El candado del laboratorio (cookie `__Host-morphiq-gate`) se tendría que abrir
  dentro de la app instalada, y las preferencias empiezan de cero ahí. El tope de 7 días de WebKit para lo que se
  escribe desde JavaScript ha tocado también a estas apps; qué se borra y cuándo cambia entre versiones [23].
  Hay que medirlo en un iPhone.
- **El WebView del `.apk` no es Chrome.** Web Serial por Bluetooth deja fuera al WebView [12], y lo mismo pasa con
  otras APIs de hardware. Por eso el *wrapper* resuelve el hardware en nativo y lo expone por el puente. Es la
  regla que conviene seguir para la háptica y la pantalla encendida.

## PWA, wrapper o nativo

| | PWA | Wrapper (`morphiq-pos-apps`) | Nativo |
| --- | --- | --- | --- |
| Código de las pantallas | Este, sin copias | Este, dentro del WebView | Nuevo, por pantalla |
| Actualizar | Al publicar en Vercel | La web, igual; la app sólo cuando cambia lo nativo (GitHub Releases) | Cada versión pasa por la tienda |
| Hardware | Lo de la tabla (Android mucho, iPhone poco) | Todo lo que se agregue al puente | Todo |
| Tacto en iPhone | Sin háptica | Con háptica | Con háptica y el vidrio del sistema |
| Fluidez | La del navegador: por medir en iPhone | La del WebView: Chrome del sistema en Android, WKWebView en iPhone | La mejor |
| Distribución en iPhone | Añadir a inicio | App Store: una web envuelta puede rechazarse por la regla 4.2 («funcionalidad mínima») si no aporta más que el sitio [26] | App Store |
| Costo | Bajo: manifiesto, service worker, íconos y capas por capacidad | Medio. Hay que subir Capacitor de 7.6.10 a 9 [24]; en iPhone, un proyecto iOS nuevo. | Alto: una base de código más |
| Riesgo | Límites de WebKit | Revisión de Apple y mantener tres apps | Que las dos versiones se separen |

**Opciones nativas, por si las pruebas lo piden** (versiones de npm del 17 de diciembre de 2026; sólo se leyeron,
no se instaló nada):

- **SwiftUI en iOS 26.** `.glassEffect(_:in:)` y `GlassEffectContainer` [22]: el vidrio que se funde y se
  transforma, el mismo del sistema. Es lo más fiel, pero es sólo iPhone y en Swift.
- **`expo-glass-effect` 58.0.6** (Expo SDK 58): `GlassView` y `GlassContainer`. En iOS 26 es vidrio de verdad; en
  lo demás, un `View` normal [27]. Es la vía más corta si el prototipo se hace en React Native.
- **`@callstack/liquid-glass` 0.8.2**: el vidrio de iOS 26 en React Native 0.80 o más nuevo [28]. Android no
  tiene vidrio.
- **`react-native-liquid-glassmorphism` 1.2.1**: `UIGlassEffect` en iOS 26 y un *shader* AGSL de refracción en
  Android 13 o más nuevo, con un solo componente; pide React Native 0.83 o más nuevo. Es nuevo (junio de 2026) y de
  un solo autor: se puede probar, pero no conviene depender de él sin un respaldo.
- **`@shopify/react-native-skia` 2.14.0**: dibuja con Skia en las dos plataformas. Aquí serviría para el fondo de
  malla y sus reacciones (el equivalente de `malla.ts`), no para el vidrio de los controles.

## El camino

### 1. PWA · hecha

Se hizo lo de abajo, con estas diferencias (el detalle, en `NOTAS.md`, sección 10, al final):

- El alcance es `/morphiqpos`, sin diagonal final, para que la portada quede dentro. El manifiesto vive en
  `/morphiqpos/assets/`, fuera del candado como los archivos de `/pet`.
- Los íconos son los oficiales de la marca (ver «Marca MorphiqPOS» en `NOTAS.md`).
- La háptica tiene tres modos: «No», «Con el sonido» (lo de fábrica) y «Siempre». En el iPhone usa el truco del
  `switch`.
- La pantalla encendida se elige: «No», «En Cocina» o «Todo el turno».
- El QR lee con jsQR (JS puro, en su propio trozo) en vez de una librería WASM. Si tarda más de 1 s en el teléfono,
  se cambia por `zxing-wasm`.
- Los avisos *push* siguen esperando un *backend*, pero ya hay avisos locales: avisan mientras el POS siga abierto
  en segundo plano (comandas en Cocina, «Llamar al mesero»).
- Imprimir por el puente manda ESC/POS, con el logo y el QR como imagen (o HTML a una impresora de Windows con
  controlador). Del perfil toma las columnas, los puntos del cabezal, la página de códigos y el tipo de corte. Abre el
  cajón al cerrar el turno.

Lo planeado:

1. **Manifiesto** (`/morphiqpos/manifest.webmanifest`):
   - `name` «MorphiqPOS», `start_url` `/morphiqpos/mesas`, `scope` `/morphiqpos/` y `display` `standalone`.
   - `orientation` `any`: la tableta de cocina se fija aparte.
   - `theme_color` y `background_color`: el lila del degradado de la marca, el de la pantalla de carga.
   - Íconos de la marca: 192, 512 y uno *maskable*, y el de 180 para el iPhone.
2. **Service worker mínimo**:
   - Guarda la carcasa de la app y una pantalla «Sin internet» con la cara del POS.
   - Los datos van a la red primero y nada del candado se guarda.
   - Lleva la versión del build, para que una publicación nueva lo reemplace sin pasos extra.
3. **No registrarlo dentro del `.apk` ni del `.exe`** (`if (window.MorphiqApp) return`): ahí el modo sin internet
   ya es del *wrapper*, y dos dueños se pelearían.
4. **Capas por capacidad.** Un `capacidades()` en la web junta lo que hay: `vibrate`, `wakeLock`,
   `BarcodeDetector`, `share`, `bluetooth`, `usb`, `NDEFReader` y `window.MorphiqApp`. Sobre eso:
   - **`momento()` suma la háptica** junto al sonido y al fondo, por peso: control 8 ms, acción 16 ms, hito
     `[12, 60, 24]`. Va con su opción en el panel, «Vibración», y respeta el silencio del sonido.
   - **Cocina pide pantalla encendida** y la vuelve a pedir al regresar a la pestaña (`visibilitychange`).
   - **«Enviar por WhatsApp» usa `navigator.share`** con el ticket como imagen o PDF donde se pueda.
   - **La cámara para QR** usa `BarcodeDetector` en Android y una librería WASM en iPhone; se carga sólo al abrirla.
5. **Avisos push**: necesitan servidor (VAPID y suscripciones). Quedan para cuando el POS tenga *backend*. En
   iPhone se piden sólo instalada y tras un toque [8].
6. **Imprimir desde la web**: si existe `window.MorphiqApp`, el ticket y el corte salen por el puente (el contrato
   ya lo permite); si no, la escena de hoy, o el diálogo del navegador en Windows.

### 2. Pruebas en teléfonos reales

**Con qué.** En cada aparato, Panel → «Este aparato»:

- arriba, instalar la app;
- una fila por función, cada una con su «Probar»;
- al final, «Copiar el informe», que da el texto para pegar junto a la tabla de abajo.

La fluidez, la batería y la latencia se miden por fuera, como dice la tabla.

Aparatos:

- un iPhone con iOS 26, en Safari e instalado;
- un iPad;
- un Android de gama media con Chrome;
- un Sunmi V2 Pro (o la caja Android del cliente) con el `.apk`;
- la PC de la caja con el `.exe`.

| Prueba | Cómo se mide | Pasa si |
| --- | --- | --- |
| Fluidez del vidrio y del fondo WebGL | Línea de tiempo del inspector (Safari) y depuración remota (Chrome) al recorrer Mesas y Orden, y en la escena del cobro | ≥ 55 fps sostenidos; 120 Hz donde haya ProMotion sin saltos |
| Un turno en la batería | Ocho horas con el recorrido del bloque 6 cada media hora; el fondo en WebGL y luego en CSS | Termina el turno con batería y sin calentarse en la mano |
| Primer toque y latencia | Grabación a 240 fps del dedo y la pantalla | Responde en el mismo cuadro del toque; sin zoom por doble toque |
| Sonido | Con el interruptor de silencio puesto y quitado, con audífonos Bluetooth | Que se entienda qué hace el silencio; si no, `navigator.audioSession` en iPhone |
| Háptica | Android: `vibrate` por peso. iPhone: el truco del `switch`. | Android se siente; en iPhone se decide si el truco vale o hace falta lo nativo |
| Pantalla encendida | 30 min en Cocina, instalada, sin tocar | No se apaga |
| QR | Diez QR de mesa con luz de restaurante | Lee en menos de 1 s |
| Push | Instalada en iPhone y en Android | Llega con la pantalla bloqueada |
| Impresora | Una BLE con Web Bluetooth (Chrome) y la misma por el `.apk` | Decide si Android necesita el `.apk` para imprimir o basta Chrome |
| La sesión | Abrir el candado en la app instalada, no usarla 8 días | Sigue abierta y con la personalización |
| Bordes del teléfono | Isla dinámica, indicador de inicio y barra de estado en modo `standalone` | Nada tapado; la barra flotante respeta el área segura |
| Orientación | Fijar horizontal en la tableta de cocina | Android sí; en iPad se anota |

### 3. Qué resultado lleva a qué camino

- **Si en iPhone todo pasa, menos la háptica y la impresión directa** → la PWA se queda en iPhone. Imprime la caja
  (`.exe` o `.apk`); el mesero no imprime. No se hace nada nativo.
- **Si el iPhone tiene que imprimir o abrir el cajón** (una caja con iPad, por ejemplo) → *wrapper* de iOS con
  Capacitor 9 y el mismo puente. Antes se revisan la regla 4.2 y la distribución como app privada del cliente.
- **Si la háptica en iPhone resulta indispensable** y el truco del `switch` no alcanza → el mismo *wrapper* de iOS,
  con la háptica en el puente.
- **Si el vidrio o el fondo no van fluidos en el Safari del iPhone**, o se quiere el vidrio del sistema para los
  videos → prototipo nativo de **Cobrar y Mesas**, en SwiftUI o en Expo con `expo-glass-effect`. Se compara lado a
  lado con la web en el mismo iPhone y se graba. Si gana por mucho, se decide si vale una app.
- **En Android**: la PWA para los teléfonos de los meseros; el `.apk` donde hay impresora o cajón. Antes de sumar
  plugins se sube Capacitor de 7.6.10 a 9.

## Cómo conviven la PWA, el `.exe` y el `.apk`

- **Una sola web.** Las pantallas se escriben una vez. La página pregunta por `window.MorphiqApp`: si está, imprime
  directo y abre el cajón; si no, usa lo de la web. La PWA, el `.exe` y el `.apk` muestran lo mismo.
- **Quién usa qué:**
  - La caja usa el `.exe` (Windows) o el `.apk` (Android con impresora y cajón).
  - Cocina usa una tableta con la PWA instalada, o el `.apk` si imprime comandas.
  - Los meseros usan la PWA en su teléfono.
- **Sin ofrecer instalar dos veces.** Dentro del `.exe` o del `.apk` no aparece «Instalar app». En la PWA instalada
  (`display-mode: standalone`) tampoco.
- **El puente crece sin romper nada.** Lo nuevo entra por `capacidades` (el contrato ya lo prevé desde Windows
  1.0.2), con nombres como `'haptica'`, `'pantallaEncendida'` y `'qr'`. Una app vieja sin esa capacidad sigue
  funcionando y la web usa lo suyo.
- **Actualizaciones.**
  - La web se publica en Vercel y llega a todos: PWA, `.exe` y `.apk`.
  - El `.exe` y el `.apk` se actualizan desde GitHub Releases sólo cuando cambia su parte nativa.
  - El service worker no corre dentro de ellos (paso 3 del camino).

## Fuentes (consultadas el 17 de diciembre de 2026)

1. W3C, *Vibration API*, informe de implementación (WebKit: no implementado). <https://w3c.github.io/vibration/reports/implementation.html>
2. MDN, `Navigator.vibrate()`. <https://developer.mozilla.org/en-US/docs/Web/API/Navigator/vibrate>
3. Apple, *Safari 18 Release Notes* (háptica de `<input type=checkbox switch>` en iOS); WebKit, *An HTML Switch Control*. <https://developer.apple.com/documentation/safari-release-notes/safari-18-release-notes> · <https://webkit.org/?p=15054>
4. Apple, *Safari 18.4 Release Notes* (Wake Lock en web apps de pantalla de inicio). <https://developer.apple.com/documentation/safari-release-notes/safari-18_4-release-notes>
5. WebKit Bugzilla 254545 (Wake Lock fuera de Safari). <https://bugs.webkit.org/show_bug.cgi?id=254545>
6. caniuse, `BarcodeDetector`. <https://caniuse.com/mdn-api_barcodedetector>
7. MDN, *Barcode Detection API*. <https://developer.mozilla.org/docs/Web/API/Barcode_Detection_API>
8. WebKit, *Web Push for Web Apps on iOS and iPadOS*. <https://webkit.org/?p=13878>
9. Apple, *Sending web push notifications in web apps and browsers*. <https://developer.apple.com/documentation/usernotifications/sending-web-push-notifications-in-web-apps-and-browsers>
10. WebKit, *Meet Declarative Web Push* y *WebKit Features in Safari 18.4*. <https://webkit.org/?p=16535> · <https://webkit.org/?p=16574>
11. Chrome for Developers, *Communicating with Bluetooth devices over JavaScript*. <https://developer.chrome.com/docs/capabilities/bluetooth>
12. Chromium, *Intent to Ship: Web serial over Bluetooth on Android* (Chrome 137; el WebView queda fuera); Chrome for Developers, *Serial over Bluetooth on the web*. <https://groups.google.com/a/chromium.org/g/blink-dev/c/BqUGCcurReE> · <https://developer.chrome.com/blog/serial-over-bluetooth>
13. The Register, *Firefox Nightly Web Serial* (WebKit se opone a Web Serial, WebUSB y WebHID), 14 de abril de 2026. <https://theregister.com/2026/04/14/firefox_nightly_web_serial>
14. MDN, *WebUSB API*. <https://developer.mozilla.org/docs/Web/API/WebUSB_API>
15. Chrome for Developers, *Interact with NFC devices on Chrome for Android*; caniuse, *Web NFC* (Safari: se opone). <https://developer.chrome.com/docs/capabilities/nfc> · <https://caniuse.com/webnfc>
16. caniuse, `ScreenOrientation.lock`; web-features, *Screen orientation lock*. <https://caniuse.com/mdn-api_screenorientation_lock> · <https://web-platform-dx.github.io/web-features-explorer/features/screen-orientation-lock/>
17. MDN browser-compat-data, issue 19355 (Safari 16.4: `lock` no funciona). <https://github.com/mdn/browser-compat-data/issues/19355>
18. web.dev, *OS Integration* (Web Share y Web Share Target). <https://web.dev/learn/pwa/os-integration>
19. MDN, `share_target`. <https://developer.mozilla.org/en-US/docs/Web/Manifest/Reference/share_target>
20. WebKit, *News from WWDC25* (iOS 26: todo lo añadido a inicio abre como web app); heise, *iOS 26: changed web app behaviour*. <https://webkit.org/?p=16993> · <https://heise.de/-10749652>
21. MacRumors, *Apple Walks Back Decision to Disable Home Screen Web Apps in the EU*, 1 de marzo de 2024. <https://www.macrumors.com/2024/03/01/apple-walks-back-decision-to-disable-eu-web-apps/>
22. Apple, `glassEffect(_:in:)` y `GlassEffectContainer`. <https://developer.apple.com/documentation/swiftui/view/glasseffect(_:in:)> · <https://developer.apple.com/documentation/swiftui/glasseffectcontainer>
23. WebKit Bugzilla 181849 (las apps de inicio no comparten almacenamiento con Safari) y 237350 (el tope de 7 días); WebKit, *Updates to Storage Policy*. <https://bugs.webkit.org/show_bug.cgi?id=181849> · <https://bugs.webkit.org/show_bug.cgi?id=237350> · <https://webkit.org/?p=14403>
24. npm, `@capacitor/core` 9.2.0 (16 de diciembre de 2026); Capacitor, *Updating to 9.0*. <https://www.npmjs.com/package/@capacitor/core> · <https://capacitorjs.com/docs/updating/9-0>
25. npm, `@capacitor-mlkit/barcode-scanning` 9.0.0. <https://www.npmjs.com/package/@capacitor-mlkit/barcode-scanning>
26. Apple, *App Review Guidelines* (4.2, funcionalidad mínima) y foros de desarrolladores sobre apps WebView rechazadas. <https://developer.apple.com/app-store/review/guidelines/#minimum-functionality> · <https://developer.apple.com/forums/thread/829592>
27. Expo, *GlassEffect* (`expo-glass-effect` 58.0.6). <https://docs.expo.dev/versions/latest/sdk/glass-effect/>
28. npm, `@callstack/liquid-glass` 0.8.2, `react-native-liquid-glassmorphism` 1.2.1 y `@shopify/react-native-skia` 2.14.0. <https://www.npmjs.com/package/@callstack/liquid-glass> · <https://www.npmjs.com/package/react-native-liquid-glassmorphism> · <https://www.npmjs.com/package/@shopify/react-native-skia>
