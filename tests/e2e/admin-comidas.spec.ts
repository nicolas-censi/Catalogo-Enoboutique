import { expect, test } from "@playwright/test";
import { clienteAdmin, limpiarDatos, limpiarUsuarios, prefijo } from "../db/ayudante";
import { entrarComo } from "./ayudante-admin";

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
