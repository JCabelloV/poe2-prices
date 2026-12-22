# Raros

Con anuncios parecidos que copia el usuario, la app da un precio para vender pronto y un rango de lo que se pide. También dice qué modificadores marcar en el buscador del juego.

## Sub-features

- `raro-precio` da un precio para vender pronto desde el primer anuncio, con el rango de lo que se pide y los tres más cercanos.
- `raro-rival` nombra al anuncio igual o mejor que marca el precio.
- `raro-sin-anuncios` dice cómo conseguir un precio, sin inventarlo.
- `raro-buscar` separa lo que conviene marcar de lo que no suma.
- `raro-guardar` conserva los anuncios al cerrar la app; deshacer quita el último.
- `raro-moneda` no esconde una moneda de Prospero entre los mágicos.
- `raro-sin-reglas` y `raro-sin-detalle` dicen por qué no se revisa.

## How to get to it (user POV)

- En el juego, poner el cursor sobre un raro identificado y pulsar Ctrl+Alt+C.
- En el mercado del juego, hacer lo mismo sobre el anuncio de otro jugador. Se reconoce por su línea `Note: ~b/o`.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Sin anuncios.** `$V copy raro-bueno`, `$V expect 'paragraph: Gale Trail \(Base Inventada\) \| copia anuncios'`, `$V expect 'heading: Tus raros'` y `$V expect 'Para tener un precio, copia con Ctrl\+Alt\+C un anuncio'`.
- **Qué buscar.** `$V expect 'list item: .*161 to maximum Life \(nivel 1\)'`, `$V expect 'list item: .*35% increased Movement Speed \(nivel 1\)'` y `$V expect 'No suma: \+94 to Stun Threshold \(nivel 6\)'`.
- **Botas lentas.** `$V copy raro-lento` y `$V expect 'Sin velocidad de movimiento'`. Quítalas con `$V key ctrl+z` y `$V expect 'Mire Track' --absent`.
- **Primer anuncio.** Da un rango ancho y no se añade a tus raros. `$V copy anuncio-1`, `$V expect 'paragraph: Storm Road \(Base Inventada\) \| piden 2 div'`, `$V expect 'Llevas 1 de este tipo'`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| 2 div'` y `$V expect 'Rango probable: 0,4 a 10 div, según 1 anuncio\. Aún poco fiable'`.
- **Cinco anuncios.** El rango se estrecha. `$V copy anuncio-2 anuncio-3 anuncio-4 anuncio-5`, `$V expect 'Rango probable: 1,\d+ a [23](,\d+)? div, según 5 anuncios\. Copia más'` y `$V expect 'list item: .*Storm Road: 2 div, \d+ % parecido'`.
- **Prueba.** `$V proof raros/1-precio`.
- **Anuncio copiado con Ctrl+C.** Sirve igual, aunque no traiga niveles. `$V copy anuncio-simple`, `$V expect 'paragraph: Plain Walk \(Base Inventada\) \| piden 2 div'`, `$V expect 'según 6 anuncios'` y `$V key ctrl+z`.
- **Un rival mejor y barato.** Baja el precio y dice por qué. `$V copy anuncio-rival`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| 1 div'`, `$V expect 'Better Path es igual o mejor y pide eso'` y `$V key ctrl+z`.
- **En otra moneda.** `$V click Chaos`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| [\d.,]+ chaos'` y `$V proof raros/2-chaos`.
- **Deshacer un anuncio.** `$V key ctrl+z` y `$V expect 'según 4 anuncios'`.
- **Cerrar y abrir.** Los cuatro anuncios siguen guardados. `$V restart`, `$V copy raro-bueno` y `$V expect 'según 4 anuncios'`.
- **Otros casos.** `$V copy raro-sin-reglas 20 moneda-prospero`, `$V expect 'paragraph: Puede valer muchísimo según su sufijo'`, `$V expect 'unknown: 1 Raros de un tipo que esta app aún no sabe revisar'` y `$V expect 'unknown: 1 Raros sin detalle'`.

## Gotchas

- Los fixtures son inventados, con el formato que usan las pruebas de Exiled Exchange 2. Cinco anuncios reales del usuario se leen bien, pero no están guardados aquí.
- Los anuncios de una moneda que no sea divine, exalted o chaos se guardan, pero no cuentan.
- Las reglas de `core/wanted.ts` están escritas a mano. Esta receta prueba que se aplican, no que acierten con el mercado.
- Las capturas 20 a 28 son raros sin modificadores: salen siempre como «sin detalle».
