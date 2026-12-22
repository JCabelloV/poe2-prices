# Deshacer y empezar de cero

Deshacer quita la última copia, tantas veces como haga falta. También recupera entero lo que se borró con «Empezar de cero».

## Sub-features

- `deshacer-boton` y `deshacer-teclado` quitan la última copia, tenga precio o no.
- `deshacer-cero` vacía la sesión sin pedir confirmación.
- `deshacer-recuperar` devuelve la sesión entera, con el botón o con el teclado.
- `deshacer-limite` se desactiva cuando no queda nada.

## How to get to it (user POV)

- Botón «Deshacer» del pie.
- Ctrl+Z con la ventana activa.
- Botón «Empezar de cero» del pie.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Sin nada que deshacer.** `$V expect 'button: Deshacer \[desactivado\]'` y `$V expect 'button: Empezar de cero \[desactivado\]'`.
- **Copiar tres.** Dos monedas y un raro. `$V copy 14 14 20`, `$V expect 'Última lectura, n.º 3$'`, `$V expect 'unknown: 1 Raros sin detalle'` y `$V proof deshacer/1-antes`.
- **Vaciar.** `$V click 'Empezar de cero'`, `$V expect 'pulsa Ctrl\+C'`, `$V expect 'button: Empezar de cero \[desactivado\]'` y `$V expect 'button: Deshacer$'`.
- **Recuperar con el botón.** Vuelve la sesión entera, no solo la última copia. `$V click Deshacer`, `$V expect 'Última lectura, n.º 3$'`, `$V expect 'list item: 18 × Exalted Orb'`, `$V expect 'unknown: 1 Raros sin detalle'` y `$V proof deshacer/2-recuperado`.
- **Es idéntica.** `test "$(cat .verify/deshacer/1-antes.txt)" = "$(cat .verify/deshacer/2-recuperado.txt)"`.
- **Vaciar y recuperar con el teclado.** `$V click 'Empezar de cero'`, `$V expect 'paragraph: 0 ex 0 div'`, `$V key ctrl+z` y `$V expect 'Última lectura, n.º 3$'`.
- **Quitar una copia con el teclado.** `$V key ctrl+z`, `$V expect 'Última lectura, n.º 2$'` y `$V expect 'Raros sin detalle' --absent`.
- **Quitar una copia con el botón.** `$V click Deshacer` y `$V expect 'list item: 9 × Exalted Orb'`.
- **Hasta el principio.** `$V click Deshacer`, `$V expect 'pulsa Ctrl\+C'` y `$V expect 'button: Deshacer \[desactivado\]'`.

## Gotchas

- `wtype` crea un teclado nuevo en cada uso y la ventana tarda en verlo. `key` ya espera 800 ms; llamar a `wtype` a mano puede perder la primera tecla.
- No hay rehacer, el cambio de liga no se deshace y el historial se pierde al cerrar la app.
