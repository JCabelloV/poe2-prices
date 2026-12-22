# Valorar objetos

El usuario copia objetos en el juego y la ventana muestra la última lectura, la lista de más a menos valor, el total en las dos monedas y qué parte es dudosa.

## Sub-features

- `valorar-vacio` explica qué hacer cuando no hay nada copiado.
- `valorar-ultima` confirma cada copia con su número, nombre, valor y aviso.
- `valorar-repetido` suma dos veces un objeto copiado dos veces.
- `valorar-base` da precios distintos a bases distintas del mismo único.
- `valorar-duda` explica por qué un precio es poco fiable y cuánto del total es dudoso.
- `valorar-divine` pone primero los divine cuando el total llega a 1.

## How to get to it (user POV)

- En el juego, poner el cursor sobre un objeto y pulsar Ctrl+C. No hay otra entrada.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Estado vacío.** Se abre la app. `$V expect 'pulsa Ctrl\+C'`, `$V expect 'paragraph: 0 ex 0 div'` y `$V proof valorar/1-vacia`.
- **Copiar una moneda.** Copia 9 Exalted Orb. `$V copy 14`, `$V expect 'paragraph: 9 ex 0,\d+ div'`, `$V expect 'paragraph: 9 × Exalted Orb \| 9 ex'` y `$V expect 'list item: 9 × Exalted Orb \| 9 ex \| 1 ex cada uno'`. La ayuda desaparece: `$V expect 'pulsa Ctrl\+C' --absent`.
- **Copiarla otra vez.** `$V copy 14`, `$V expect 'list item: 18 × Exalted Orb \| 18 ex .*2 copias'` y `$V expect 'Última lectura, n.º 2$'`.
- **Mismo único, dos bases.** `$V copy 12 29`, `$V expect 'list item: The Sentry \(Gothic Quarterstaff\)'` y `$V expect 'list item: The Sentry \(Runemastered Gothic Quarterstaff\)'`. Los precios son distintos: `test $($V tree | grep 'list item: The Sentry' | cut -d'|' -f2 | sort -u | wc -l) = 2`.
- **Precio dudoso.** Copia más Regal Orb de los que se comercian. `$V copy regal-de-sobra`, `$V expect 'paragraph: tienes más de lo que se comercia'`, `$V expect 'list item: 9.999.999 × Regal Orb .*tienes más de lo que se comercia'` y `$V expect 'paragraph: .* son dudosos'`.
- **Total en divine.** `$V expect 'paragraph: [\d.,]+ div [\d.,]+ ex'`.
- **Orden.** Lo más valioso va primero. `test "$($V tree | grep -m1 -o 'list item: .* Regal')" = 'list item: 9.999.999 × Regal'`.
- **Prueba.** `$V proof valorar/2-lista`. En la imagen, los avisos van en ámbar bajo su línea.

## Gotchas

- Exalted Orb vale siempre 1 ex. Su valor en divine cambia cada hora: no lo fijes.
- Los avisos por pocos anuncios o por subida dependen del mercado. `regal-de-sobra` no: pide casi 10 millones y el 2026-12-22 se comerciaban unos 36.000.
- El texto que ya estaba copiado al abrir la app no cuenta. Es intencionado.
- Al copiar, si la última carga tiene 5 minutos o más, la app revisa la caché y revalora la sesión. Probarlo exige esperar 5 minutos con la sesión abierta, y las recetas no lo hacen.
- Las gemas sin tallar y los objetos que tu personaje no puede usar tienen reglas propias en `core/item.ts`, pero nadie ha visto aún su texto real. No hay captura.
