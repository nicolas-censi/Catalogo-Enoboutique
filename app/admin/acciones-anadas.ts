"use server";

import { revalidatePath } from "next/cache";
import { exigirPersonal } from "@/lib/admin/acceso";
import { invalidarCarta } from "@/lib/admin/cache";
import { traducirError } from "@/lib/admin/errores";
import { validarAnada, type TipoProducto } from "@/lib/admin/validacion";
import { crearClienteServidor } from "@/lib/supabase/server";
import { textos } from "@/lib/textos";

export type CampoAnada = "codigoTango" | "tipo" | "anio" | "precio" | "variante";
export type EstadoAnada = {
  errores: Partial<Record<CampoAnada, string>>;
  error: string | null;
  /** Cuenta los guardados exitosos: el formulario de alta se vacía cuando cambia. */
  guardados: number;
  /** Lo enviado, para que un error no borre lo que se escribió. */
  valores?: Record<string, string>;
};

export async function guardarAnada(
  productoId: string,
  anadaId: string | null,
  estado: EstadoAnada,
  formulario: FormData,
): Promise<EstadoAnada> {
  await exigirPersonal();
  const supabase = await crearClienteServidor();
  const producto = await supabase.from("productos").select("tipo").eq("id", productoId).single();
  if (producto.error) return { ...estado, errores: {}, error: textos.admin.errorGuardar };

  const entrada = Object.fromEntries(formulario.entries());
  const valores = Object.fromEntries([...formulario.entries()].map(([k, v]) => [k, String(v)]));
  const tipoProducto = producto.data.tipo as TipoProducto;
  // Spec 020: en una comida, si ya hay otra variante, el nombre es obligatorio.
  let hayOtras = false;
  if (tipoProducto === "comida") {
    let otras = supabase.from("anadas").select("id", { count: "exact", head: true }).eq("producto_id", productoId);
    if (anadaId) otras = otras.neq("id", anadaId);
    hayOtras = ((await otras).count ?? 0) > 0;
  }
  const { datos, errores } = validarAnada({ ...entrada, enStock: formulario.get("enStock") === "on" }, tipoProducto, { hayOtras });
  if (!datos) return { ...estado, errores, error: null, valores };
  const contexto = { codigoTango: datos.codigo_tango ?? undefined, anio: datos.anio };

  if (anadaId) {
    // Al editar no se toca el stock: eso lo maneja el interruptor.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { en_stock, ...cambios } = datos;
    const { error } = await supabase.from("anadas").update(cambios).eq("id", anadaId);
    if (error) return { ...estado, errores: {}, error: traducirError(error, contexto), valores };
  } else {
    const { error } = await supabase.from("anadas").insert({ ...datos, producto_id: productoId });
    if (error) return { ...estado, errores: {}, error: traducirError(error, contexto), valores };
  }

  invalidarCarta();
  revalidatePath(`/admin/productos/${productoId}`);
  return { errores: {}, error: null, guardados: estado.guardados + 1, valores: undefined };
}

export async function borrarAnada(productoId: string, anadaId: string): Promise<{ error: string | null }> {
  await exigirPersonal();
  const supabase = await crearClienteServidor();
  const { error } = await supabase.from("anadas").delete().eq("id", anadaId);
  if (error) return { error: traducirError(error) };
  invalidarCarta();
  revalidatePath(`/admin/productos/${productoId}`);
  return { error: null };
}
