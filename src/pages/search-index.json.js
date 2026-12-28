import { getCollection } from "astro:content";
import { titleize } from "../lib/tree";

const slugify = (s) =>
  s.toLowerCase().replace(/[^\wáéíóúñü\s-]/g, "").trim().replace(/\s+/g, "-");

const strip = (raw) =>
  raw
    .replace(/^---\n[\s\S]*?\n---\n/, "")
    .replace(/```[^\n]*\n([\s\S]*?)```/g, " $1 ") // conserva el contenido del código (comandos)
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/<[^>]+>/g, " ")
    .replace(/[#>*`_~|]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

export async function GET() {
  const entries = await getCollection("docs");

  const docs = entries.flatMap((e) => {
    const parts = e.id.replace(/\.md$/, "").split("/");
    const fileName = parts.pop();
    const isIndex = fileName === "index";
    const title = e.data.title || titleize(fileName);
    const href = isIndex
      ? parts.length === 0 ? "/" : "/docs/" + parts.join("/") + "/"
      : "/docs/" + [...parts, fileName].join("/") + "/";
    const path = parts.map(titleize).join(" › ");
    const desc = e.data.subtitle || e.data.description || "";

    // trocea por h2/h3; el primer trozo es la introducción de la página
    const body = (e.body ?? "").replace(/^---\n[\s\S]*?\n---\n/, "");
    const chunks = [{ heading: "", buf: [] }];
    let fence = false;
    for (const line of body.split("\n")) {
      if (/^```/.test(line)) fence = !fence;
      const m = !fence && line.match(/^#{2,3}\s+(.*)$/);
      if (m) chunks.push({ heading: m[1].replace(/[*`_]/g, "").trim(), buf: [] });
      else chunks[chunks.length - 1].buf.push(line);
    }

    const out = chunks
      .map((c, i) => ({
        title,
        path,
        section: c.heading,
        text: ((i === 0 && desc ? desc + ". " : "") + strip(c.buf.join("\n"))).slice(0, 1400),
        href: c.heading ? href + "#" + slugify(c.heading) : href,
      }))
      .filter((c, i) => i === 0 || c.text.length > 20);
    return out;
  });

  return new Response(JSON.stringify(docs), {
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
}
