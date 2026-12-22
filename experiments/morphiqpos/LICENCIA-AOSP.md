# Licencia de AOSP · sonidos de Android

Los sonidos de la familia «Cine» de MorphiqPOS son sonidos de sistema de **Android**, del **Android Open Source Project
(AOSP)**. Se usan como parte de esta aplicación, modificados, bajo la **Apache License 2.0**, que es lo que esa licencia
permite. Su texto completo y el aviso de derechos están más abajo.

Los sonidos propios de Apple no se usan en ninguna familia.

## Qué se copió y de dónde

- **Fuente:** `https://android.googlesource.com/platform/frameworks/base`, carpeta `data/sounds/`.
- **Versión:** rama `main`, commit `1cdfff555f4a21f71ccc978290e2e212e2f8b168` (26 de marzo de 2025).
- **Fecha en que se bajó:** 18 de diciembre de 2026.
- **Licencia:** Apache License 2.0.
- **Cómo:** se copiaron 28 archivos OGG de `data/sounds/` a `assets/sonidos/cine/` (ya como WAV, con el nombre de abajo), y se
  les hizo lo que dice «Qué se les hizo».
- **Origen → archivo aquí** (rutas dentro de `data/sounds/`; los archivos de aquí van en `assets/sonidos/cine/`, con extensión `.wav`):

  | Origen en `data/sounds/` | Aquí |
  | --- | --- |
  | `effects/ogg/Effect_Tick_48k.ogg` | `tick` |
  | `effects/ogg/KeypressStandard_48k.ogg` | `keypress-standard` |
  | `effects/ogg/KeypressDelete_48k.ogg` | `keypress-delete` |
  | `effects/ogg/KeypressSpacebar_48k.ogg` | `keypress-spacebar` |
  | `effects/ogg/KeypressReturn_48k.ogg` | `keypress-return` |
  | `effects/ogg/KeypressInvalid_48k.ogg` | `keypress-invalid` |
  | `effects/ogg/Trusted_48k.ogg` | `trusted` |
  | `effects/ogg/Lock_48k.ogg` | `lock` |
  | `effects/ogg/Unlock_48k.ogg` | `unlock` |
  | `effects/ogg/InCallNotification_48k.ogg` | `in-call` |
  | `effects/ogg/Undock.ogg` | `undock` |
  | `effects/ogg/Dock.ogg` | `dock` |
  | `effects/material/ogg/WirelessChargingStarted_48k.ogg` | `wireless-charging` |
  | `effects/ogg/NFCInitiated.ogg` | `nfc-initiated` |
  | `effects/ogg/NFCFailure.ogg` | `nfc-failure` |
  | `effects/ogg/NFCTransferInitiated.ogg` | `nfc-transfer-initiated` |
  | `effects/ogg/NFCTransferComplete.ogg` | `nfc-transfer-complete` |
  | `notifications/material/ogg/Ariel_48k.ogg` | `ariel` |
  | `notifications/material/ogg/Carme_48k.ogg` | `carme` |
  | `notifications/material/ogg/Ceres_48k.ogg` | `ceres` |
  | `notifications/material/ogg/Elara_48k.ogg` | `elara` |
  | `notifications/material/ogg/Europa_48k.ogg` | `europa` |
  | `notifications/material/ogg/Iapetus_48k.ogg` | `iapetus` |
  | `notifications/material/ogg/Io_48k.ogg` | `io` |
  | `notifications/material/ogg/Rhea_48k.ogg` | `rhea` |
  | `notifications/material/ogg/Salacia_48k.ogg` | `salacia` |
  | `notifications/material/ogg/Tethys_48k.ogg` | `tethys` |
  | `notifications/material/ogg/Titan_48k.ogg` | `titan` |

## Qué se les hizo

Los 28 archivos de `assets/sonidos/cine/` **están modificados** respecto de los de AOSP (sección 4(b) de la licencia). Con
ffmpeg y un guion propio, una sola vez, a cada archivo:

- pasado a mono, 32 kHz y 16 bits (WAV PCM);
- recortado el silencio de los lados (lo que queda por debajo de −52 dB respecto al pico);
- el pico normalizado a −3 dBFS;
- 1 ms de entrada y 30 ms de salida para que no truenen.

Bajar a 32 kHz quita lo que hubiera arriba de 16 kHz; fuera de eso no se cambió el timbre ni la forma. Al sonar, el motor del POS los afina sin tocar el archivo (`src/sonido/muestras.ts`):
sonoridad pareja, tono, un ataque más suave, una cola más corta, un filtro que redondea y una sala corta. Lo que lleva cada
uno está en `src/sonido/biblioteca.ts`; qué suena en cada momento, en `src/sonido/familias/cine.ts`.

Para actualizar: volver a bajar los mismos archivos del commit nuevo, anotar aquí el commit y la fecha, volver a prepararlos con
el mismo guion y comprobar que el aviso y la licencia de abajo siguen siendo los de ese commit.

## Aviso de derechos

Del archivo `NOTICE` de Android, sólo el aviso que corresponde a este código (sección 4(d) de la licencia):

```text
   =========================================================================
   ==  NOTICE file corresponding to the section 4 d of                    ==
   ==  the Apache License, Version 2.0,                                   ==
   ==  in this case for the Android-specific code.                        ==
   =========================================================================

Android Code
Copyright 2005-2008 The Android Open Source Project

This product includes software developed as part of
The Android Open Source Project (http://source.android.com).
```

## Texto de la licencia

Apache License, Version 2.0, completa y sin cambios:

```text

                                 Apache License
                           Version 2.0, January 2004
                        http://www.apache.org/licenses/

   TERMS AND CONDITIONS FOR USE, REPRODUCTION, AND DISTRIBUTION

   1. Definitions.

      "License" shall mean the terms and conditions for use, reproduction,
      and distribution as defined by Sections 1 through 9 of this document.

      "Licensor" shall mean the copyright owner or entity authorized by
      the copyright owner that is granting the License.

      "Legal Entity" shall mean the union of the acting entity and all
      other entities that control, are controlled by, or are under common
      control with that entity. For the purposes of this definition,
      "control" means (i) the power, direct or indirect, to cause the
      direction or management of such entity, whether by contract or
      otherwise, or (ii) ownership of fifty percent (50%) or more of the
      outstanding shares, or (iii) beneficial ownership of such entity.

      "You" (or "Your") shall mean an individual or Legal Entity
      exercising permissions granted by this License.

      "Source" form shall mean the preferred form for making modifications,
      including but not limited to software source code, documentation
      source, and configuration files.

      "Object" form shall mean any form resulting from mechanical
      transformation or translation of a Source form, including but
      not limited to compiled object code, generated documentation,
      and conversions to other media types.

      "Work" shall mean the work of authorship, whether in Source or
      Object form, made available under the License, as indicated by a
      copyright notice that is included in or attached to the work
      (an example is provided in the Appendix below).

      "Derivative Works" shall mean any work, whether in Source or Object
      form, that is based on (or derived from) the Work and for which the
      editorial revisions, annotations, elaborations, or other modifications
      represent, as a whole, an original work of authorship. For the purposes
      of this License, Derivative Works shall not include works that remain
      separable from, or merely link (or bind by name) to the interfaces of,
      the Work and Derivative Works thereof.

      "Contribution" shall mean any work of authorship, including
      the original version of the Work and any modifications or additions
      to that Work or Derivative Works thereof, that is intentionally
      submitted to Licensor for inclusion in the Work by the copyright owner
      or by an individual or Legal Entity authorized to submit on behalf of
      the copyright owner. For the purposes of this definition, "submitted"
      means any form of electronic, verbal, or written communication sent
      to the Licensor or its representatives, including but not limited to
      communication on electronic mailing lists, source code control systems,
      and issue tracking systems that are managed by, or on behalf of, the
      Licensor for the purpose of discussing and improving the Work, but
      excluding communication that is conspicuously marked or otherwise
      designated in writing by the copyright owner as "Not a Contribution."

      "Contributor" shall mean Licensor and any individual or Legal Entity
      on behalf of whom a Contribution has been received by Licensor and
      subsequently incorporated within the Work.

   2. Grant of Copyright License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      copyright license to reproduce, prepare Derivative Works of,
      publicly display, publicly perform, sublicense, and distribute the
      Work and such Derivative Works in Source or Object form.

   3. Grant of Patent License. Subject to the terms and conditions of
      this License, each Contributor hereby grants to You a perpetual,
      worldwide, non-exclusive, no-charge, royalty-free, irrevocable
      (except as stated in this section) patent license to make, have made,
      use, offer to sell, sell, import, and otherwise transfer the Work,
      where such license applies only to those patent claims licensable
      by such Contributor that are necessarily infringed by their
      Contribution(s) alone or by combination of their Contribution(s)
      with the Work to which such Contribution(s) was submitted. If You
      institute patent litigation against any entity (including a
      cross-claim or counterclaim in a lawsuit) alleging that the Work
      or a Contribution incorporated within the Work constitutes direct
      or contributory patent infringement, then any patent licenses
      granted to You under this License for that Work shall terminate
      as of the date such litigation is filed.

   4. Redistribution. You may reproduce and distribute copies of the
      Work or Derivative Works thereof in any medium, with or without
      modifications, and in Source or Object form, provided that You
      meet the following conditions:

      (a) You must give any other recipients of the Work or
          Derivative Works a copy of this License; and

      (b) You must cause any modified files to carry prominent notices
          stating that You changed the files; and

      (c) You must retain, in the Source form of any Derivative Works
          that You distribute, all copyright, patent, trademark, and
          attribution notices from the Source form of the Work,
          excluding those notices that do not pertain to any part of
          the Derivative Works; and

      (d) If the Work includes a "NOTICE" text file as part of its
          distribution, then any Derivative Works that You distribute must
          include a readable copy of the attribution notices contained
          within such NOTICE file, excluding those notices that do not
          pertain to any part of the Derivative Works, in at least one
          of the following places: within a NOTICE text file distributed
          as part of the Derivative Works; within the Source form or
          documentation, if provided along with the Derivative Works; or,
          within a display generated by the Derivative Works, if and
          wherever such third-party notices normally appear. The contents
          of the NOTICE file are for informational purposes only and
          do not modify the License. You may add Your own attribution
          notices within Derivative Works that You distribute, alongside
          or as an addendum to the NOTICE text from the Work, provided
          that such additional attribution notices cannot be construed
          as modifying the License.

      You may add Your own copyright statement to Your modifications and
      may provide additional or different license terms and conditions
      for use, reproduction, or distribution of Your modifications, or
      for any such Derivative Works as a whole, provided Your use,
      reproduction, and distribution of the Work otherwise complies with
      the conditions stated in this License.

   5. Submission of Contributions. Unless You explicitly state otherwise,
      any Contribution intentionally submitted for inclusion in the Work
      by You to the Licensor shall be under the terms and conditions of
      this License, without any additional terms or conditions.
      Notwithstanding the above, nothing herein shall supersede or modify
      the terms of any separate license agreement you may have executed
      with Licensor regarding such Contributions.

   6. Trademarks. This License does not grant permission to use the trade
      names, trademarks, service marks, or product names of the Licensor,
      except as required for reasonable and customary use in describing the
      origin of the Work and reproducing the content of the NOTICE file.

   7. Disclaimer of Warranty. Unless required by applicable law or
      agreed to in writing, Licensor provides the Work (and each
      Contributor provides its Contributions) on an "AS IS" BASIS,
      WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or
      implied, including, without limitation, any warranties or conditions
      of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A
      PARTICULAR PURPOSE. You are solely responsible for determining the
      appropriateness of using or redistributing the Work and assume any
      risks associated with Your exercise of permissions under this License.

   8. Limitation of Liability. In no event and under no legal theory,
      whether in tort (including negligence), contract, or otherwise,
      unless required by applicable law (such as deliberate and grossly
      negligent acts) or agreed to in writing, shall any Contributor be
      liable to You for damages, including any direct, indirect, special,
      incidental, or consequential damages of any character arising as a
      result of this License or out of the use or inability to use the
      Work (including but not limited to damages for loss of goodwill,
      work stoppage, computer failure or malfunction, or any and all
      other commercial damages or losses), even if such Contributor
      has been advised of the possibility of such damages.

   9. Accepting Warranty or Additional Liability. While redistributing
      the Work or Derivative Works thereof, You may choose to offer,
      and charge a fee for, acceptance of support, warranty, indemnity,
      or other liability obligations and/or rights consistent with this
      License. However, in accepting such obligations, You may act only
      on Your own behalf and on Your sole responsibility, not on behalf
      of any other Contributor, and only if You agree to indemnify,
      defend, and hold each Contributor harmless for any liability
      incurred by, or claims asserted against, such Contributor by reason
      of your accepting any such warranty or additional liability.

   END OF TERMS AND CONDITIONS

   APPENDIX: How to apply the Apache License to your work.

      To apply the Apache License to your work, attach the following
      boilerplate notice, with the fields enclosed by brackets "[]"
      replaced with your own identifying information. (Don't include
      the brackets!)  The text should be enclosed in the appropriate
      comment syntax for the file format. We also recommend that a
      file or class name and description of purpose be included on the
      same "printed page" as the copyright notice for easier
      identification within third-party archives.

   Copyright [yyyy] [name of copyright owner]

   Licensed under the Apache License, Version 2.0 (the "License");
   you may not use this file except in compliance with the License.
   You may obtain a copy of the License at

       http://www.apache.org/licenses/LICENSE-2.0

   Unless required by applicable law or agreed to in writing, software
   distributed under the License is distributed on an "AS IS" BASIS,
   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   See the License for the specific language governing permissions and
   limitations under the License.
```
