# Ligas

El usuario elige la liga y la sesión se vuelve a valorar con sus precios, sin copiar nada otra vez. La app recuerda la liga al reabrirse.

## Sub-features

- `liga-inicial` elige la primera liga de poe.ninja si no hay ninguna guardada, o si la guardada ya no existe.
- `liga-cambiar` revalora lo copiado.
- `liga-exalted` valora ligas como Standard, que poe.ninja cotiza en exalted.
- `liga-recordar` conserva la elección al cerrar y abrir.

## How to get to it (user POV)

- Selector «Liga», arriba a la derecha.

## Driving it with drive.py

Preconditions: sesión nueva y con red, `$V up --cache-hours 0`.

- **Liga inicial.** Es la primera de la lista. `test "$($V tree | grep -m1 'menu item: ' | grep -c elegida)" = 1`.
- **Copiar antes de cambiar.** `$V copy 14`, `$V expect 'paragraph: 9 ex 0,0\d* div'` y `$V proof liga/1-inicial`.
- **Cambiar a Standard.** El valor en divine cambia sin copiar nada. `$V click Standard`, `$V expect 'paragraph: 9 ex 0,[1-9]\d* div' --timeout 30`, `$V expect 'Última lectura, n.º 1$'` y `$V proof liga/2-standard`.
- **Precios en disco.** `test -s "$(cat .verify/current)/cache/local.poe2-prices/Standard-Currency.json"`.
- **Recordar la liga.** `$V restart` y `$V expect 'menu item: Standard \[elegida\]'`. La sesión copiada no se guarda: `$V expect 'pulsa Ctrl\+C'`.

## Gotchas

- Que `Standard` salga `[elegida]` no prueba el cambio: el desplegable se marca solo. La prueba es el valor en divine, porque 9 Exalted Orb son 9 ex en cualquier liga.
- Los rangos en divine separan una liga donde el divine pasa de 90 ex de otra donde vale menos. El 2026-12-22 valía 303 ex en la liga temporal y 19 en Standard. Al empezar una liga puede no cumplirse: compara entonces las dos pruebas a mano.
- `tree` lista las ligas aunque el desplegable esté cerrado. `click` elige la opción sin abrirlo.
- En Standard sale siempre un aviso de categorías vacías, y los únicos dicen «reintenta más tarde», aunque reintentar no sirva: poe.ninja no tiene esos datos.
- Es la única receta que descarga precios. Repetirla muchas veces seguidas provoca un 429 de poe.ninja.
- Que la liga guardada desaparezca no se prueba: haría falta que poe.ninja la retirase.
