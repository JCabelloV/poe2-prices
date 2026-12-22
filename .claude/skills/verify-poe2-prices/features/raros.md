# Raros

Con los anuncios que copia el usuario, la app da el precio en el que coinciden tres vendedores de algo que podría sustituir al suyo. También dice si merece la pena buscarle precio y qué marcar en el buscador. Aplica `core/CRITERIO.md`.

## Sub-features

- `raro-senales` dice «Búscale precio», «Compruébalo» o «No veo señales de valor», sin aconsejar nunca venderlo barato.
- `raro-buscar` da las claves que marcar, con su mínimo.
- `raro-sin-anuncios` dice cómo conseguir un precio, sin inventarlo.
- `raro-pocos` da un techo o una orientación con uno o dos anuncios.
- `raro-precio` da precio y rango cuando tres coinciden.
- `raro-peor` ignora un anuncio peor, pida lo que pida.
- `raro-debajo` avisa de lo que se vende por debajo del precio.
- `raro-guardar` conserva los anuncios al cerrar la app; deshacer quita el último.
- `raro-moneda` no esconde una moneda de Prospero entre los mágicos.
- `raro-sin-reglas` y `raro-sin-detalle` dicen por qué no se revisa.

## How to get to it (user POV)

- En el juego, poner el cursor sobre un raro identificado y pulsar Ctrl+C o Ctrl+Alt+C.
- En el mercado del juego, hacer lo mismo sobre el anuncio de otro jugador. Se reconoce por su línea `Note: ~b/o`.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Sin anuncios.** `$V copy raro-bueno`, `$V expect 'paragraph: Gale Trail \(Base Inventada\) \| copia anuncios'`, `$V expect 'heading: Tus raros'` y `$V expect 'copia los 10 primeros resultados'`.
- **Señales y qué marcar.** `$V expect 'Búscale precio: tiene 3 señales'`, `$V expect 'list item: .*# to maximum Life: mínimo 117'`, `$V expect 'list item: .*resistencias elementales, sumadas: mínimo 65'` y `$V expect 'No cuenta: \+94 to Stun Threshold'`.
- **Dos señales.** `$V copy raro-lento` y `$V expect 'Compruébalo: tiene 2 señales'`. Quítalas con `$V key ctrl+z` y `$V expect 'Mire Track' --absent`.
- **Un anuncio peor.** No pone precio, aunque pida 90 divine. `$V copy anuncio-peor`, `$V expect 'paragraph: Blood Spur \(Base Inventada\) \| piden 90 div'`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| sin comparables'` y `$V expect 'El anuncio copiado de este tipo es peor'`.
- **Primer comparable.** `$V copy anuncio-1`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| alrededor de 2 div'` y `$V expect 'Muy poco fiable: solo 1 anuncio parecido'`.
- **Tres coinciden.** El cuarto, a 5 divine, no cambia nada. `$V copy anuncio-2 anuncio-3 anuncio-4`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| 2 div'`, `$V expect 'Tres vendedores coinciden: 2 a 2,4 div'`, `$V expect 'list item: .*Storm Road: 2 div, parecido'` y `$V expect 'Blood Spur: ' --absent`.
- **Prueba.** `$V proof raros/1-precio`.
- **Uno mucho más barato.** No hunde el precio, pero se avisa. `$V copy anuncio-rival`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| 2 div'`, `$V expect 'Ojo: hay uno parecido desde'`, `$V expect 'Better Path: .*, igual o mejor'`, `$V proof raros/2-debajo` y `$V key ctrl+z`.
- **Anuncio copiado con Ctrl+C.** Sirve igual, aunque no traiga niveles. `$V copy anuncio-simple`, `$V expect 'Tres vendedores coinciden: 2 a 2,2 div'`, `$V expect 'Plain Walk: 2,2 div, igual o mejor'` y `$V key ctrl+z`.
- **En otra moneda.** `$V click Chaos`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| [\d.,]+ chaos'` y `$V proof raros/3-chaos`.
- **Deshacer anuncios.** Con dos ya no hay precio. `$V key ctrl+z`, `$V key ctrl+z` y `$V expect 'solo 2 anuncios parecidos'`.
- **Cerrar y abrir.** Los anuncios siguen guardados. `$V restart`, `$V copy raro-bueno` y `$V expect 'solo 2 anuncios parecidos'`.
- **Otros casos.** `$V copy raro-sin-reglas 20 moneda-prospero`, `$V expect 'paragraph: Puede valer muchísimo según su sufijo'`, `$V expect 'unknown: 1 Raros de un tipo que esta app aún no sabe revisar'` y `$V expect 'unknown: 1 Raros sin detalle'`.

## Gotchas

- Los fixtures son inventados, con el formato que usan las pruebas de Exiled Exchange 2. Cinco anuncios reales del usuario se leen bien, pero no están guardados aquí.
- Los anuncios de una moneda que no sea divine, exalted o chaos se guardan, pero no cuentan.
- La receta prueba que se aplica el criterio, no que acierte con el mercado: eso sigue sin validar.
- Las capturas 20 a 28 son raros sin modificadores: salen siempre como «sin detalle».
