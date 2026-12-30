# 020 – Comidas en la carta (empanadas, picadas)

**Estado:** Implementada (2026-12-30)

## Objetivo
Sumar a la carta los platos que se sirven en el local (empanadas, picadas y similares),
cada uno con foto, descripción y uno o varios precios (por ejemplo, empanada por unidad y
por docena). Van en una sección propia que el encargado crea y ordena como cualquier otra.

## Historias de usuario
- Como **cliente**, quiero **ver las comidas con foto, descripción y precio** para pedir
  algo para acompañar el vino.
- Como **vendedor**, quiero **cargar un plato con sus variantes de precio** (unidad,
  docena; para 2, para 4) sin depender de Tango.

## Criterios de aceptación
### CA-1: Tipo de producto "Comida"
- **Dado** el formulario de Nuevo producto o la ficha
- **Cuando** el vendedor elige el tipo
- **Entonces** puede elegir **Comida**, además de Vino, Destilado, Aceite y Almacén.
- Y una comida no tiene bodega ni varietal (los campos no se muestran) ni código de
  barras obligatorio.

### CA-2: Variantes de precio
- **Dado** la ficha de una comida, pestaña **Precios**
- **Cuando** el vendedor agrega una variante con **nombre** (por ejemplo "Unidad",
  "Docena", "Para 2") y **precio**
- **Entonces** queda guardada; una comida puede tener una o varias variantes.
- Y cada variante puede marcarse **Disponible / Sin stock**, cambiarse o borrarse, como
  las añadas.
- Y el código de Tango es **opcional** (las comidas no se importan de Tango).
- Y si la comida tiene una sola variante, el nombre puede quedar vacío.
- Y dos variantes del mismo plato no pueden llamarse igual.

### CA-3: En la carta
- **Dado** una sección con comidas (por ejemplo "Para picar")
- **Cuando** el cliente la abre
- **Entonces** cada plato se ve con su nombre, foto, descripción y sus variantes con
  puntos guía hasta el precio ("Unidad ........ $ 2.500"), con el mismo estilo que los
  vinos; con una sola variante sin nombre, solo el precio.
- Y las variantes sin stock no se ven; si no queda ninguna, el plato no se ve.
- Y el buscador de la carta encuentra las comidas por nombre.
- Y la sección se ordena como las demás: los destacados primero, en el orden elegido; el
  resto, del más caro al más barato.

### CA-4: Sin IA ni Tango para las comidas
- **Dado** una comida
- **Cuando** se mira su ficha o se piden sugerencias para varios productos
- **Entonces** no se ofrece **Sugerir con IA** para ella (la foto tiene que ser del plato
  del local, no una de internet) y los pedidos de a muchos la dejan afuera.
- Y la importación de Tango no las toca (como hoy con las comidas, código PR).

## Fuera de alcance
- Importar las comidas desde Tango.
- Opciones a elegir por el cliente (gustos de empanada, armado de picada) o pedidos.
- Alérgenos o apto celíacos.

## Preguntas abiertas
- [x] ¿La pestaña se llama "Precios" o "Variantes"? → **Precios**.

## Ideas para más adelante
- Marcar platos como "Apto celíacos" o "Vegetariano".
- Importar comidas desde Tango (código PR) si algún día los precios están ahí.
