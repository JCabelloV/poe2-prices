# Objetos sin precio

Lo que no se puede valorar se agrupa por motivo en apartados plegados. El texto que no es un objeto se ignora sin dejar rastro.

## Sub-features

- `sin-precio-ultima` dice el motivo en la última lectura.
- `sin-precio-grupos` agrupa por motivo y cuenta. Hay nueve motivos: precios sin cargar, ilegible, sin identificar, otra base, no listado, raro sin detalle, raro sin reglas, moneda de Prospero y mágico.
- `sin-precio-abrir` despliega los nombres y sigue abierto al copiar más.
- `sin-precio-idioma` cuenta un objeto en otro idioma sin guardar su texto.
- `sin-precio-privado` ignora lo que no es un objeto.

## How to get to it (user POV)

- Copiar un raro, un mágico, un objeto normal, un único sin identificar o con una base sin precio, o un objeto con el juego en otro idioma.
- Pulsar el título de un grupo, con ratón o con teclado.

## Driving it with drive.py

Preconditions: sesión nueva con `$V up --cache-hours 0`.

- **Copiar un raro.** `$V copy 20`, `$V expect 'paragraph: Damnation Tread \| sin precio'`, `$V expect 'paragraph: Raros sin detalle'`, `$V expect 'unknown: 1 Raros sin detalle'` y `$V expect 'paragraph: 0 ex 0 div'`.
- **Abrir el grupo.** `$V expect 'list item: Damnation Tread' --absent`, `$V click 'Raros sin detalle'` y `$V expect 'list item: Damnation Tread'`.
- **Copiar otros con el grupo abierto.** `$V copy 23 20`, `$V expect 'list item: Sorrow Ward'`, `$V expect 'list item: 2 × Damnation Tread 2 copias'` y `$V expect 'unknown: 3 Raros sin detalle'`. El grupo sigue abierto.
- **Otros motivos.** `$V copy 31 17 otra-base`, `$V expect 'unknown: 1 Sin identificar'`, `$V expect 'unknown: 1 poe.ninja no tiene su precio'` y `$V expect 'unknown: 1 Únicos con precio en otras bases'`.
- **Otro idioma.** `$V copy otro-idioma`, `$V expect 'unknown: 1 No se pueden leer'`, `$V click 'No se pueden leer'` y `$V expect 'list item: Objeto que no se puede leer'`. Con el grupo abierto, el nombre no aparece: `$V expect 'SECRETO' --absent`.
- **Textos privados.** Uno sin separador, otro con él y después una moneda. `$V expect 'Última lectura, n.º 7$'`, `$V copy 34 privado-con-separador 14` y `$V expect 'Última lectura, n.º 8$'`. De tres textos solo cuenta la moneda: `$V expect 'paragraph: 9 × Exalted Orb'`.
- **Nada en disco.** `test -s .verify/current && ! grep -rlE 'SECRETO|texto privado' "$(cat .verify/current)"`. Busca en registros, caché y datos de la ventana.
- **Prueba.** `$V proof sin-precio/1-grupos`.

«Precios sin cargar» está en [fallos](./fallos.md) y los raros sin reglas, en [raros](./raros.md). No hay captura de un objeto mágico.

## Gotchas

- El título de un grupo sale en `tree` con el rol `unknown`. WebKit lo publica así.
- Los nombres de un grupo cerrado no salen en `tree`. Ábrelo antes de afirmar que algo no aparece.
- Un texto ajeno con dos líneas `etiqueta: valor`, un nombre y un separador cuenta como ilegible. Es un riesgo conocido: no se guarda su contenido.
- Sin precios cargados no hay grupos: hasta un raro sin detalle cuenta como «objeto espera precio».
