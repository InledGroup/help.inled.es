/* Inled Docs — UI: tema, menú móvil, buscador (Ctrl/⌘+K), copiar Markdown y código */
const $ = (id) => document.getElementById(id);
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const norm = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.cssText = "position:fixed;opacity:0";
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

function flash(btn, label, done = "Copied") {
  btn.classList.add("copied");
  label.textContent = done;
  setTimeout(() => {
    btn.classList.remove("copied");
    label.textContent = label.dataset.orig;
  }, 1600);
}

export function initDocsUi() {
  /* ---------- h1 duplicado (el markdown repite el título de la página) ---------- */
  const h1s = [...document.querySelectorAll(".prose h1")];
  if (h1s.length > 1 && norm(h1s[1].textContent.trim()) === norm(h1s[0].textContent.trim())) h1s[1].remove();

  /* ---------- tema ---------- */
  $("theme-toggle")?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
    window.dispatchEvent(new Event("themechange"));
  });

  /* ---------- menú móvil ---------- */
  const menuBtn = $("menu-btn"), sidebar = $("sidebar"), backdrop = $("sidebar-backdrop");
  const setMenu = (open) => {
    if (!sidebar) return;
    sidebar.classList.toggle("open", open);
    backdrop?.classList.toggle("open", open);
    menuBtn?.setAttribute("aria-expanded", String(open));
    document.body.style.overflow = open && innerWidth <= 900 ? "hidden" : "";
  };
  menuBtn?.addEventListener("click", () => setMenu(!sidebar.classList.contains("open")));
  $("sidebar-close")?.addEventListener("click", () => setMenu(false));
  backdrop?.addEventListener("click", () => setMenu(false));
  sidebar?.addEventListener("click", (e) => {
    if (e.target instanceof Element && e.target.closest("a") && innerWidth <= 900) setMenu(false);
  });

  /* ---------- copiar página como Markdown ---------- */
  const mdBtn = $("copy-md");
  if (mdBtn) {
    const label = mdBtn.querySelector(".lbl");
    label.dataset.orig = label.textContent;
    let cache = null;
    mdBtn.addEventListener("click", async () => {
      try {
        cache ??= await fetch(mdBtn.dataset.mdUrl).then((r) => {
          if (!r.ok) throw new Error(r.status);
          return r.text();
        });
        await copyText(cache);
        flash(mdBtn, label);
      } catch {
        flash(mdBtn, label, "Error");
      }
    });
  }

  initMermaid();

  /* ---------- copiar bloques de código ---------- */
  document.querySelectorAll(".prose pre").forEach((pre) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "copy-btn";
    btn.textContent = "Copy";
    btn.setAttribute("aria-label", "Copy code to clipboard");
    btn.addEventListener("click", async () => {
      await copyText((pre.querySelector("code")?.textContent ?? pre.textContent ?? "").trim());
      btn.classList.add("copied");
      btn.textContent = "Copied";
      setTimeout(() => { btn.classList.remove("copied"); btn.textContent = "Copy"; }, 1400);
    });
    pre.appendChild(btn);
  });

  /* ---------- TOC: sección activa ---------- */
  const tocLinks = [...document.querySelectorAll("#right-toc a")];
  if (tocLinks.length && "IntersectionObserver" in window) {
    const byId = new Map(tocLinks.map((a) => [decodeURIComponent(a.hash.slice(1)), a]));
    const heads = [...byId.keys()].map((id) => document.getElementById(id)).filter(Boolean);
    const obs = new IntersectionObserver(
      (items) => {
        const hit = items.filter((i) => i.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (!hit) return;
        tocLinks.forEach((a) => a.classList.remove("on"));
        byId.get(hit.target.id)?.classList.add("on");
      },
      { rootMargin: "-90px 0px -70% 0px" },
    );
    heads.forEach((h) => obs.observe(h));
  }

  initSearch();
}

/* ============================================================
   Buscador
   - sin acentos / mayúsculas
   - todas las palabras deben aparecer (AND), la última cuenta como prefijo
   - tolerancia a erratas (distancia 1) cuando no hay resultados exactos
   - agrupado por página, mejor sección por página, con fragmento resaltado
   - Ctrl/⌘+K y "/" para abrir; ↑ ↓ ↵ Esc
   ============================================================ */
function initSearch() {
  const overlay = $("search-overlay"), input = $("search-overlay-input"), results = $("search-results");
  const trigger = $("search");
  if (!overlay || !input || !results) return;

  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const kbd = $("search-kbd");
  if (kbd) kbd.textContent = isMac ? "⌘ K" : "Ctrl K";

  let INDEX = null;
  const load = () =>
    (INDEX ??= fetch("/search-index.json")
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) =>
        rows.map((r) => ({
          ...r,
          nTitle: norm(r.title),
          nSection: norm(r.section || ""),
          nPath: norm(r.path || ""),
          nText: norm(r.text || ""),
        })),
      )
      .catch(() => []));

  const open = () => {
    overlay.classList.add("open");
    document.body.style.overflow = "hidden";
    load();
    render(input.value);
    setTimeout(() => input.focus(), 20);
  };
  const close = () => {
    overlay.classList.remove("open");
    document.body.style.overflow = "";
  };

  trigger?.addEventListener("click", open);
  overlay.addEventListener("mousedown", (e) => { if (e.target === overlay) close(); });
  results.addEventListener("click", (e) => { if (e.target instanceof Element && e.target.closest("a")) close(); });

  window.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || "") || document.activeElement?.isContentEditable;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      overlay.classList.contains("open") ? close() : open();
    } else if (e.key === "/" && !typing && !overlay.classList.contains("open")) {
      e.preventDefault();
      open();
    } else if (e.key === "Escape" && overlay.classList.contains("open")) {
      close();
    }
  });

  /* --- navegación con teclado --- */
  let sel = 0;
  const links = () => [...results.querySelectorAll("a")];
  const select = (i) => {
    const l = links();
    if (!l.length) return;
    sel = (i + l.length) % l.length;
    l.forEach((a, n) => a.classList.toggle("sel", n === sel));
    l[sel].scrollIntoView({ block: "nearest" });
  };
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); select(sel + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); select(sel - 1); }
    else if (e.key === "Enter") { e.preventDefault(); links()[sel]?.click(); }
  });
  results.addEventListener("mousemove", (e) => {
    const a = e.target instanceof Element && e.target.closest("a");
    if (a) { const i = links().indexOf(a); if (i !== sel) select(i); }
  });

  /* --- búsqueda --- */
  const within1 = (a, b) => {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, edits = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++edits > 1) return false;
      if (a.length > b.length) i++;
      else if (a.length < b.length) j++;
      else { i++; j++; }
    }
    return edits + (a.length - i) + (b.length - j) <= 1;
  };
  const words = (s) => s.split(/[^a-z0-9ñ]+/).filter(Boolean);

  function scoreRow(r, terms, fuzzy) {
    let score = 0;
    for (let i = 0; i < terms.length; i++) {
      const t = terms[i];
      let s = 0;
      const wb = new RegExp("(^|[^a-z0-9])" + t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
      if (r.nTitle.includes(t)) s += wb.test(r.nTitle) ? 10 : 6;
      if (r.nSection.includes(t)) s += wb.test(r.nSection) ? 7 : 4;
      if (r.nPath.includes(t)) s += 2;
      if (r.nText.includes(t)) s += wb.test(r.nText) ? 3 : 1;
      if (!s && fuzzy && t.length >= 4) {
        if (words(r.nTitle + " " + r.nSection).some((w) => within1(t, w))) s += 3;
        else if (words(r.nText).some((w) => within1(t, w))) s += 1;
      }
      if (!s) return 0; // AND estricto
      score += s;
    }
    if (terms.length > 1) {
      const phrase = terms.join(" ");
      if (r.nTitle.includes(phrase)) score += 12;
      else if (r.nSection.includes(phrase)) score += 8;
      else if (r.nText.includes(phrase)) score += 5;
    }
    if (!r.section) score += 1; // introducción de la página
    return score;
  }

  function snippet(r, terms) {
    const text = r.text || "";
    const n = norm(text);
    let at = -1;
    for (const t of terms) { at = n.indexOf(t); if (at !== -1) break; }
    if (at === -1) return esc(text.slice(0, 150)) + (text.length > 150 ? "…" : "");
    const start = Math.max(0, at - 55), end = Math.min(text.length, at + 120);
    return (start > 0 ? "…" : "") + mark(text.slice(start, end), terms) + (end < text.length ? "…" : "");
  }

  // resalta sobre el texto original (misma longitud que su forma normalizada salvo acentos compuestos)
  function mark(text, terms) {
    const n = norm(text);
    if (n.length !== text.length) return esc(text);
    const hit = new Array(text.length).fill(false);
    for (const t of terms) {
      let i = n.indexOf(t);
      while (i !== -1) { for (let k = i; k < i + t.length; k++) hit[k] = true; i = n.indexOf(t, i + t.length); }
    }
    let out = "", open = false;
    for (let k = 0; k < text.length; k++) {
      if (hit[k] && !open) { out += "<mark>"; open = true; }
      if (!hit[k] && open) { out += "</mark>"; open = false; }
      out += esc(text[k]);
    }
    return out + (open ? "</mark>" : "");
  }

  const item = (r, terms) => `
    <a href="${r.href}">
      ${r.path ? `<span class="sr-path">${esc(r.path)}</span>` : ""}
      <span class="sr-title">${mark(r.title, terms)}</span>
      ${r.section ? `<span class="sr-sec"># ${mark(r.section, terms)}</span>` : ""}
      ${terms.length ? `<span class="sr-snip">${snippet(r, terms)}</span>` : ""}
    </a>`;

  let token = 0;
  async function render(raw) {
    const me = ++token;
    const idx = await load();
    if (me !== token) return;
    const q = norm(raw).trim();

    if (!idx.length) {
      results.innerHTML = '<div class="no-results"><strong>Search index not available</strong>Try again in a moment.</div>';
      return;
    }

    if (!q) {
      // sin consulta: páginas principales (una por página, sin secciones)
      const pages = idx.filter((r) => !r.section).slice(0, 8);
      results.innerHTML = `<div class="sr-group">Browse</div>` + pages.map((r) => item(r, [])).join("");
      return select(0);
    }

    const terms = q.split(/\s+/).filter(Boolean);
    let scored = idx.map((r) => ({ r, s: scoreRow(r, terms, false) })).filter((x) => x.s > 0);
    let fuzzy = false;
    if (!scored.length) {
      scored = idx.map((r) => ({ r, s: scoreRow(r, terms, true) })).filter((x) => x.s > 0);
      fuzzy = true;
    }

    // mejor sección por página
    const best = new Map();
    for (const x of scored) {
      const key = x.r.href.split("#")[0];
      if (!best.has(key) || x.s > best.get(key).s) best.set(key, x);
    }
    const top = [...best.values()].sort((a, b) => b.s - a.s).slice(0, 9);

    results.innerHTML = top.length
      ? (fuzzy ? `<div class="sr-group">Did you mean…</div>` : `<div class="sr-group">${top.length} ${top.length === 1 ? "result" : "results"}</div>`) +
        top.map((x) => item(x.r, terms)).join("")
      : `<div class="no-results"><strong>No results for “${esc(raw.trim())}”</strong>Check the spelling or try fewer or more general words.</div>`;
    select(0);
  }

  input.addEventListener("input", () => render(input.value));
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initDocsUi);
  else initDocsUi();
}

/* ============================================================
   Mermaid: los bloques ```mermaid se convierten en diagramas (carga perezosa)
   ============================================================ */
function initMermaid() {
  const blocks = [...document.querySelectorAll('.prose pre[data-language="mermaid"]')];
  if (!blocks.length) return;

  const items = blocks.map((pre) => {
    const src = (pre.querySelector("code")?.textContent ?? pre.textContent ?? "").trim();
    const box = document.createElement("div");
    box.className = "mermaid-box";
    box.title = "Click to enlarge";
    pre.replaceWith(box);
    box.addEventListener("click", () => { if (!box.classList.contains("err")) openViewer(box.querySelector("svg")); });
    return { src, box };
  });

  let lib = null;
  const draw = async () => {
    lib ??= (await import("mermaid")).default;
    const dark = document.documentElement.dataset.theme === "dark";
    lib.initialize({
      startOnLoad: false,
      securityLevel: "strict",
      theme: dark ? "dark" : "neutral",
      fontFamily: '"Inter Variable", Inter, -apple-system, sans-serif',
    });
    for (const [i, it] of items.entries()) {
      try {
        const { svg } = await lib.render(`mmd-${i}-${Date.now()}`, it.src);
        it.box.classList.remove("err");
        it.box.innerHTML = svg;
      } catch {
        it.box.classList.add("err");
        it.box.innerHTML = "";
        const pre = document.createElement("pre");
        pre.textContent = it.src;
        it.box.appendChild(pre);
      }
    }
  };
  draw();
  window.addEventListener("themechange", draw);
}

/* ============================================================
   Visor de diagramas: popup con zoom (rueda / pellizco / botones) y arrastre
   ============================================================ */
let viewer = null;
function buildViewer() {
  const el = document.createElement("div");
  el.className = "dg-overlay";
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.setAttribute("aria-label", "Diagram viewer");
  el.innerHTML = `
    <div class="dg-bar">
      <button class="icon-btn" data-a="out" aria-label="Zoom out" type="button">−</button>
      <span class="dg-zoom" aria-live="polite">100%</span>
      <button class="icon-btn" data-a="in" aria-label="Zoom in" type="button">+</button>
      <button class="icon-btn" data-a="fit" aria-label="Fit to screen" type="button" style="width:auto;padding:0 .9rem;font-size:.8rem">Fit</button>
      <button class="icon-btn" data-a="close" aria-label="Close" type="button">✕</button>
    </div>
    <div class="dg-stage"></div>`;
  document.body.appendChild(el);
  const stage = el.querySelector(".dg-stage"), label = el.querySelector(".dg-zoom");
  const st = { svg: null, w: 0, h: 0, k: 1, x: 0, y: 0, fit: 1 };
  const apply = () => {
    if (!st.svg) return;
    st.svg.style.transform = `translate(${st.x}px,${st.y}px) scale(${st.k})`;
    label.textContent = Math.round((st.k / st.fit) * 100) + "%";
  };
  const zoomAt = (f, cx, cy) => {
    const k = Math.min(Math.max(st.k * f, st.fit * 0.25), st.fit * 12);
    f = k / st.k;
    st.x = cx - (cx - st.x) * f;
    st.y = cy - (cy - st.y) * f;
    st.k = k;
    apply();
  };
  const fit = () => {
    const r = stage.getBoundingClientRect();
    st.fit = st.k = Math.min(r.width / st.w, r.height / st.h) * 0.95;
    st.x = (r.width - st.w * st.k) / 2;
    st.y = (r.height - st.h * st.k) / 2;
    apply();
  };
  const close = () => { el.classList.remove("open"); document.body.style.overflow = ""; stage.innerHTML = ""; st.svg = null; };

  el.addEventListener("click", (e) => {
    const a = e.target instanceof Element && e.target.closest("[data-a]")?.dataset.a;
    const r = stage.getBoundingClientRect();
    if (a === "close") close();
    else if (a === "in") zoomAt(1.25, r.width / 2, r.height / 2);
    else if (a === "out") zoomAt(1 / 1.25, r.width / 2, r.height / 2);
    else if (a === "fit") fit();
  });
  window.addEventListener("keydown", (e) => {
    if (!el.classList.contains("open")) return;
    if (e.key === "Escape") { e.stopImmediatePropagation(); close(); }
    else if (e.key === "+" || e.key === "=") el.querySelector('[data-a="in"]').click();
    else if (e.key === "-") el.querySelector('[data-a="out"]').click();
    else if (e.key === "0") fit();
  }, true);
  stage.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = stage.getBoundingClientRect();
    zoomAt(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
  }, { passive: false });
  stage.addEventListener("dblclick", (e) => {
    const r = stage.getBoundingClientRect();
    zoomAt(2, e.clientX - r.left, e.clientY - r.top);
  });

  /* arrastre y pellizco con pointer events */
  const ptrs = new Map();
  let pinch = 0;
  stage.addEventListener("pointerdown", (e) => {
    stage.setPointerCapture(e.pointerId);
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    stage.classList.add("drag");
    pinch = 0;
  });
  stage.addEventListener("pointermove", (e) => {
    const p = ptrs.get(e.pointerId);
    if (!p) return;
    const r = stage.getBoundingClientRect();
    if (ptrs.size === 1) {
      st.x += e.clientX - p.x;
      st.y += e.clientY - p.y;
      apply();
    } else if (ptrs.size === 2) {
      ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const [a, b] = [...ptrs.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch) zoomAt(d / pinch, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top);
      pinch = d;
    }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const up = (e) => { ptrs.delete(e.pointerId); pinch = 0; if (!ptrs.size) stage.classList.remove("drag"); };
  stage.addEventListener("pointerup", up);
  stage.addEventListener("pointercancel", up);

  return {
    open(svg) {
      const clone = svg.cloneNode(true);
      const vb = svg.viewBox?.baseVal;
      const box = svg.getBoundingClientRect();
      st.w = vb && vb.width ? vb.width : box.width;
      st.h = vb && vb.height ? vb.height : box.height;
      clone.style.maxWidth = "none"; // conserva el resto de estilo (mermaid guarda sus colores en variables CSS)
      clone.setAttribute("width", st.w);
      clone.setAttribute("height", st.h);
      stage.innerHTML = "";
      stage.appendChild(clone);
      st.svg = clone;
      el.classList.add("open");
      document.body.style.overflow = "hidden";
      requestAnimationFrame(fit);
    },
  };
}
function openViewer(svg) {
  if (!svg) return;
  (viewer ??= buildViewer()).open(svg);
}
