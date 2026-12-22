---
name: verify-poe2-prices
description: Abre la app de escritorio Precios de PoE2 (Tauri 2) en una pantalla virtual con portapapeles propio, la maneja como un jugador y guarda pruebas. Úsala para comprobar cualquier cambio en core/, src/ o src-tauri/, o cuando haya que ver la app funcionando.
---

# Verificar Precios de PoE2

La app no tiene servidor ni línea de órdenes: el usuario copia objetos en el juego con Ctrl+C y mira la ventana. `drive.py` reproduce eso con el binario real, `wl-paste` real y los precios reales de poe.ninja.

Define esto en cada terminal, desde la raíz del repositorio:

```sh
V=.claude/skills/verify-poe2-prices/drive.py
```

Antes de abrir la app, pasa las pruebas rápidas: `npm test`, `npm run typecheck` y, en `src-tauri`, `mise exec -- cargo test`.

## Launch

```sh
$V up --cache-hours 0              # con precios recién guardados: lo normal
$V up                              # con red y caché vacía: 23 descargas
$V up --offline --cache-hours 5    # sin red, con precios de hace 5 horas
$V up --offline                    # sin red ni caché
```

- Compila el binario si algún fuente es más nuevo. La primera compilación tarda minutos; después, unos 10 s. Abrir la app lleva 1 o 2 s.
- Está lista cuando imprime `LISTA`: la ventana se lee, los precios han terminado de cargar y la app vigila el portapapeles.
- `--cache-hours` usa los precios de la liga inicial que guardó la última sesión con red al cerrarse. Si no hay, haz antes `$V up && $V down`.
- Prefiere `--cache-hours 0`. Varias sesiones seguidas con la caché vacía provocan un 429 de poe.ninja, que también deja sin precios a la app del usuario durante un minuto o más.
- `--no-wl-paste` abre la app como si `wl-clipboard` no estuviera instalado.
- `--size 360x760` prueba el ancho mínimo.
- Solo hay una sesión a la vez por copia del repositorio. Una segunda `up` se niega. Otro worktree tiene la suya.

Se aísla del escritorio con un `sway` sin pantalla, un D-Bus propio y carpetas temporales. No toca el portapapeles, la caché ni la ventana del usuario, que puede tener su propia copia de la app abierta.

Requisitos del sistema: `sway`, `grim`, `wtype`, `wl-clipboard`, `at-spi2-core`, `dbus-daemon` y `/usr/bin/python3` con `gi`. No uses el Python de mise: no tiene `gi`.

## Doctor

```sh
$V doctor
```

Solo lee. Comprueba los procesos, que el binario esté al día, que el portapapeles sea el aislado, que haya un solo `wl-paste` y que la ventana se pueda leer. Sale con 1 si algo falla. Ejecútalo primero cuando algo no cuadre. Si falla, `$V down` y `$V up`.

## Drive

| Orden | Qué hace |
|---|---|
| `$V copy 14` | copia un objeto como lo haría el juego. Admite índices y rangos de `core/captures.json`, nombres de `fixtures/`, archivos o `-` |
| `$V tree` | imprime el texto de la ventana, con una línea por elemento |
| `$V expect 'regex'` | espera hasta 5 s a que una línea de `tree` cumpla la expresión. `--absent` espera a que desaparezca |
| `$V click 'Deshacer'` | pulsa un botón, una liga o un grupo sin precio por su nombre |
| `$V key ctrl+z` | pulsa una tecla |
| `$V restart` | cierra y abre la app con los mismos datos |
| `$V kill-watcher` | mata el `wl-paste` de la app |
| `$V proof carpeta/nombre` | guarda captura y texto |

Capturas útiles (los índices empiezan en 0):

| Índice | Objeto |
|---|---|
| 0-28 | sesión real de 29 objetos: 15 con precio, 14 sin precio |
| 12 y 29 | The Sentry, base normal y Runemastered |
| 14 | 9 Exalted Orb, que siempre valen `9 ex` |
| 20 | un raro sin sus modificadores, Damnation Tread |
| 31 | único sin identificar |
| 32 | 1234 Exalted Orb |
| 34 | texto privado que no es un objeto |
| 35 | objeto en español |
| `regal-de-sobra` | casi 10 millones de Regal Orb: siempre da aviso |
| `otra-base` | The Sentry con una base inventada |
| `raro-bueno`, `raro-lento`, `raro-sin-reglas` | raros inventados con sus modificadores |
| `anuncio-1` a `anuncio-4` | anuncios parecidos a `raro-bueno`, a 2, 2,1, 2,4 y 5 divine |
| `anuncio-peor` | mucho peor que `raro-bueno` y a 90 divine |
| `anuncio-rival` | mejor que `raro-bueno` y a 0,5 divine |
| `anuncio-simple` | otro parecido, en el formato sin niveles de Ctrl+C |
| `moneda-prospero` | moneda mágica que puede valer mucho |
| `privado-con-separador`, `otro-idioma` | textos con la palabra SECRETO, que no debe aparecer en ningún sitio |

Los precios cambian cada hora. No compruebes valores de únicos: usa Exalted Orb, recuentos y nombres.

Lee [features/README.md](features/README.md) y sigue el archivo de la función que has cambiado.

Para repetir recetas completas, cada una en su propia sesión:

```sh
.claude/skills/verify-poe2-prices/run-features.sh deshacer ligas   # sin nombres, todas (alrededor de un minuto)
```

Ejecuta las órdenes de los archivos de `features/` que van entre comillas invertidas y empiezan por `$V` o `test`. Las demás las salta. Así, un cambio en el mapa cambia la prueba. No sustituye a mirar las imágenes.

## Evidence

`$V proof <función>/<paso>` deja `.verify/<función>/<paso>.png` y `.txt`. La carpeta está en `.gitignore` y `down` no la borra.

- Captura antes y después de la acción, no solo el final.
- Actúa como el usuario: `copy`, `click` y `key`. No llames a comandos de Tauri ni cambies el estado desde fuera.
- Mira la imagen. El texto no enseña recortes, solapes ni colores.
- Si la función escribe en disco, comprueba el archivo en `$(cat .verify/current)/cache/local.poe2-prices/`.
- `--offline` corta la red de verdad, con un espacio de red vacío. No es una simulación de la app.

## Cleanup

```sh
$V down
```

Cierra solo los procesos de esta sesión, borra su carpeta temporal y conserva `.verify/`. Ejecútalo también cuando algo falle a medias. Nunca uses `pkill wl-paste` ni `pkill poe2-prices`: el escritorio tiene sus propios `wl-paste`, y el usuario puede tener la app abierta.

## Lo que esto no prueba

- El juego: la copia pasa por XWayland y Proton. Los textos de `core/captures.json` tienen nombres y cantidades reales, pero el resto está simplificado.
- Hyprland: aquí el compositor es `sway`.
- El ratón: `click` usa accesibilidad o teclado.
- El paso del tiempo con la app abierta: `--cache-hours` solo cambia la antigüedad al arrancar.
