# Núcleo de precios: diseño

Idea central: **la sesión guarda lo que se leyó, no lo que valía**. El precio, los avisos, los grupos y el total se calculan cada vez con `valueSession(sesión, precios)`. Si los precios se refrescan o vuelve la red, todo se revalora solo. Deshacer es volver a la sesión anterior.

```
texto ──parseItem──> Reading ──add──> Session ─┐
                                               ├─ valueSession ──> Report ──messages──> pantalla
poe.ninja / caché ──loadBook──> PriceBook ─────┘
```

## Forma de los datos

- `Reading`: `stack` (nombre, cantidad), `unique` (nombre, base), `rare` (nombre, base, clase, modificadores) o `unpriceable` (motivo, etiqueta). La etiqueta es `null` si no supimos leer el texto.
- `Session`: `readonly Reading[]`. Vacía es `EMPTY`.
- `Quote`: hechos del mercado, es decir, precio en divine, actividad (anuncios o unidades) y mínimo de la semana.
- `Doubt`: `few-ads`, `few-trades`, `more-than-market` o `spike`, cada una con el número que la explica. Se decide al valorar, porque una de ellas depende de cuántas unidades tienes.
- `PriceBook`: precios, cambio exalted/divine y el estado de cada categoría (`fresh`, `old` con hora y causa, `missing` con causa).
- `Report`: `lines` (de más a menos valor), `unpriced` (grupos), `total` y `doubtful`, la parte del total que es dudosa.

La clave de un único es nombre **y** base: The Sentry vale 0,81 ex o 228 ex según la base. No hay búsqueda aproximada. Si falta la base exacta, el objeto queda sin precio.

## Módulos y límites

| Archivo | Sabe de | No sabe de |
|---|---|---|
| `item.ts` | formato del texto del juego | precios |
| `quotes.ts` | JSON de poe.ninja y su validación | caché, sesión, dudas |
| `doubts.ts` | umbrales de duda | JSON, textos |
| `cached.ts` | caché de 1 h y qué usar cuando algo falla | qué guarda, disco y red reales (`Resource`) |
| `book.ts` | las 22 categorías | caché, disco y red reales |
| `leagues.ts` | lista de ligas de poe.ninja | cuál está elegida |
| `compare.ts` | parecido entre raros y rango de precio | portapapeles, textos |
| `wanted.ts` | qué busca cada comprador en un raro | precios, textos |
| `session.ts` | sumar, agrupar | textos para el jugador |
| `messages.ts` | todo el español que se muestra | reglas |

## API pública

```ts
loadBook(resourceOf: (type) => Resource): Promise<PriceBook> // nunca rechaza
loadLeagues(resource): Promise<Loaded<League[]>>      // nunca rechaza
add(session, raw): Session                            // la misma sesión si no es un objeto
EMPTY: Session                                        // empezar de cero
valueSession(session, book): Report
doubtText(d, exPerDiv)  reasonText[r]  sourceNotices(book, now) // textos
```

`Resource` son cuatro funciones: `now`, `download`, `readCache`, `writeCache`. `resourceOf` pertenece a una liga, y quien lo crea la incluye en la URL y en la clave de caché.

## Fiabilidad

Pregunta útil para el jugador: ¿es probable que este precio sea muy distinto mañana? La medí con los fixtures: qué parte de los objetos cambió más de ×1,5 (arriba o abajo) entre el penúltimo y el último punto de su serie.

| Duda | Regla | Con duda | Sin duda | Marca |
|---|---|---|---|---|
| Pocos anuncios (únicos) | `listingCount < 20` | 58 % | 27 % | 145 de 779 |
| Poco comercio (apilables) | `volumePrimaryValue / primaryValue < 10` unidades | 34 % | 14 % | 101 de 666 |
| Subida brusca (ambos) | último ≥ 3 × mínimo de la semana | 57 % únicos, 35 % apilables | 25 % y 14 % | 64 y 43 |

La subida se midió solo entre los que no caen en las otras dos reglas y usando los puntos anteriores al día que se predice.

Hay un cuarto aviso, `more-than-market`: tienes más unidades de las que se comercian. No predice un cambio de precio. Avisa de que te costará venderlo todo a ese precio. poe.ninja no indica el periodo de ese volumen, así que el texto tampoco.

**Por qué esos cortes**
- 20 anuncios: el salto ocurre en el 54 % de los que tienen entre 10 y 19, y en el 32 % de los que tienen entre 20 y 29. Subir a 50 marcaría el 29 % del catálogo para ganar poco.
- 10 unidades: se dividen los divine movidos entre el precio porque 1 divine de volumen son 300 exalted o media gema. Con 20 unidades se marcaría el 24 % y la señal no mejora (32 %).
- ×3: con ×2 se marca el doble de únicos (16 %) y la señal baja al 49 %. Con ×4 sube al 61 %, pero se escapan un tercio de los casos.

**Por qué no salta siempre.** Marca el 23 % del catálogo de únicos, pero ese catálogo incluye 268 variantes Runeforged/Runemastered, casi todas con pocos anuncios (mediana 18). Ponderado por número de anuncios, que se parece más a lo que la gente lleva encima, marca el **2 %**. En la sesión real salta en 1 línea de 15: Candlemaker, que aporta 51 de los 89 ex.

**Reglas descartadas con datos**
- Cambio semanal absoluto: la mediana ya es 62,7 %. Avisaría de casi todo.
- Bajadas: el 37 % de los únicos vale 3 veces menos que su máximo semanal. Es lo normal en la liga y anticipa poco (35 % frente a 25 %).
- Diferencia con otras bases: la variante rara vale 57 veces más en mediana. La diferencia es normal, no una señal de error.

- Compensar la caída del exalted midiendo también en esa moneda (candidato 3). Con la misma medición, sus avisos aciertan el 46 % en únicos, frente al 56 % de esta regla.

**Cómo se muestra.** El motivo va bajo la línea con su número: «solo 15 en venta: el precio lo marcan muy pocos vendedores». El total no excluye lo dudoso; dice cuánto depende de ello.

**Límites.** Es una foto de un solo día de una liga joven, y la muestra de subidas en apilables es de 20 casos. El recuento de anuncios es el de hoy, no el de ayer. Conviene repetir la medida dentro de unas semanas. El precio de un único tampoco distingue buenas y malas tiradas.

## Raros

No hay una fuente permitida con precios de raros de PoE2: los alijos públicos de la API de GGG son solo de PoE1 y sus términos prohíben extraer datos de la web. Por eso `judge()` da una orientación, y el precio sale solo de los anuncios que copia el propio jugador.

- **Por comprador.** Un raro vale por dos o tres modificadores que sirven a la misma persona. `wanted.ts` tiene una tabla de compradores por tipo de objeto, y se elige el que más aprovecha el objeto. Daño de fuego y de frío en la misma varita no se suman.
- **Por nivel.** El juego dice el nivel de cada modificador y 1 es el mejor. Los niveles 1 y 2 dan 2 puntos; 3, 4 y los que no traen nivel, 1; el resto, 0. Solo puntúa lo principal para ese comprador. Resistencias y atributos cuentan como complemento.
- **Veredicto.** `high` pide 4 puntos y 3 modificadores útiles sin contar atributos. `look`, 2 puntos y 2 útiles, o 3 de nivel 1 o 2. Unas botas sin velocidad de movimiento de nivel 4 o mejor son siempre `cheap`.
- **Límites.** Los cortes se eligieron mirando 14 raros de ejemplo de Exiled Exchange 2 y solo dos traían precio. Después se corrigieron con los precios de un jugador: tres de esos raros son ahora una prueba. Siguen siendo muy pocos. No miran la base, la calidad ni el nivel de objeto. Joyas, mapas y tablillas no tienen reglas.

### Precio por comparación

Sirven los dos formatos del juego. Con Ctrl+Alt+C llegan los niveles, que solo hacen falta para decir qué marcar. Con Ctrl+C no llegan, y basta para comparar.

Un raro con la línea `Note: ~b/o` es un anuncio de otro jugador; sin ella es tuyo. Si copias uno tuyo ya puesto a la venta, contará como anuncio.

`estimate()` toma los 10 anuncios más parecidos de la misma clase y hace cuatro cosas:

1. Mide el parecido, dando más peso a lo que busca algún comprador. En armas usa el daño por segundo total y en armaduras la defensa total, así que cuentan la base y la calidad.
2. Corrige cada precio según cuánto sube con la calidad entre esos mismos anuncios. Con pocos corrige menos.
3. Da el precio para vender pronto: el del 25 % más barato. Debajo, el rango entre el 15 % y el 85 %. Pesan más los anuncios más parecidos.
4. Si algún anuncio es igual o mejor en todo, ninguno de los dos pasa de su precio.

El 25 % es una decisión, no una medida. En simulación acierta más el 10 %, pero solo si se supone que casi nadie pide de menos. Con 9 guantes reales, el 10 % daba casi siempre el precio del más barato, y el riesgo es malvender.

Con esos 9 guantes, ocultando el precio de cada uno, el rango contuvo 5. Su centro quedó entre la mitad y el doble en 3, y la mediana simple en 4. Dos guantes parecidos al 92 % pedían 1 chaos y 1 divine: el precio pedido depende mucho de quién vende.

Se midió con 40 mercados **simulados** y 100 objetos en cada uno. La cifra es la parte de las veces que el centro del rango queda entre la mitad y el doble del precio real:

| Anuncios | Esta regla | Sin corregir | Mediana de lo copiado | El rango se ensancha |
|---|---|---|---|---|
| 1 | 30 % | 30 % | 30 % | ×5 por cada lado |
| 3 | 37 % | 36 % | 33 % | ×2 |
| 5 | 41 % | 37 % | 35 % | ×1,5 |
| 10 | 46 % | 37 % | 32 % | nada |

El ensanche está elegido para que el precio real caiga dentro unas 6 de cada 10 veces, también con un solo anuncio. De 6 a 9 está interpolado. «Sin corregir» se midió con un filtro de parecido que ya no existe.

Todo esto sirve para elegir entre reglas, no para saber cuánto acierta en el juego. Falta medirlo con más anuncios reales y otros tipos de objeto. Sin ningún anuncio no se da precio: sería inventarlo.

## Agrupación

- **Con precio:** una línea por objeto distinto. Las copias se suman y se ve cuántas hubo (`3 copias`), así se detecta una copia por error.
- **Sin precio:** debajo, un grupo por motivo con su recuento. Primero los que el jugador puede arreglar.

| Motivo | Cuándo |
|---|---|
| `source-down` | no se cargó una categoría donde podría estar |
| `unreadable` | parece un objeto, pero no está en inglés o cambió el formato |
| `unidentified` | único sin identificar |
| `other-base` | poe.ninja tiene ese único en otras bases, pero no en la tuya |
| `not-listed` | se cargó todo y poe.ninja no lo tiene |
| `no-details` | raro copiado sin sus modificadores |
| `no-rules` | raro de un tipo sin reglas, como los mapas |
| `magic` | fuera de alcance |
| `coin` | moneda de Prospero: mágica, sin precio en poe.ninja y a veces carísima |

`source-down` y `not-listed` están separados a propósito: decir «no tiene precio» cuando falló la descarga sería mentir. La demo comprueba que líneas y grupos suman todas las lecturas.

**Privacidad.** `parseItem` es el único que ve el texto. Si no es un objeto devuelve `null` y no queda rastro. Otro idioma se detecta por estructura (dos líneas `etiqueta: valor`, nombre y separador). Como ese texto podría ser otra cosa, solo se cuenta, sin guardar ni una palabra.

## Caché y fallos

| Situación | Resultado |
|---|---|
| Caché de menos de 1 h | se usa, sin red |
| Caducada y descarga correcta | se usa y se guarda |
| Caducada y falla la red, llega vacía o llega rota | precios antiguos y aviso con antigüedad y causa |
| Sin caché y falla | categoría `missing`: aviso y grupo `source-down` |
| Caché ilegible o con hora futura | se vuelve a descargar |

- Una lista vacía con HTTP 200 **no pisa la caché buena** y siempre produce aviso.
- Cada categoría falla por separado. Los avisos se juntan por causa: sin red sale uno, no 22.
- `parseOverview` nunca lanza, venga lo que venga de la red o del disco. Un histórico roto solo quita el aviso de subida.
- Una línea suelta sin precio válido se descarta. Si no queda ninguna, la respuesta cuenta como rota.
- Las ligas con poco comercio, como Standard, cotizan en exalted. `parseOverview` lo pasa a divine.
- El cambio exalted/divine sale de Currency o, si falta, de la primera categoría cargada. Varía menos de un 1 % entre ellas.

## Encaje en Tauri 2

**TypeScript (en la webview): todo este núcleo.** Son funciones puras sobre un par de miles de datos. No ganan nada en Rust, y separarlo obligaría a duplicar los tipos a ambos lados.

**Rust: solo lo que toca el sistema.** Son cuatro comandos y la ventana no tiene permiso para ningún otro.
- *`watch_clipboard`:* lanza `wl-paste --type text --watch` y corta su salida por `\0`. Cada emisión termina con el valor de `CLIPBOARD_STATE` y el código de salida de `cat`. Rust solo deja pasar textos enteros, no sensibles, de hasta 16 KB y con una línea `--------`. Así lo privado no llega ni a la webview. No escribe el texto en ningún registro.
- *Arranque:* si ya había texto copiado, `wl-paste` empieza emitiéndolo. Si había una imagen no emite nada, y descartar la primera emisión perdería la primera copia. Por eso Rust lee el texto antes de vigilar y descarta la primera emisión solo si es igual.
- *Si `wl-paste` muere:* la interfaz lo dice y ofrece reiniciarlo. Una escucha nueva sustituye a la anterior, que se calla.
- *Si la app muere:* el núcleo de Linux mata `wl-paste` (`PR_SET_PDEATHSIG`). Su hijo dura 2 s como mucho, porque lee con `timeout`.
- *`fetch_json`:* solo descarga de `https://poe.ninja/poe2/api/economy/`, sin redirecciones, con límite de 20 s y error si no es 2xx. Evita depender de CORS y de permisos de red en la webview.
- *`read_cache` / `write_cache`:* JSON en el directorio de caché de la app, con escritura en temporal y renombrado.

**Interfaz:** guarda `history` y `book`. `history` es una lista de sesiones. Copiar un objeto o empezar de cero añade una, y deshacer quita la última, así que también recupera lo borrado por error. Los precios se cargan al arrancar, al cambiar de liga, al pulsar «Reintentar» y al llegar una lectura si pasaron 5 minutos desde la última carga. Esa revisión solo descarga lo que ya tenga más de 1 h, contada desde su descarga. No usa un temporizador, porque una ventana oculta puede frenarlo.

**Por comprobar en el juego real** (no está en los fixtures):
- La frase «You cannot use this item» antes del nombre. La admito porque PoE 1 la usa.
- La línea `Level:` de las gemas sin tallar.
- Que un Ctrl+C no emita dos eventos. Contarlo dos veces sería indistinguible de copiar dos veces, por eso se muestran las copias.

## Alternativas rechazadas

1. **Guardar el precio en cada lectura**, como el prototipo. Un objeto copiado sin red quedaría sin precio para siempre, y una sesión larga mezclaría precios de horas distintas.
2. **Núcleo en Rust.** Más seguro en tipos, pero la interfaz necesita los mismos datos y aquí no hay cálculo pesado.
3. **Nota de confianza de 0 a 100.** Un «62» no explica nada ni se puede justificar con estos datos. Un motivo con su número, sí.
4. **Excluir lo dudoso del total**, o dar un rango. Excluir esconde valor real. Un rango exige un margen de error que poe.ninja no publica.
5. **Clase `Session` con eventos.** Una lista inmutable y dos operaciones bastan, y se prueban sin montar nada.
6. **Deducir la categoría de `Item Class`** para afinar `source-down`. Añade una tabla que se rompe con cada liga, y solo mejora el texto durante un fallo parcial.
7. **Guardar en caché los precios ya procesados.** Ocupa menos, pero cambiar un umbral obligaría a invalidarla.
8. **Lista cerrada de cabeceras por idioma.** Solo tengo una muestra en español. La estructura sirve para todos.
