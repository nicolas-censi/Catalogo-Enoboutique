# 020 – Diseño técnico

## Datos (migración)
- `tipo_producto` suma el valor `comida` (en una migración aparte: Postgres no deja usar
  un valor nuevo de un enum en la misma transacción que lo agrega).
- `anadas` suma la columna `variante text` (nombre de la variante de una comida; null en
  vinos y demás). Índice único parcial `(producto_id, lower(variante))` donde
  `variante is not null`.
- `anadas.codigo_tango` y `anadas.descripcion_tango` pasan a admitir null **solo para
  comidas** (lo controla el trigger de validación); el código sigue siendo único cuando
  está. Solo las comidas pueden tener `variante`.
- El trigger `validar_presentacion_unica` deja pasar varias filas `sin_anada` para
  `comida` (sigue exigiendo `sin_anada`, sin año). Con más de una variante, todas deben
  tener nombre.
- `carta_publica` (y las funciones de búsqueda de la carta, que devuelven sus columnas)
  suman `variante`. La regla de stock no cambia.

## Panel
- `FormularioProducto`: opción **Comida**; con Comida se ocultan Bodega y Varietal.
- Ficha de una comida: la pestaña "Añadas y precios" se llama **Precios**; el formulario
  de agregar/editar pide **Variante** (opcional si es la única), **Precio**, **Código de
  Tango** (opcional) y **Disponible**. Reusa `EditorAnadas` con `esComida`.
- Validación (`lib/admin/validacion.ts`): variante hasta 40 caracteres; obligatoria si
  ya hay otra; sin repetir dentro del plato.
- `SugerenciaProducto` y `pedirSugerencias`: excluyen `tipo = 'comida'`.

## Carta
- `TarjetaProducto` y la página del producto: la etiqueta de cada fila es la variante
  (o el año para los vinos). Sin bodega · varietal para las comidas.
- En la sección, a diferencia de los vinos, cada comida muestra una foto chica y la
  descripción (se eligen por la foto). Las variantes van de la más barata a la más cara.
- Orden: sin cambios en la consulta (sin bodega, ordena por precio).

## Importación
- `lib/tango/reporte.ts` sigue devolviendo `null` para PR: nada cambia.
- La lista "En la carta pero no en el archivo" no cuenta las filas sin código de Tango.

## Tests
- DB: varias variantes para comida; nombres repetidos rechazados; vino/destilado siguen
  con una sola presentación; comida sin código de Tango aceptada; `carta_publica`
  devuelve `variante`.
- Unit: validación de variantes.
- E2E: crear comida con dos variantes desde el panel, verla en la carta con foto,
  descripción y precios; sin stock se esconde; sin "Sugerir con IA"; axe y 390 px.
