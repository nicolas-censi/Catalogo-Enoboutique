import Image from "next/image";
import Link from "next/link";
import { ListaAnadas } from "@/components/ListaAnadas";
import type { Producto } from "@/lib/carta";
import { urlFoto } from "@/lib/fotos";

export function subtituloProducto(producto: Pick<Producto, "bodega" | "varietal">) {
  return [producto.bodega, producto.varietal].filter(Boolean).join(" · ");
}

/**
 * Vino en el listado, estilo editorial (spec 013): nombre en la tipografía de títulos,
 * bodega · varietal y las añadas con puntos guía. `nivel` 3 cuando va debajo del título
 * de una subsección (spec 011); `posicion` escalona su aparición.
 */
export function TarjetaProducto({ producto, nivel = 2, posicion = 0 }: { producto: Producto; nivel?: 2 | 3; posicion?: number }) {
  const subtitulo = subtituloProducto(producto);
  const Titulo = nivel === 2 ? "h2" : "h3";
  return (
    <article className="aparecer border-b border-dorado/20 py-4" style={{ "--i": posicion } as React.CSSProperties}>
      <Titulo className="font-titulos text-lg leading-snug text-destacado">
        <Link href={`/producto/${producto.id}`} className="tocable flex min-h-12 items-center py-1">
          {producto.nombre}
        </Link>
      </Titulo>
      {subtitulo && <p className="text-sm text-texto-suave">{subtitulo}</p>}
      {/* Spec 020: las comidas se eligen por la foto: en la sección muestran foto y descripción. */}
      {producto.tipo === "comida" && (producto.fotoPath || producto.descripcion) && (
        <div className="mt-1 mb-2 flex items-start gap-3">
          {producto.fotoPath && (
            <Image
              src={urlFoto(producto.fotoPath)}
              alt={producto.nombre}
              width={192}
              height={144}
              sizes="96px"
              className="h-18 w-24 shrink-0 rounded-md bg-superficie object-cover"
            />
          )}
          {producto.descripcion && <p className="min-w-0 text-sm leading-relaxed text-texto-suave">{producto.descripcion}</p>}
        </div>
      )}
      <ListaAnadas anadas={producto.anadas} />
    </article>
  );
}
