import { expect, test } from "@playwright/test";
import { clienteAdmin, limpiarDatos, limpiarUsuarios, prefijo } from "../db/ayudante";
import { entrarComo } from "./ayudante-admin";
import { desborde, erroresGraves, tocablesChicos } from "./chequeos-celular";

// Spec 020: comidas (empanadas, picadas) con variantes de precio, desde el panel.
test.use({ viewport: { width: 1366, height: 768 }, isMobile: false, hasTouch: false });

const admin = clienteAdmin();
let seccionId = "";

test.beforeAll(async () => {
  seccionId = (await admin.from("secciones").insert({ nombre: `Para picar ${prefijo}`, orden: 99100 }).select().single()).data!.id;
});

test.afterAll(async () => {
  await limpiarDatos();
  await admin.from("productos").delete().like("nombre", `%${prefijo}%`);
  await admin.from("secciones").delete().eq("id", seccionId);
  await limpiarUsuarios();
});

test("CA-1 y CA-2: crea una comida (sin bodega ni varietal) y le carga dos variantes", async ({ page, context }) => {
  await entrarComo(context, "vendedor");
  await page.goto("/admin/productos/nuevo");
  await page.getByLabel("Tipo", { exact: true }).selectOption("comida");
  await expect(page.getByLabel("Bodega", { exact: true })).toBeHidden();
  await expect(page.getByLabel("Varietal", { exact: true })).toBeHidden();
  await page.getByLabel("Nombre", { exact: true }).fill(`Empanadas de carne ${prefijo}`);
  await page.getByLabel("Sección", { exact: true }).selectOption(seccionId);
  await page.getByLabel("Descripción", { exact: true }).fill("Cortadas a cuchillo, al horno de barro.");
  await page.getByRole("button", { name: "Guardar" }).click();
  await page.waitForURL(/\/admin\/productos\/[0-9a-f-]{36}/);

  await page.getByRole("link", { name: /^Precios/ }).click();
  const alta = page.getByRole("form", { name: "Agregar precio" });
  await expect(alta.getByLabel("Descripción de Tango")).toHaveCount(0);
  await alta.getByLabel("Variante").fill("Unidad");
  await alta.getByLabel("Precio").fill("2.500");
  await alta.getByRole("button", { name: "Agregar" }).click();
  const lista = page.getByRole("list", { name: "Precios" });
  await expect(lista.getByRole("listitem")).toHaveCount(1);

  // La segunda necesita nombre.
  await alta.getByLabel("Precio").fill("27.000");
  await alta.getByRole("button", { name: "Agregar" }).click();
  await expect(alta.getByText("Escribí el nombre de la variante (por ejemplo, Unidad o Docena).")).toBeVisible();
  await alta.getByLabel("Variante").fill("Docena");
  await alta.getByRole("button", { name: "Agregar" }).click();
  await expect(lista.getByRole("listitem")).toHaveCount(2);
  await expect(lista).toContainText("Unidad");
  await expect(lista).toContainText("Docena");
  await expect(lista).toContainText("$ 27.000");

  // Repetida, no.
  await alta.getByLabel("Variante").fill("docena");
  await alta.getByLabel("Precio").fill("30.000");
  await alta.getByRole("button", { name: "Agregar" }).click();
  await expect(alta.getByRole("alert")).toHaveText("Este plato ya tiene una variante con ese nombre.");

  // Sin stock y editar, como las añadas.
  await lista.getByRole("switch", { name: "Stock de Docena" }).click();
  await expect(lista.getByRole("switch", { name: "Stock de Docena" })).not.toBeChecked();
  await lista.getByRole("button", { name: "Más acciones para Unidad" }).click();
  await page.getByRole("menuitem", { name: "Editar" }).click();
  await page.getByRole("listitem").getByLabel("Precio").fill("2.800");
  await page.getByRole("listitem").getByRole("button", { name: "Guardar" }).click();
  await expect(lista).toContainText("$ 2.800");

  const { data } = await admin
    .from("anadas")
    .select("variante, precio, en_stock, codigo_tango, productos!inner(nombre, tipo)")
    .eq("productos.nombre", `Empanadas de carne ${prefijo}`)
    .order("precio");
  expect(data!.map((a) => [a.variante, a.precio, a.en_stock, a.codigo_tango])).toEqual([
    ["Unidad", 2800, true, null],
    ["Docena", 27000, false, null],
  ]);
});

test("CA-4: una comida no ofrece Sugerir con IA y los pedidos de a muchos la dejan afuera", async ({ page, context }) => {
  await admin.from("ajustes_ia").update({ activa: true }).eq("id", 1);
  try {
    const nombre = `Picada patagónica ${prefijo}`;
    const id = (await admin.from("productos").insert({ tipo: "comida", nombre, seccion_id: seccionId }).select().single()).data!.id;
    await entrarComo(context, "vendedor");
    await page.goto(`/admin/productos/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(nombre);
    await expect(page.getByRole("button", { name: "Sugerir con IA" })).toHaveCount(0);

    await page.goto(`/admin?q=${encodeURIComponent(nombre)}`);
    await page.getByRole("button", { name: "Elegir varios" }).click();
    await page.getByRole("checkbox", { name: `Elegir ${nombre}` }).check();
    await page.getByRole("button", { name: "Sugerir con IA" }).click();
    await expect(page.getByRole("dialog").getByText(/^Ninguno de los elegidos necesita una sugerencia/)).toBeVisible();
    expect((await admin.from("sugerencias").select("id").eq("producto_id", id)).data).toEqual([]);
  } finally {
    await admin.from("ajustes_ia").update({ activa: false }).eq("id", 1);
  }
});

test.describe("CA-4 de la spec (T5): en el celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test("la ficha de una comida y su pestaña Precios: sin errores graves, sin scroll horizontal y con botones de 44 px", async ({ page, context }) => {
    const id = (await admin.from("productos").insert({ tipo: "comida", nombre: `Tabla de quesos ${prefijo}`, seccion_id: seccionId }).select().single()).data!.id;
    await admin.from("anadas").insert([
      { producto_id: id, tipo: "sin_anada", variante: "Para 2", precio: 18000, en_stock: true },
      { producto_id: id, tipo: "sin_anada", variante: "Para 4", precio: 32000, en_stock: true },
    ]);
    await entrarComo(context, "vendedor");
    for (const ruta of [`/admin/productos/${id}`, `/admin/productos/${id}?pestana=anadas`]) {
      await page.goto(ruta);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(`Tabla de quesos ${prefijo}`);
      expect(await erroresGraves(page)).toEqual([]);
      expect(await desborde(page)).toBeLessThanOrEqual(0);
      expect(await tocablesChicos(page)).toEqual([]);
    }
  });
});
