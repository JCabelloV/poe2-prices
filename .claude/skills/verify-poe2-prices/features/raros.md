# Raros

La app no da precio a un raro. Dice si puede valer mucho, a qué comprador le sirve y qué modificadores marcar en el buscador del juego.

## Sub-features

- `raro-veredicto` clasifica en «puede valer mucho», «merece mirarlo» o «véndelo barato».
- `raro-buscar` separa lo que conviene marcar de lo que no suma.
- `raro-imprescindible` avisa de unas botas sin velocidad de movimiento.
- `raro-sin-reglas` y `raro-sin-detalle` dicen por qué no hay veredicto.
- `raro-moneda` no esconde una moneda de Prospero entre los mágicos.
- `raro-sin-red` funciona sin precios.

## How to get to it (user POV)

- En el juego, poner el cursor sobre un raro identificado y pulsar Ctrl+Alt+C.

## Driving it with drive.py

Preconditions: sesión nueva y sin precios con `$V up --offline`.

- **Raro bueno.** `$V copy raro-bueno`, `$V expect 'paragraph: Gale Trail \(Base Inventada\) \| puede valer mucho'`, `$V expect 'paragraph: Varios modificadores buenos para personajes de vida y defensas'` y `$V expect 'Raros: una orientación, no un precio'`.
- **Qué buscar.** `$V expect 'list item: .*161 to maximum Life \(nivel 1\)'`, `$V expect 'list item: .*35% increased Movement Speed \(nivel 1\)'` y `$V expect 'No suma: \+94 to Stun Threshold \(nivel 6\)'`.
- **No espera precio.** `$V expect 'espera precio' --absent`.
- **Botas lentas.** `$V copy raro-lento`, `$V expect 'paragraph: Mire Track \(Base Inventada\) \| véndelo barato'` y `$V expect 'Sin velocidad de movimiento'`.
- **Orden.** El mejor va primero aunque se copie antes o después. `test "$($V tree | grep 'list item' | grep -m1 -oE 'Gale Trail|Mire Track')" = 'Gale Trail'`.
- **Copia repetida.** `$V copy raro-bueno` y `$V expect '2 copias'`.
- **Prueba.** `$V proof raros/1-veredictos`.
- **Sin veredicto.** `$V down`, `$V up --offline --cache-hours 0`, `$V copy raro-sin-reglas 20`, `$V expect 'unknown: 1 Raros de un tipo que esta app aún no sabe revisar'` y `$V expect 'unknown: 1 Raros sin detalle: cópialos con Ctrl\+Alt\+C'`.
- **Moneda de Prospero.** `$V copy moneda-prospero`, `$V expect 'paragraph: Puede valer muchísimo según su sufijo'`.

## Gotchas

- Los fixtures son inventados, con el formato que usan las pruebas de Exiled Exchange 2. Falta comprobarlo con raros copiados por el usuario.
- Las reglas de `core/wanted.ts` están escritas a mano. Esta receta prueba que se aplican, no que acierten con el mercado.
- Las capturas 20 a 28 son raros sin modificadores: salen siempre como «sin detalle».
