# Raros

Primero la app dice si un raro promete y qué modificadores marcar en el buscador del juego. Después, con cinco o más anuncios parecidos que copia el usuario, da un rango de precio pedido.

## Sub-features

- `raro-veredicto` clasifica en «puede valer mucho», «merece mirarlo» o «véndelo barato».
- `raro-buscar` separa lo que conviene marcar de lo que no suma.
- `raro-imprescindible` avisa de unas botas sin velocidad de movimiento.
- `raro-sin-reglas` y `raro-sin-detalle` dicen por qué no hay veredicto.
- `raro-precio` da un rango a partir de anuncios parecidos y enseña los tres más cercanos.
- `raro-guardar` conserva los anuncios al cerrar la app; deshacer quita el último.
- `raro-moneda` no esconde una moneda de Prospero entre los mágicos.
- `raro-sin-red` funciona sin precios.

## How to get to it (user POV)

- En el juego, poner el cursor sobre un raro identificado y pulsar Ctrl+Alt+C.
- En el mercado del juego, hacer lo mismo sobre el anuncio de otro jugador. Se reconoce por su línea `Note: ~b/o`.

## Driving it with drive.py

Preconditions: sesión nueva y sin precios con `$V up --offline`.

- **Raro bueno.** `$V copy raro-bueno`, `$V expect 'paragraph: Gale Trail \(Base Inventada\) \| puede valer mucho'`, `$V expect 'paragraph: Varios modificadores buenos para personajes de vida y defensas'` y `$V expect 'heading: Tus raros'`.
- **Qué buscar.** `$V expect 'list item: .*161 to maximum Life \(nivel 1\)'`, `$V expect 'list item: .*35% increased Movement Speed \(nivel 1\)'` y `$V expect 'No suma: \+94 to Stun Threshold \(nivel 6\)'`.
- **No espera precio.** `$V expect 'espera precio' --absent`.
- **Botas lentas.** `$V copy raro-lento`, `$V expect 'paragraph: Mire Track \(Base Inventada\) \| véndelo barato'` y `$V expect 'Sin velocidad de movimiento'`.
- **Orden.** El mejor va primero aunque se copie antes o después. `test "$($V tree | grep 'list item' | grep -m1 -oE 'Gale Trail|Mire Track')" = 'Gale Trail'`.
- **Copia repetida.** `$V copy raro-bueno` y `$V expect '2 copias'`.
- **Prueba.** `$V proof raros/1-veredictos`.
- **Sin veredicto.** `$V down`, `$V up --offline --cache-hours 0`, `$V copy raro-sin-reglas 20`, `$V expect 'unknown: 1 Raros de un tipo que esta app aún no sabe revisar'` y `$V expect 'unknown: 1 Raros sin detalle: cópialos con Ctrl\+Alt\+C'`.
- **Copiar anuncios.** No se añaden a tus raros. `$V down`, `$V up --offline --cache-hours 0`, `$V copy raro-bueno`, `$V expect 'copia con Ctrl\+Alt\+C 5 anuncios parecidos'`, `$V copy anuncio-1 anuncio-2 anuncio-3 anuncio-4`, `$V expect 'paragraph: Wind Tread \(Base Inventada\) \| piden 2 div'`, `$V expect 'Llevas 4 de este tipo'` y `$V expect 'copia con Ctrl\+Alt\+C 1 anuncio parecido'`.
- **Precio.** `$V copy anuncio-5`, `$V expect 'list item: Gale Trail \(Base Inventada\) \| .*2.* div'`, `$V expect 'Piden eso por 5 parecidos'` y `$V expect 'list item: .*Storm Road: 2 div, \d+ % parecido'`.
- **Prueba.** `$V proof raros/2-precio`.
- **Deshacer un anuncio.** `$V key ctrl+z` y `$V expect 'copia con Ctrl\+Alt\+C 1 anuncio parecido'`.
- **Cerrar y abrir.** Los cuatro anuncios siguen guardados. `$V restart`, `$V copy raro-bueno` y `$V expect 'copia con Ctrl\+Alt\+C 1 anuncio parecido'`.
- **Moneda de Prospero.** `$V copy moneda-prospero`, `$V expect 'paragraph: Puede valer muchísimo según su sufijo'`.

## Gotchas

- Los fixtures son inventados, con el formato que usan las pruebas de Exiled Exchange 2. Falta comprobarlo con raros copiados por el usuario.
- Los anuncios de una moneda que no sea divine, exalted o chaos se guardan, pero no cuentan.
- Las reglas de `core/wanted.ts` están escritas a mano. Esta receta prueba que se aplican, no que acierten con el mercado.
- Las capturas 20 a 28 son raros sin modificadores: salen siempre como «sin detalle».
