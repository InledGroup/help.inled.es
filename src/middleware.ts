import { defineMiddleware } from "astro:middleware";
import { getCollection } from "astro:content";

/**
 * URLs terminadas en /index.md o /index.md (raíz) devuelven el markdown crudo.
 * Solo atiende peticiones GET ".md"; el resto pasa al router normal.
 */
export const onRequest = defineMiddleware(async (context, next) => {
  const { url, request } = context;
  if (request.method !== "GET") return next();

  const pathname = url.pathname.replace(/\/+$/, "");
  if (!(pathname === "/index.md" || pathname.endsWith("/index.md"))) return next();

  // segs: "docs/pulsar-os/mac-edition" | "" (raíz)
  let segs = pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  segs = segs.filter((s) => s !== "docs" && s !== "index.md");
  const mdPath = segs.length === 0 ? "" : segs.join("/");

  // el loader colapsa "a/b/index.md" al id "a/b": probamos todas las formas posibles
  const base = mdPath;
  const candidates = base
    ? [`${base}.md`, base, `${base}/index.md`, `${base}/index`]
    : ["index.md", "index"];

  const entries = await getCollection("docs");
  const entry = candidates.map((id) => entries.find((e) => e.id === id)).find(Boolean);
  if (!entry) return next(); // deja que el 404 actúe

  return new Response(entry.body ?? "", {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
});
