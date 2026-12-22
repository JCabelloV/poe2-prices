# Resultado de la arena

**Base: candidato 1.** Los tres llegaron por separado a la misma forma: la sesión guarda lecturas y una función pura calcula el informe. También coinciden en dejar el núcleo en TypeScript y solo el portapapeles, la red y el disco en Rust.

**Juez.** Codex puntuó sin saber qué modelo hizo cada candidato: 24, 23 y 22 sobre 30. La primera elección del agente principal era el candidato 3. La cambió tras medir qué avisos preceden a un cambio de precio mayor de x1,5 en el último día:

| Regla | Con aviso | Sin aviso |
|---|---|---|
| Subida, candidato 1 (únicos con 30 anuncios o más) | 56 % de 41 | 25 % |
| Subida, candidato 3 (los mismos) | 46 % de 50 | 25 % |
| Menos de 20 anuncios (candidato 1) | 58 % de 137 | 27 % |
| Menos de 30 anuncios (candidatos 2 y 3) | 51 % de 184 | 27 % |
| Menos de 10 unidades (candidatos 1 y 2) | 34 % de 101 | 14 % |
| Menos de 3 unidades (candidato 3) | 23 % de 40 | 17 % |

Es un solo día de una liga y las muestras de subidas son pequeñas.

**Injertos**
- Del 2: aviso si tienes más unidades de las que se comercian, rechazo de cantidades ilegibles y juicio de fiabilidad en su propio módulo.
- Del 3: motivo "precio en otras bases", el aviso de subida dice el precio anterior, filtro `CLIPBOARD_STATE` y la idea de sus pruebas.
- De los defectos que halló Codex: datos malformados ya no abortan la carga ni pisan la caché, y los objetos sin precio conservan su cantidad.

**Rechazado**
- Compensar la caída del exalted (candidato 3, sugerido por Codex): acierta menos en la medición.
- Aviso de desplome (candidato 2): las bajadas anticipan poco.
- Lista de cabeceras por idioma (candidato 2): solo hay una muestra real.

**Riesgo conocido.** Un texto privado con dos líneas `etiqueta: valor` y un separador `--------` suma uno a "no se pueden leer". No se guarda nada de su contenido.
