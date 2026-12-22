# Fallos de red y de portapapeles

Si poe.ninja no responde y los precios guardados tienen más de una hora, la app los usa y dice de cuándo son. Si deja de ver el portapapeles, avisa y permite reiniciar la escucha.

## Sub-features

- `fallo-reciente` no avisa si los precios guardados tienen menos de una hora.
- `fallo-antiguos` usa precios caducados con su antigüedad.
- `fallo-reintentar` vuelve a pedir los precios.
- `fallo-liga` dice que una liga no tiene precios guardados.
- `fallo-escucha` avisa si se cierra `wl-paste`.
- `fallo-reiniciar` recupera la escucha sin perder lo copiado.
- `fallo-sin-nada` funciona sin red ni caché.
- `fallo-instalar` pide instalar `wl-clipboard` si falta.

## How to get to it (user POV)

- Abrir la app sin conexión, o cambiar de liga sin conexión.
- Que `wl-paste` se cierre con la app abierta, o que no esté instalado.
- Botones «Reintentar» y «Reiniciar» de los avisos.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --offline --cache-hours 5`.

- **Precios antiguos.** `$V expect 'uso precios de hace 5 h en todas las categorías'`, `$V copy 14` y `$V expect 'list item: 9 × Exalted Orb \| 9 ex'`.
- **Reintentar sin red.** El aviso sigue y el botón vuelve a estar activo. `$V click Reintentar`, `$V expect 'button: Reintentar$'` y `$V expect 'uso precios de hace 5 h'`.
- **Se cierra la escucha.** `$V kill-watcher`, `$V expect 'wl-paste se ha cerrado'` y `$V proof fallos/1-escucha-caida`.
- **Copiar con la escucha caída.** Se pierde. `$V copy 32`.
- **Reiniciar.** `$V click Reiniciar`, `$V expect 'wl-paste se ha cerrado' --absent`, `$V doctor`, `$V copy 14` y `$V expect 'list item: 18 × Exalted Orb'`. Si contara la copia perdida, serían 1252.
- **Liga sin precios guardados.** `$V click Standard`, `$V expect 'sin precios en todas las categorías'`, `$V expect 'paragraph: Sin precios$'` y `$V expect 'unknown: 2 Precios sin cargar'`.
- **Precios recientes sin red.** No hay aviso. `$V down`, `$V up --offline --cache-hours 0`, `$V expect 'poe.ninja no responde' --absent`, `$V copy 14` y `$V expect 'paragraph: 9 ex 0,\d+ div'`.
- **Sin red ni caché.** `$V down`, `$V up --offline`, `$V copy 14`, `$V expect '1 objeto espera precio'`, `$V expect 'no hay lista de ligas'` y `$V proof fallos/2-sin-nada`.
- **Sin wl-paste.** `$V down`, `$V up --offline --cache-hours 0 --no-wl-paste`, `$V expect 'Instala wl-clipboard'` y `$V proof fallos/3-sin-wl-paste`.

## Gotchas

- «Reiniciar» borra el aviso antes de saber si la escucha ha arrancado. La prueba es que la siguiente copia cuente.
- En el primer arranque sin red la app no conoce ninguna liga, así que no intenta cargar precios. Por eso dice «espera precio» y no «Precios sin cargar».
- La red no vuelve durante una sesión `--offline`, así que no se prueba un «Reintentar» con éxito.
- El fallo de una sola categoría y el cambio de formato de poe.ninja solo los cubre `npm test`.
