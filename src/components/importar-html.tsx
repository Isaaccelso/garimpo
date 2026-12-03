"use client";

import { unzipSync } from "fflate";
import { useEffect, useRef, useState } from "react";

const LIMITE_RECURSOS = 12_000_000;
const LIMITE_HTML = 18_000_000;
const EXTENSAO_RECURSO = /\.(?:html?|css|m?js|json|xml|txt|csv|svg|png|jpe?g|webp|avif|gif|bmp|ico|woff2?|ttf|otf|eot|wasm|mp4|webm|mp3|wav|ogg|pdf)$/i;

type Recurso = { caminho: string; bytes?: Uint8Array; arquivo?: File };

function normalizarCaminho(caminho: string) {
  const partes: string[] = [];
  for (const parte of caminho.replace(/\\/g, "/").split("/")) {
    if (!parte || parte === ".") continue;
    if (parte === "..") partes.pop();
    else partes.push(parte);
  }
  return partes.join("/");
}

function mimeDo(caminho: string) {
  const ext = caminho.split(".").pop()?.toLowerCase();
  return ({
    html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", mjs: "text/javascript", json: "application/json", xml: "application/xml", txt: "text/plain", csv: "text/csv",
    svg: "image/svg+xml", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif", gif: "image/gif", bmp: "image/bmp", ico: "image/x-icon",
    woff: "font/woff", woff2: "font/woff2", ttf: "font/ttf", otf: "font/otf", eot: "application/vnd.ms-fontobject", wasm: "application/wasm", mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", pdf: "application/pdf",
  } as Record<string, string>)[ext ?? ""] ?? "application/octet-stream";
}

function dataUri(bytes: Uint8Array, mime: string) {
  let binario = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binario += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${mime};base64,${btoa(binario)}`;
}

function caminhoDaReferencia(referencia: string) {
  let caminho = referencia.trim();
  try { caminho = decodeURIComponent(caminho); } catch { /* mantém o caminho original */ }
  return caminho.split(/[?#]/, 1)[0].replace(/^\/+/, "");
}

/** Converte recursos relativos em data URI para o HTML continuar autocontido na prévia. */
async function prepararHtml(html: string, caminhoHtml: string, recursos: Map<string, Recurso>) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const raiz = caminhoHtml.includes("/") ? caminhoHtml.slice(0, caminhoHtml.lastIndexOf("/") + 1) : "";
  const incorporados = new Set<string>();
  const cacheUri = new Map<string, string>();

  const resolver = (referencia: string, origem: string) => {
    const ref = referencia.trim();
    if (!ref || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(ref)) return null;
    const limpa = caminhoDaReferencia(ref);
    if (!limpa) return null;
    const pasta = origem.includes("/") ? origem.slice(0, origem.lastIndexOf("/") + 1) : "";
    const caminhos = ref.startsWith("/")
      ? [normalizarCaminho(raiz + limpa), normalizarCaminho(limpa)]
      : [normalizarCaminho(pasta + limpa), normalizarCaminho(raiz + limpa), normalizarCaminho(limpa)];
    const recurso = caminhos.map((c) => recursos.get(c.toLowerCase())).find(Boolean);
    if (!recurso) return null;
    const fragmento = ref.includes("#") ? `#${ref.split("#").slice(1).join("#")}` : "";
    return { recurso, fragmento, chave: recurso.caminho.toLowerCase() };
  };

  const bytesDe = async (recurso: Recurso) => recurso.bytes ?? new Uint8Array(await recurso.arquivo!.arrayBuffer());
  const uriDo = async (recurso: Recurso) => {
    const chave = recurso.caminho.toLowerCase();
    const salvo = cacheUri.get(chave);
    if (salvo) return salvo;
    const uri = dataUri(await bytesDe(recurso), mimeDo(recurso.caminho));
    cacheUri.set(chave, uri);
    incorporados.add(chave);
    return uri;
  };
  const uriDaReferencia = async (referencia: string, origem: string) => {
    const achado = resolver(referencia, origem);
    return achado ? `${await uriDo(achado.recurso)}${achado.fragmento}` : null;
  };

  const processarCss = async (css: string, origem: string, visitados = new Set<string>()): Promise<string> => {
    const imports = [...css.matchAll(/@import\s+(?:url\(\s*)?(?:(["'])(.*?)\1|([^"')\s;]+))\s*\)?\s*([^;]*);/gi)];
    let resultado = css;
    for (const item of imports.reverse()) {
      const url = item[2] ?? item[3] ?? "";
      const achado = resolver(url, origem);
      if (!achado || !/\.css$/i.test(achado.recurso.caminho)) continue;
      const inicio = item.index ?? 0;
      if (visitados.has(achado.chave)) {
        resultado = resultado.slice(0, inicio) + "/* importação CSS circular ignorada */" + resultado.slice(inicio + item[0].length);
        continue;
      }
      const seguintes = new Set(visitados);
      seguintes.add(achado.chave);
      const texto = new TextDecoder().decode(await bytesDe(achado.recurso));
      incorporados.add(achado.chave);
      const importado = await processarCss(texto, achado.recurso.caminho, seguintes);
      const media = item[4]?.trim();
      const bloco = media ? `@media ${media} {\n${importado}\n}` : importado;
      resultado = resultado.slice(0, inicio) + bloco + resultado.slice(inicio + item[0].length);
    }

    const urls = [...resultado.matchAll(/url\(\s*(?:(["'])(.*?)\1|([^)]*?))\s*\)/gi)];
    for (const item of urls.reverse()) {
      const url = (item[2] ?? item[3] ?? "").trim();
      const convertido = await uriDaReferencia(url, origem);
      if (!convertido) continue;
      const inicio = item.index ?? 0;
      resultado = resultado.slice(0, inicio) + `url("${convertido}")` + resultado.slice(inicio + item[0].length);
    }
    return resultado;
  };

  for (const link of [...doc.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"][href]')]) {
    const href = link.getAttribute("href") ?? "";
    const achado = resolver(href, caminhoHtml);
    if (!achado || !/\.css$/i.test(achado.recurso.caminho)) continue;
    const css = await processarCss(new TextDecoder().decode(await bytesDe(achado.recurso)), achado.recurso.caminho, new Set([achado.chave]));
    incorporados.add(achado.chave);
    const style = doc.createElement("style");
    for (const atributo of ["media", "nonce", "title"]) if (link.hasAttribute(atributo)) style.setAttribute(atributo, link.getAttribute(atributo) ?? "");
    style.textContent = css;
    link.replaceWith(style);
  }

  for (const style of [...doc.querySelectorAll<HTMLStyleElement>("style")]) {
    style.textContent = await processarCss(style.textContent ?? "", caminhoHtml);
  }
  for (const elemento of [...doc.querySelectorAll<HTMLElement>("[style]")]) {
    const estilo = elemento.getAttribute("style");
    if (estilo) elemento.setAttribute("style", await processarCss(estilo, caminhoHtml));
  }

  for (const script of [...doc.querySelectorAll<HTMLScriptElement>("script[src]")]) {
    const achado = resolver(script.getAttribute("src") ?? "", caminhoHtml);
    if (!achado || !/\.(?:m?js|json)$/i.test(achado.recurso.caminho)) continue;
    const tipo = (script.getAttribute("type") ?? "").toLowerCase();
    if (tipo && !/(?:javascript|ecmascript|module)/.test(tipo)) {
      script.textContent = new TextDecoder().decode(await bytesDe(achado.recurso));
      script.removeAttribute("src");
    } else {
      // Mantém defer/async e a ordem entre scripts locais e CDN.
      script.setAttribute("src", await uriDo(achado.recurso));
    }
    script.removeAttribute("integrity");
    script.removeAttribute("crossorigin");
    incorporados.add(achado.chave);
  }

  const seletoresRecursos = ["img", "source", "video", "audio", "track", "object", "embed", "input", "use", "image", 'link[rel~="icon"]', 'link[rel~="preload"]'];
  for (const elemento of [...doc.querySelectorAll<HTMLElement>(seletoresRecursos.join(","))]) {
    for (const atributo of ["src", "data-src", "poster", "data-poster", "href", "xlink:href"]) {
      const referencia = elemento.getAttribute(atributo);
      if (!referencia) continue;
      const convertido = await uriDaReferencia(referencia, caminhoHtml);
      if (convertido) elemento.setAttribute(atributo, convertido);
    }
    const srcset = elemento.getAttribute("srcset");
    if (srcset && !/^\s*data:/i.test(srcset)) {
      const partes = srcset.split(",");
      for (let i = 0; i < partes.length; i++) {
        const trecho = partes[i].trim();
        const espaco = trecho.search(/\s/);
        const url = espaco < 0 ? trecho : trecho.slice(0, espaco);
        const convertido = await uriDaReferencia(url, caminhoHtml);
        if (convertido) partes[i] = trecho.replace(url, convertido);
      }
      elemento.setAttribute("srcset", partes.join(", "));
    }
  }

  const doctype = doc.doctype ? `<!DOCTYPE ${doc.doctype.name}>\n` : "<!DOCTYPE html>\n";
  return { html: `${doctype}${doc.documentElement.outerHTML}`, recursos: incorporados.size };
}

function arquivoHtmlPrincipal(recursos: Map<string, Recurso>) {
  const htmls = [...recursos.values()].filter((r) => /\.html?$/i.test(r.caminho));
  htmls.sort((a, b) => {
    const indexA = /(?:^|\/)index\.html?$/i.test(a.caminho) ? 0 : 1;
    const indexB = /(?:^|\/)index\.html?$/i.test(b.caminho) ? 0 : 1;
    return indexA - indexB || a.caminho.split("/").length - b.caminho.split("/").length || a.caminho.localeCompare(b.caminho);
  });
  return htmls[0];
}

/** Seleciona HTML, arquivo ZIP ou uma pasta de site. */
export function ImportarHtml() {
  const inputRef = useRef<HTMLInputElement>(null);
  const pastaRef = useRef<HTMLInputElement>(null);
  const [html, setHtml] = useState("");
  const [nomeArquivo, setNomeArquivo] = useState<string | null>(null);
  const [sobre, setSobre] = useState(false);
  const [processando, setProcessando] = useState(false);
  const [mensagem, setMensagem] = useState("");
  const [erro, setErro] = useState("");

  useEffect(() => {
    pastaRef.current?.setAttribute("webkitdirectory", "");
  }, []);

  const ler = async (selecionados: File[]) => {
    if (!selecionados.length) return;
    setProcessando(true);
    setErro("");
    setMensagem("");
    try {
      const recursos = new Map<string, Recurso>();
      let total = 0;
      for (const arquivo of selecionados) {
        if (/\.zip$/i.test(arquivo.name)) {
          if (arquivo.size > LIMITE_RECURSOS) throw new Error("O ZIP passa do limite de 12 MB.");
          let excedeu = false;
          const zip = unzipSync(new Uint8Array(await arquivo.arrayBuffer()), {
            filter: ({ name, originalSize }) => {
              if (!EXTENSAO_RECURSO.test(name) || name.includes("__MACOSX/") || name.split("/").some((parte) => parte.startsWith("."))) return false;
              total += originalSize;
              if (total > LIMITE_RECURSOS) excedeu = true;
              return !excedeu;
            },
          });
          if (excedeu) throw new Error("Os arquivos do modelo passam do limite de 12 MB.");
          for (const [caminho, bytes] of Object.entries(zip)) recursos.set(normalizarCaminho(caminho).toLowerCase(), { caminho: normalizarCaminho(caminho), bytes });
        } else {
          const caminho = normalizarCaminho(arquivo.webkitRelativePath || arquivo.name);
          if (!EXTENSAO_RECURSO.test(caminho)) continue;
          total += arquivo.size;
          if (total > LIMITE_RECURSOS) throw new Error("Os arquivos do modelo passam do limite de 12 MB.");
          recursos.set(caminho.toLowerCase(), { caminho, arquivo });
        }
      }

      const principal = arquivoHtmlPrincipal(recursos);
      if (!principal) throw new Error("Não encontrei um arquivo .html ou index.html nessa seleção.");
      const original = principal.bytes ? new TextDecoder().decode(principal.bytes) : await principal.arquivo!.text();
      if (!/<html|<body|<div|<section|<main/i.test(original)) throw new Error("O arquivo escolhido não parece ser uma página HTML.");
      const preparado = await prepararHtml(original, principal.caminho, recursos);
      if (preparado.html.length > LIMITE_HTML) throw new Error("O HTML pronto passa do limite de 18 MB. Remova recursos que não são usados e tente novamente.");
      setHtml(preparado.html);
      setNomeArquivo(principal.caminho);
      setMensagem(`${preparado.recursos} ${preparado.recursos === 1 ? "recurso local incorporado" : "recursos locais incorporados"} · ${(new TextEncoder().encode(preparado.html).length / 1024 / 1024).toFixed(1)} MB prontos`);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não consegui ler esses arquivos.");
    } finally {
      setProcessando(false);
    }
  };

  const aoSelecionar = (event: React.ChangeEvent<HTMLInputElement>) => {
    const arquivos = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = "";
    void ler(arquivos);
  };

  return (
    <div className="flex flex-col gap-3">
      <div
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); void ler(Array.from(e.dataTransfer.files)); }}
        className={`flex flex-col items-center justify-center gap-3 rounded-[10px] border border-dashed px-4 py-7 text-center transition-colors ${sobre ? "border-acao bg-acao-suave" : "border-linha-forte bg-rebaixo/50"}`}
      >
        <div>
          <p className="font-medium">{processando ? "Lendo o modelo e incorporando os arquivos…" : nomeArquivo ?? "Importe uma página ou um site completo"}</p>
          <p className="mt-1 text-[13px] text-tinta-3">HTML, ZIP ou pasta · até 12 MB de arquivos</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-linha btn-sm" onClick={() => inputRef.current?.click()} disabled={processando}>Escolher HTML ou ZIP</button>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => pastaRef.current?.click()} disabled={processando}>Escolher pasta</button>
        </div>
        <p className="text-[12px] text-tinta-3">Também pode arrastar um HTML ou ZIP para cá.</p>
        <input ref={inputRef} type="file" accept=".html,.htm,.zip,text/html,application/zip" className="sr-only" onChange={aoSelecionar} />
        <input ref={pastaRef} type="file" multiple className="sr-only" onChange={aoSelecionar} />
      </div>
      {mensagem && <p className="text-[13px] text-tinta-3">{mensagem}</p>}
      {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
      <details className="text-[14px]" open={!nomeArquivo && html.length > 0}>
        <summary className="cursor-pointer text-tinta-2">Ou cole/edite o código HTML</summary>
        <textarea name="html" value={html} onChange={(e) => setHtml(e.target.value)} rows={10} className="campo num mt-2 text-[13px]" placeholder="<!doctype html>…" spellCheck={false} />
      </details>
    </div>
  );
}
