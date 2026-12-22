# Precios de PoE2

App de escritorio para Linux que dice cuánto vale tu inventario de Path of Exile 2. En el juego, pon el cursor sobre cada objeto y pulsa Ctrl+C. La ventana suma su valor en divine y exalted sin que salgas del juego.

- Los precios vienen de [poe.ninja](https://poe.ninja/poe2/economy) y se guardan una hora. Si la red falla, usa los últimos y lo avisa.
- Señala los precios poco fiables y explica por qué.
- Son precios de anuncios: no miran las tiradas de tu objeto. No valora los objetos mágicos.
- Copia un raro tuyo con Ctrl+Alt+C y te dirá qué modificadores marcar en el buscador del juego. Son reglas escritas a mano (`core/wanted.ts`), no datos del mercado.
- Para ponerle precio, copia con Ctrl+Alt+C uno o más anuncios parecidos del mercado del juego. La app los compara con el tuyo y da un precio para vender pronto y, debajo, el rango probable. Con menos de 5 es poco fiable; con 10 acierta más.
- Arriba eliges ver los precios en divine, chaos o exalted. Los anuncios se guardan una semana en tu equipo, por liga.
- Solo mira textos con el formato de un objeto. El resto de lo que copies se descarta sin guardarlo ni registrarlo.

## Requisitos

- El juego en inglés.
- `wl-clipboard` y un compositor de Wayland donde funcione `wl-paste --watch`, como Hyprland o Sway.
- Para compilar: Rust, Node 24 o posterior, `webkit2gtk-4.1`, `gtk3` y `libsoup3`. Con [mise](https://mise.jdx.dev), `mise install` instala Rust.

## Uso

```sh
npm install
npm run tauri dev                    # desarrollo
npm run tauri build -- --no-bundle   # deja el binario en src-tauri/target/release/poe2-prices
```

## Pruebas

```sh
npm test
npm run typecheck
cd src-tauri && cargo test && cargo clippy -- -D warnings
```

`npm run demo` valora las capturas de `core/captures.json` sin red, con las respuestas de poe.ninja que haya en `prototype/.cache`.

El diseño está en [core/DESIGN.md](core/DESIGN.md).
