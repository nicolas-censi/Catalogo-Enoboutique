import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { clienteAdmin, prefijo } from "../db/ayudante";
import { desborde, erroresGraves } from "./chequeos-celular";

// Spec 020, CA-3: las comidas en la carta, con foto, descripción y sus variantes.
const admin = clienteAdmin();
const ids: Record<string, string> = {};
const nombre = `Empanadas criollas ${prefijo}`;
const fotoRuta = () => `productos/${ids.empanada}/foto.jpg`;

test.beforeAll(async () => {
  ids.seccion = (await admin.from("secciones").insert({ nombre: `Para picar ${prefijo}`, orden: 99200 }).select().single()).data!.id;
  ids.empanada = (
    await admin
      .from("productos")
      .insert({ tipo: "comida", nombre, seccion_id: ids.seccion, descripcion: "De carne cortada a cuchillo, al horno de barro." })
      .select()
      .single()
  ).data!.id;
  await admin.storage.from("fotos").upload(fotoRuta(), readFileSync(join(__dirname, "..", "fixtures", "botella-chica.jpg")), { contentType: "image/jpeg" });
  await admin.from("productos").update({ foto_path: fotoRuta() }).eq("id", ids.empanada);
  await admin.from("anadas").insert([
    { producto_id: ids.empanada, tipo: "sin_anada", variante: "Docena", precio: 27000, en_stock: true },
    { producto_id: ids.empanada, tipo: "sin_anada", variante: "Unidad", precio: 2500, en_stock: true },
    { producto_id: ids.empanada, tipo: "sin_anada", variante: "Media docena", precio: 14000, en_stock: false },
  ]);
});

test.afterAll(async () => {
  await admin.storage.from("fotos").remove([fotoRuta()]);
  await admin.from("productos").delete().eq("id", ids.empanada);
  await admin.from("secciones").delete().eq("id", ids.seccion);
});

test("en la sección: nombre, descripción y variantes con precio (sin las que no tienen stock)", async ({ page }) => {
  // Directo a la sección: el inicio guarda en caché la lista de secciones (y esta se creó
  // en la base, sin pasar por el panel, que es el que avisa a la carta).
  await page.goto(`/seccion/${ids.seccion}`);
  const plato = page.getByRole("article").filter({ hasText: nombre });
  await expect(plato.getByRole("heading")).toHaveText(nombre);
  // A diferencia de los vinos, en la sección las comidas muestran foto y descripción.
  await expect(plato).toContainText("De carne cortada a cuchillo, al horno de barro.");
  const foto = plato.getByRole("img");
  await expect(foto).toBeVisible();
  // En la sección las fotos cargan con demora (lazy): se espera a que terminen.
  await expect.poll(() => foto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(plato).toContainText("Unidad");
  await expect(plato).toContainText("$ 2.500");
  await expect(plato).toContainText("Docena");
  await expect(plato).toContainText("$ 27.000");
  await expect(plato).not.toContainText("Media docena");
  expect(await erroresGraves(page)).toEqual([]);
  expect(await desborde(page)).toBeLessThanOrEqual(0);
});

test("en el detalle: foto, descripción y variantes de la más barata a la más cara", async ({ page }) => {
  await page.goto(`/producto/${ids.empanada}`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(nombre);
  await expect(page.getByText("De carne cortada a cuchillo, al horno de barro.")).toBeVisible();
  const foto = page.getByRole("img", { name: new RegExp(nombre) });
  await expect(foto).toBeVisible();
  expect(await foto.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const filas = await page.getByText(/^(Unidad|Docena)$/).allTextContents();
  expect(filas).toEqual(["Unidad", "Docena"]);
  expect(await erroresGraves(page)).toEqual([]);
});

test("el buscador de la carta encuentra la comida", async ({ page }) => {
  await page.goto(`/buscar?q=${encodeURIComponent(`empanadas criollas ${prefijo}`)}`);
  await expect(page.getByRole("article").filter({ hasText: nombre })).toContainText("$ 2.500");
});
