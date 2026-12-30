import { describe, expect, it } from "vitest";
import { leerPrecio, validarAnada, validarCodigoBarras, validarProducto } from "@/lib/admin/validacion";

describe("validarProducto (CA-4)", () => {
  it("acepta un producto completo y limpia espacios", () => {
    const r = validarProducto({ tipo: "vino", nombre: "  Rutini Malbec ", varietal: " Malbec ", descripcion: "", visible: true });
    expect(r.errores).toEqual({});
    expect(r.datos).toMatchObject({ tipo: "vino", nombre: "Rutini Malbec", varietal: "Malbec", descripcion: null, visible: true });
  });

  it("exige tipo y nombre, con el error junto al campo", () => {
    const r = validarProducto({ tipo: "", nombre: "   " });
    expect(r.errores).toEqual({ tipo: "Elegí el tipo de producto.", nombre: "Escribí el nombre." });
  });

  it("rechaza un tipo inexistente", () => {
    expect(validarProducto({ tipo: "cerveza", nombre: "X" }).errores.tipo).toBe("Elegí el tipo de producto.");
  });
});

describe("leerPrecio", () => {
  it.each([
    ["47000", 47000],
    ["47.000", 47000],
    ["$ 47.000", 47000],
    ["1.250.000", 1250000],
    ["47000,50", 47000.5],
    ["", null],
    ["  ", null],
  ])("%j → %j", (texto, esperado) => {
    expect(leerPrecio(texto)).toBe(esperado);
  });

  it.each(["abc", "-5", "47,000,00"])("%j no es un precio válido", (texto) => {
    expect(leerPrecio(texto)).toBeNaN();
  });
});

describe("validarAnada (CA-5)", () => {
  const base = { codigoTango: "VIrut0015", descripcionTango: "RUTINI MAL 2020", tipo: "con_anio", anio: "2020", precio: "47.000", enStock: true };

  it("acepta una añada con año", () => {
    const r = validarAnada(base, "vino");
    expect(r.errores).toEqual({});
    expect(r.datos).toEqual({ codigo_tango: "VIrut0015", descripcion_tango: "RUTINI MAL 2020", tipo: "con_anio", anio: 2020, precio: 47000, en_stock: true, variante: null });
  });

  it("una añada con año necesita un año válido", () => {
    expect(validarAnada({ ...base, anio: "" }, "vino").errores.anio).toBe("Escribí el año (por ejemplo, 2020).");
    expect(validarAnada({ ...base, anio: "20" }, "vino").errores.anio).toBe("Escribí el año (por ejemplo, 2020).");
  });

  it("sin especificar o sin añada no llevan año", () => {
    expect(validarAnada({ ...base, tipo: "sin_especificar", anio: "2020" }, "vino").datos?.anio).toBeNull();
  });

  it("exige el código de Tango", () => {
    expect(validarAnada({ ...base, codigoTango: " " }, "vino").errores.codigoTango).toBe("Escribí el código de Tango.");
  });

  it("rechaza un precio inválido", () => {
    expect(validarAnada({ ...base, precio: "abc" }, "vino").errores.precio).toBe("Escribí el precio en números (por ejemplo, 47.000).");
  });

  it("sin precio es válido (muestra Consultar precio)", () => {
    expect(validarAnada({ ...base, precio: "" }, "vino").datos?.precio).toBeNull();
  });

  it.each(["destilado", "aceite", "almacen"] as const)("un %s solo lleva una presentación sin año", (tipo) => {
    expect(validarAnada({ ...base, tipo: "con_anio" }, tipo).errores.tipo).toMatch(/una sola presentación, sin año/);
    expect(validarAnada({ ...base, tipo: "sin_anada", anio: "" }, tipo).errores).toEqual({});
  });
});

describe("validarCodigoBarras (CA-6)", () => {
  it("acepta entre 8 y 14 dígitos, sin espacios", () => {
    expect(validarCodigoBarras(" 7798074860141 ")).toEqual({ codigo: "7798074860141", error: null });
  });

  it.each(["123", "77980748601411234", "77980748A0141"])("rechaza %j", (codigo) => {
    expect(validarCodigoBarras(codigo).error).toBe("El código de barras tiene que tener entre 8 y 14 números.");
  });
});

describe("enlaceLista (spec 014)", () => {
  it("arma la dirección con los filtros y vuelve a la página 1 al cambiar uno", async () => {
    const { enlaceLista } = await import("@/lib/admin/enlaces");
    const f = { q: "malbec rutini", seccion: "", estado: "" as const };
    expect(enlaceLista(f)).toBe("/admin?q=malbec+rutini");
    expect(enlaceLista(f, { estado: "sin-foto" })).toBe("/admin?q=malbec+rutini&estado=sin-foto");
    expect(enlaceLista({ q: "", seccion: "", estado: "" })).toBe("/admin");
    expect(enlaceLista(f, { pagina: 3 })).toBe("/admin?q=malbec+rutini&pagina=3");
  });
});

describe("código pendiente de asignar (spec 019, CA-2)", () => {
  it("se acepta solo un código de barras (8 a 14 números) y enlaceLista lo conserva", async () => {
    const { enlaceLista, leerCodigoPendiente } = await import("@/lib/admin/enlaces");
    expect(leerCodigoPendiente("7790000000017")).toBe("7790000000017");
    expect(leerCodigoPendiente(["7790000000017", "1"])).toBe("7790000000017");
    expect(leerCodigoPendiente("abc")).toBe("");
    expect(leerCodigoPendiente(undefined)).toBe("");
    const f = { q: "", seccion: "", estado: "" as const, codigo: "7790000000017" };
    expect(enlaceLista(f, { q: "rutini" })).toBe("/admin?q=rutini&codigo=7790000000017");
    expect(enlaceLista(f, { codigo: "" })).toBe("/admin");
  });
});

describe("comidas (spec 020, CA-1 y CA-2)", () => {
  it("Comida es un tipo de producto válido", () => {
    expect(validarProducto({ tipo: "comida", nombre: "Empanadas de carne" }).datos?.tipo).toBe("comida");
  });

  it("una variante de comida no necesita código ni descripción de Tango y siempre va sin año", () => {
    const r = validarAnada({ variante: " Docena ", precio: "27.000", tipo: "con_anio", anio: "2024", enStock: true }, "comida");
    expect(r.errores).toEqual({});
    expect(r.datos).toEqual({
      codigo_tango: null,
      descripcion_tango: null,
      tipo: "sin_anada",
      anio: null,
      precio: 27000,
      en_stock: true,
      variante: "Docena",
    });
  });

  it("si cargan un código de Tango en una comida, se guarda", () => {
    expect(validarAnada({ variante: "Unidad", codigoTango: " PR0012 ", precio: "2500" }, "comida").datos?.codigo_tango).toBe("PR0012");
  });

  it("la variante es obligatoria cuando el plato ya tiene otra, y hasta 40 caracteres", () => {
    expect(validarAnada({ variante: "", precio: "2500" }, "comida").errores).toEqual({});
    expect(validarAnada({ variante: "", precio: "2500" }, "comida", { hayOtras: true }).errores.variante).toBe(
      "Escribí el nombre de la variante (por ejemplo, Unidad o Docena).",
    );
    expect(validarAnada({ variante: "x".repeat(41), precio: "2500" }, "comida").errores.variante).toBe(
      "El nombre de la variante puede tener hasta 40 caracteres.",
    );
  });

  it("en los demás tipos la variante no se guarda y el código de Tango sigue siendo obligatorio", () => {
    const r = validarAnada({ codigoTango: "", tipo: "sin_anada", variante: "Unidad", precio: "1000" }, "destilado");
    expect(r.errores.codigoTango).toBe("Escribí el código de Tango.");
    const ok = validarAnada({ codigoTango: "BA1", tipo: "sin_anada", variante: "Unidad", precio: "1000" }, "destilado");
    expect(ok.datos?.variante).toBeNull();
  });

  it("traduce los errores de variantes de la base", async () => {
    const { traducirError } = await import("@/lib/admin/errores");
    expect(traducirError({ code: "23505", message: 'duplicate key value violates unique constraint "anadas_producto_variante_unica"' })).toBe(
      "Este plato ya tiene una variante con ese nombre.",
    );
    expect(traducirError({ code: "23514", message: "Con más de una variante, cada una necesita un nombre." })).toBe(
      "Con más de una variante, cada una necesita un nombre.",
    );
  });
});
