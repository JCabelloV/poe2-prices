# Mapa de verificación de Precios de PoE2

Fuente mantenida para comprobar lo que ve el usuario. Lee este índice antes de abrir la app y sigue después el archivo de la función.

## Condiciones de partida

- Ejecuta todo desde la raíz del repositorio, con `V=.claude/skills/verify-poe2-prices/drive.py`.
- Cada archivo indica con qué `up` empieza. Cierra antes la sesión anterior con `$V down`.
- `$V doctor` sale con 0.
- No manejes nunca una ventana que no haya abierto `drive.py`.

## Convenciones

- Las órdenes son literales. Ejecútalas en el orden en que aparecen, porque cada paso parte del anterior.
- Busca los controles por su nombre visible.
- Espera con `$V expect`, no con pausas fijas.
- Escribe cada orden entre comillas invertidas, en un punto de la lista y empezando por `$V` o `test`. `run-features.sh` solo ejecuta esas.
- Después de escribir una receta, rompe la función en una copia del repositorio y comprueba que falla.

## Pruebas y omisiones

- Guarda con `$V proof` el estado anterior y el posterior a la acción, y mira las imágenes.
- Si no puedes llegar a un paso, anota la orden que falló y la condición que faltaba.
- No des por probada una entrada por haber usado otra. Deshacer con el botón y con Ctrl+Z son dos entradas.

## Formato de cada archivo

Un título, un párrafo y cuatro apartados: `Sub-features`, `How to get to it (user POV)`, `Driving it with drive.py` y `Gotchas`.

## Funciones

- [Valorar objetos](./valorar-objetos.md): copiar, total, copias repetidas y avisos de precio dudoso.
- [Raros](./raros.md): rango de precio a partir de anuncios copiados y qué modificadores buscar.
- [Moneda](./moneda.md): ver todo en divine, chaos o exalted.
- [Objetos sin precio](./objetos-sin-precio.md): grupos por motivo y privacidad del texto ajeno.
- [Deshacer y empezar de cero](./deshacer.md): botones y teclado.
- [Ligas](./ligas.md): cambiar de liga, ligas que cotizan en exalted y liga recordada.
- [Fallos de red y de portapapeles](./fallos.md): precios antiguos, liga sin precios y `wl-paste` caído o sin instalar.
