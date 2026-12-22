# Moneda

El usuario elige en qué moneda ve todos los precios. La app recuerda la elección.

## Sub-features

- `moneda-auto` usa divine desde 1 divine y exalted por debajo.
- `moneda-elegir` cambia el total, la lista y la última lectura a la vez.
- `moneda-recordar` conserva la elección al cerrar y abrir.

## How to get to it (user POV)

- Selector de moneda, arriba a la derecha, junto al de liga.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Automática.** `$V copy 14` y `$V expect 'list item: 9 × Exalted Orb \| 9 ex'`.
- **Divine.** `$V click Divine`, `$V expect 'list item: 9 × Exalted Orb \| 0,0\d+ div'`, `$V expect 'paragraph: 9 × Exalted Orb \| 0,0\d+ div'` y `$V expect 'paragraph: 0,0\d+ div 9 ex'`.
- **Chaos.** `$V click Chaos`, `$V expect 'list item: 9 × Exalted Orb \| 0,\d+ chaos'`, `$V expect 'paragraph: 0,\d+ chaos 0,0\d+ div'` y `$V proof moneda/1-chaos`.
- **Recordar.** `$V restart`, `$V expect 'menu item: Chaos \[elegida\]'`, `$V copy 14` y `$V expect 'list item: 9 × Exalted Orb \| 0,\d+ chaos'`.
- **Exalted.** `$V click Exalted` y `$V expect 'paragraph: 9 ex 0,0\d+ div'`.

## Gotchas

- Los decimales dependen del cambio del día. Al empezar una liga, 9 exalted pueden valer más de 1 chaos o de 0,1 div.
- Si faltan los precios de las monedas, la app no sabe el cambio y usa la automática.
