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

function pastaDoCaminho(caminho: string) {
  return caminho.includes("/") ? caminho.slice(0, caminho.lastIndexOf("/")) : "";
}

function nomeDaPasta(caminho: string) {
  const partes = pastaDoCaminho(caminho).split("/").filter(Boolean);
  return partes[partes.length - 1] ?? "";
}

function candidatosHtml(recursos: Map<string, Recurso>) {
  const htmls = [...recursos.values()].filter((r) => /\.html?$/i.test(r.caminho));
  const indices = htmls.filter((r) => /(?:^|\/)index\.html?$/i.test(r.caminho));
  const candidatas = indices.length ? indices : htmls;
  const porPasta = new Map<string, Recurso>();
  for (const recurso of candidatas) {
    const pasta = pastaDoCaminho(recurso.caminho).toLowerCase();
    const atual = porPasta.get(pasta);
    if (!atual || /index\.html?$/i.test(recurso.caminho)) porPasta.set(pasta, recurso);
  }
  return [...porPasta.values()].sort((a, b) => {
    return a.caminho.split("/").length - b.caminho.split("/").length || a.caminho.localeCompare(b.caminho);
  });
}

/** Seleciona HTML, arquivo ZIP ou uma pasta de site. */
export function ImportarHtml() {
  const inputRef = useRef<HTMLInputElement>(null);
  const pastaRef = useRef<HTMLInputElement>(null);
  const [html, setHtml] = useState("");
  const [modelos, setModelos] = useState<{ nome: string; html: string }[]>([]);
  const [nome, setNome] = useState("");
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
      const prontos: { nome: string; html: string }[] = [];
      const arquivosDePasta = new Map<string, Recurso>();
      const htmlDiretos = selecionados.filter((arquivo) => !arquivo.webkitRelativePath && /\.html?$/i.test(arquivo.name));

      for (const arquivo of selecionados) {
        if (/\.zip$/i.test(arquivo.name)) {
          if (arquivo.size > LIMITE_RECURSOS) throw new Error("O ZIP passa do limite de 12 MB.");
          const recursos = new Map<string, Recurso>();
          let total = 0;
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
          for (const [caminhoZip, bytes] of Object.entries(zip)) {
            const caminho = normalizarCaminho(caminhoZip);
            recursos.set(caminho.toLowerCase(), { caminho, bytes });
          }
          const principal = candidatosHtml(recursos)[0];
          if (!principal) throw new Error(`O ZIP ${arquivo.name} não contém uma página HTML.`);
          const original = new TextDecoder().decode(principal.bytes!);
          if (!/<html|<body|<div|<section|<main/i.test(original)) throw new Error(`O index.html de ${arquivo.name} não parece ser uma página HTML.`);
          const preparado = await prepararHtml(original, principal.caminho, recursos);
          prontos.push({ nome: nomeDaPasta(principal.caminho) || arquivo.name.replace(/\.zip$/i, "").trim(), html: preparado.html });
        } else if (arquivo.webkitRelativePath) {
          const caminho = normalizarCaminho(arquivo.webkitRelativePath);
          if (EXTENSAO_RECURSO.test(caminho)) arquivosDePasta.set(caminho.toLowerCase(), { caminho, arquivo });
        } else if (!htmlDiretos.includes(arquivo)) {
          const caminho = normalizarCaminho(arquivo.name);
          if (EXTENSAO_RECURSO.test(caminho)) arquivosDePasta.set(caminho.toLowerCase(), { caminho, arquivo });
        }
      }

      for (const arquivo of htmlDiretos) {
        const caminho = normalizarCaminho(arquivo.name);
        const recursos = new Map([[caminho.toLowerCase(), { caminho, arquivo }]]);
        const original = await arquivo.text();
        if (!/<html|<body|<div|<section|<main/i.test(original)) throw new Error(`O arquivo ${arquivo.name} não parece ser uma página HTML.`);
        const preparado = await prepararHtml(original, caminho, recursos);
        const base = caminho.replace(/\.html?$/i, "");
        prontos.push({ nome: base.toLowerCase() === "index" ? "" : base, html: preparado.html });
      }

      const pastasHtml = candidatosHtml(arquivosDePasta);
      if (!pastasHtml.length && !prontos.length) throw new Error("Não encontrei um index.html nas pastas ou ZIPs selecionados.");
      for (const principal of pastasHtml) {
        const pasta = pastaDoCaminho(principal.caminho);
        const prefixo = pasta ? `${pasta.toLowerCase()}/` : "";
        const totalDaPasta = [...arquivosDePasta.values()].filter((r) => !prefixo || r.caminho.toLowerCase().startsWith(prefixo)).reduce((soma, r) => soma + (r.arquivo?.size ?? 0), 0);
        if (totalDaPasta > LIMITE_RECURSOS) throw new Error(`A pasta ${nomeDaPasta(principal.caminho)} passa do limite de 12 MB.`);
        const original = principal.arquivo ? await principal.arquivo.text() : new TextDecoder().decode(principal.bytes!);
        if (!/<html|<body|<div|<section|<main/i.test(original)) throw new Error(`O arquivo ${principal.caminho} não parece ser uma página HTML.`);
        const preparado = await prepararHtml(original, principal.caminho, arquivosDePasta);
        prontos.push({ nome: nomeDaPasta(principal.caminho), html: preparado.html });
      }

      if (prontos.length > 30) throw new Error("Selecione até 30 modelos por vez.");
      if (prontos.some((modelo) => modelo.html.length > LIMITE_HTML)) throw new Error("Um dos modelos passa do limite de 18 MB de HTML.");
      if (prontos.length > 1 && new TextEncoder().encode(JSON.stringify(prontos)).byteLength > 40_000_000) throw new Error("Esse lote passa do limite de 40 MB. Importe menos modelos por vez.");

      setModelos(prontos.length > 1 ? prontos : []);
      setHtml(prontos.length === 1 ? prontos[0].html : "");
      setNome(prontos.length === 1 ? prontos[0].nome : "");
      setNomeArquivo(prontos.length > 1 ? `${prontos.length} modelos prontos` : prontos[0].nome || "HTML pronto");
      const tamanho = new TextEncoder().encode(JSON.stringify(prontos)).byteLength / 1024 / 1024;
      setMensagem(`${prontos.length} ${prontos.length === 1 ? "modelo pronto" : "modelos prontos"} · ${tamanho.toFixed(1)} MB no total`);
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
      {modelos.length > 1 ? (
        <p className="text-[14px] text-tinta-2">Cada modelo receberá o nome da pasta ou do ZIP. Após importar, eles aparecerão na lista de modelos.</p>
      ) : (
        <label className="flex flex-col gap-2 text-[14px] font-medium">
          <span>Nome do modelo</span>
          <input name="nome" value={nome} onChange={(e) => setNome(e.target.value)} className="campo" placeholder="Ex.: Clínica, tons claros" required />
        </label>
      )}
      {modelos.length > 1 && <input type="hidden" name="modelos" value={JSON.stringify(modelos)} />}
      <div
        onDragOver={(e) => { e.preventDefault(); setSobre(true); }}
        onDragLeave={() => setSobre(false)}
        onDrop={(e) => { e.preventDefault(); setSobre(false); void ler(Array.from(e.dataTransfer.files)); }}
        className={`flex flex-col items-center justify-center gap-3 rounded-[10px] border border-dashed px-4 py-7 text-center transition-colors ${sobre ? "border-acao bg-acao-suave" : "border-linha-forte bg-rebaixo/50"}`}
      >
        <div>
          <p className="font-medium">{processando ? "Lendo o modelo e incorporando os arquivos…" : nomeArquivo ?? "Importe uma página ou um site completo"}</p>
          <p className="mt-1 text-[13px] text-tinta-3">HTML, vários ZIPs ou a pasta que contém os sites · até 12 MB por modelo</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          <button type="button" className="btn btn-linha btn-sm" onClick={() => inputRef.current?.click()} disabled={processando}>Escolher HTML ou ZIPs</button>
          <button type="button" className="btn btn-linha btn-sm" onClick={() => pastaRef.current?.click()} disabled={processando}>Escolher pasta</button>
        </div>
        <p className="text-[12px] text-tinta-3">Para vários sites, selecione a pasta que contém as pastas de cada modelo. O nome de cada pasta vira o nome do modelo.</p>
        <input ref={inputRef} type="file" multiple accept=".html,.htm,.zip,text/html,application/zip" className="sr-only" onChange={aoSelecionar} />
        <input ref={pastaRef} type="file" multiple className="sr-only" onChange={aoSelecionar} />
      </div>
      {mensagem && <p className="text-[13px] text-tinta-3">{mensagem}</p>}
      {erro && <p role="alert" className="text-[13px] text-erro">{erro}</p>}
      {modelos.length <= 1 && <details className="text-[14px]" open={!nomeArquivo && html.length > 0}>
        <summary className="cursor-pointer text-tinta-2">Ou cole/edite o código HTML</summary>
        <textarea name="html" value={html} onChange={(e) => { setHtml(e.target.value); setModelos([]); }} rows={10} className="campo num mt-2 text-[13px]" placeholder="<!doctype html>…" spellCheck={false} />
      </details>}
    </div>
  );
}
