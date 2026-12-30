import { afterAll, describe, expect, it } from "vitest";
import { clienteAdmin, clienteAnon, limpiarDatos, prefijo } from "./ayudante";

// Spec 020, T1: comidas (empanadas, picadas) con variantes de precio.
afterAll(limpiarDatos);

const admin = clienteAdmin();
let contador = 0;

async function crearProducto(tipo: string, seccionId: string | null = null) {
  const { data, error } = await admin
    .from("productos")
    .insert({ tipo, nombre: `${prefijo} ${tipo} ${++contador}`, seccion_id: seccionId })
    .select()
    .single();
  if (error) throw error;
  return data;
}

/** Variante de una comida: sin código ni descripción de Tango. */
const variante = (productoId: string, nombre: string | null, precio = 2500, campos: Record<string, unknown> = {}) => ({
  producto_id: productoId,
  tipo: "sin_anada",
  variante: nombre,
  precio,
  en_stock: true,
  ...campos,
});

describe("CA-1 y CA-2: comidas con variantes", () => {
  it("una comida admite varias variantes con nombre, sin código ni descripción de Tango", async () => {
    const empanada = await crearProducto("comida");
    const { error } = await admin.from("anadas").insert([variante(empanada.id, "Unidad", 2500), variante(empanada.id, "Docena", 27000)]);
    expect(error).toBeNull();
    const { data } = await admin.from("anadas").select("variante, precio, codigo_tango").eq("producto_id", empanada.id).order("precio");
    expect(data).toEqual([
      { variante: "Unidad", precio: 2500, codigo_tango: null },
      { variante: "Docena", precio: 27000, codigo_tango: null },
    ]);
  });

  it("una sola variante puede no tener nombre; con dos, todas necesitan nombre", async () => {
    const picada = await crearProducto("comida");
    expect((await admin.from("anadas").insert(variante(picada.id, null, 18000))).error).toBeNull();
    const segunda = await admin.from("anadas").insert(variante(picada.id, "Para 4", 32000));
    expect(segunda.error?.code).toBe("23514");
  });

  it("dos variantes del mismo plato no pueden llamarse igual (sin importar mayúsculas)", async () => {
    const empanada = await crearProducto("comida");
    await admin.from("anadas").insert(variante(empanada.id, "Unidad"));
    const repetida = await admin.from("anadas").insert(variante(empanada.id, "unidad", 3000));
    expect(repetida.error?.code).toBe("23505");
  });

  it("una comida no lleva año", async () => {
    const empanada = await crearProducto("comida");
    const conAnio = await admin.from("anadas").insert(variante(empanada.id, "Unidad", 2500, { tipo: "con_anio", anio: 2024 }));
    expect(conAnio.error?.code).toBe("23514");
  });

  it("el nombre de la variante no puede estar vacío ni pasar de 40 caracteres", async () => {
    const empanada = await crearProducto("comida");
    expect((await admin.from("anadas").insert(variante(empanada.id, "   "))).error?.code).toBe("23514");
    expect((await admin.from("anadas").insert(variante(empanada.id, "x".repeat(41)))).error?.code).toBe("23514");
  });
});

describe("los demás tipos no cambian", () => {
  it("un destilado sigue teniendo una sola presentación y necesita código de Tango", async () => {
    const whisky = await crearProducto("destilado");
    const sinCodigo = await admin.from("anadas").insert({ producto_id: whisky.id, tipo: "sin_anada", precio: 98000, descripcion_tango: "W X" });
    expect(sinCodigo.error?.code).toBe("23514");
    const conCodigo = { producto_id: whisky.id, tipo: "sin_anada", precio: 98000, descripcion_tango: "W X", codigo_tango: `${prefijo}-w1` };
    expect((await admin.from("anadas").insert(conCodigo)).error).toBeNull();
    expect((await admin.from("anadas").insert({ ...conCodigo, codigo_tango: `${prefijo}-w2` })).error?.code).toBe("23514");
  });

  it("un vino sin código de Tango se rechaza", async () => {
    const vino = await crearProducto("vino");
    const { error } = await admin.from("anadas").insert({ producto_id: vino.id, tipo: "con_anio", anio: 2022, precio: 1000, descripcion_tango: "X" });
    expect(error?.code).toBe("23514");
  });

  it("no se puede pasar a vino una comida con variantes sin código de Tango", async () => {
    const empanada = await crearProducto("comida");
    await admin.from("anadas").insert(variante(empanada.id, "Unidad"));
    const { error } = await admin.from("productos").update({ tipo: "vino" }).eq("id", empanada.id);
    expect(error?.code).toBe("23514");
  });
});

describe("CA-3: la carta pública muestra la variante", () => {
  it("carta_publica devuelve la variante y esconde las que no tienen stock", async () => {
    const { data: seccion } = await admin.from("secciones").insert({ nombre: `${prefijo} Para picar`, orden: 99001 }).select().single();
    const empanada = await crearProducto("comida", seccion!.id);
    await admin.from("anadas").insert([variante(empanada.id, "Unidad", 2500), variante(empanada.id, "Docena", 27000, { en_stock: false })]);
    const { data } = await clienteAnon().from("carta_publica").select("variante, precio").eq("producto_id", empanada.id);
    expect(data).toEqual([{ variante: "Unidad", precio: 2500 }]);
    await admin.from("productos").delete().eq("id", empanada.id);
    await admin.from("secciones").delete().eq("id", seccion!.id);
  });

  it("buscar_carta encuentra la comida y devuelve su variante", async () => {
    const { data: seccion } = await admin.from("secciones").insert({ nombre: `${prefijo} Picadas`, orden: 99002 }).select().single();
    const { data: picada } = await admin
      .from("productos")
      .insert({ tipo: "comida", nombre: `Picada patagónica ${prefijo}`, seccion_id: seccion!.id })
      .select()
      .single();
    await admin.from("anadas").insert([variante(picada!.id, "Para 2", 18000), variante(picada!.id, "Para 4", 32000)]);
    const { data, error } = await clienteAnon().rpc("buscar_carta", { texto: `picada patagonica ${prefijo}` });
    expect(error).toBeNull();
    const filas = (data as { producto_id: string; variante: string | null }[]).filter((f) => f.producto_id === picada!.id);
    expect(filas.map((f) => f.variante).sort()).toEqual(["Para 2", "Para 4"]);
    await admin.from("productos").delete().eq("id", picada!.id);
    await admin.from("secciones").delete().eq("id", seccion!.id);
  });
});
