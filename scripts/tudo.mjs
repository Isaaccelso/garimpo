#!/usr/bin/env node
/**
 * npm run tudo — sobe o sistema, LeadTrack, WhatsApp e voz grátis num terminal só.
 *   npm run tudo            desenvolvimento (next dev)
 *   npm run tudo -- --prod  produção (next start; rode npm run build antes)
 * Ctrl+C derruba todos.
 */
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
try { process.loadEnvFile(path.join(raiz, ".env")); } catch { /* sem .env */ }
const prod = process.argv.includes("--prod");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

const CORES = { sistema: "\x1b[32m", captura: "\x1b[36m", whatsapp: "\x1b[35m", voz: "\x1b[33m" };
const filhos = [];

function subir(nome, args, cwd) {
  if (!existsSync(path.join(cwd, "node_modules"))) {
    console.log(`${CORES[nome]}[${nome}]\x1b[0m não instalado (rode npm run setup). Pulando.`);
    return;
  }
  const p = spawn(npm, args, { cwd, env: { ...process.env, FORCE_COLOR: "1" }, shell: process.platform === "win32" });
  const prefixo = `${CORES[nome]}[${nome}]\x1b[0m `;
  const escrever = (d) => process.stdout.write(String(d).split(/\r?\n/).filter(Boolean).map((l) => prefixo + l).join("\n") + "\n");
  p.stdout.on("data", escrever);
  p.stderr.on("data", escrever);
  p.on("exit", (c) => console.log(`${prefixo}saiu (${c ?? "sinal"})`));
  filhos.push(p);
}

function subirCaptura() {
  const cwd = path.join(raiz, "servicos/captura");
  const python = path.join(cwd, process.platform === "win32" ? ".venv/Scripts/python.exe" : ".venv/bin/python");
  const prefixo = `${CORES.captura}[captura]\x1b[0m `;
  if (!existsSync(python)) {
    console.log(`${prefixo}ambiente Python não instalado (rode npm run setup). Pulando.`);
    return;
  }
  const porta = new URL(process.env.CAPTURA_URL || process.env.RASTRO_URL || "http://127.0.0.1:4310").port || "4310";
  const p = spawn(python, ["worker.py"], { cwd, env: {
    ...process.env,
    CAPTURA_HOST: "127.0.0.1",
    CAPTURA_PORT: porta,
    CAPTURA_TOKEN: process.env.CAPTURA_TOKEN || process.env.RASTRO_TOKEN || "",
    GARIMPO_URL: process.env.GARIMPO_URL || "http://127.0.0.1:3000",
    PROSPECCAO_DATA_DIR: process.env.PROSPECCAO_DATA_DIR || path.join(cwd, "dados"),
    ...(process.platform === "win32" ? { PLAYWRIGHT_NODEJS_PATH: process.env.PLAYWRIGHT_NODEJS_PATH || process.execPath } : {}),
  } });
  const escrever = (d) => process.stdout.write(String(d).split(/\r?\n/).filter(Boolean).map((l) => prefixo + l).join("\n") + "\n");
  p.stdout.on("data", escrever);
  p.stderr.on("data", escrever);
  p.on("exit", (c) => console.log(`${prefixo}saiu (${c ?? "sinal"})`));
  filhos.push(p);
}

subirCaptura();
subir("whatsapp", ["start"], path.join(raiz, "servicos/whatsapp"));
subir("voz", ["start"], path.join(raiz, "servicos/voz"));
subir("sistema", ["run", prod ? "start" : "dev"], raiz);

const parar = () => {
  for (const f of filhos) f.kill("SIGTERM");
  setTimeout(() => process.exit(0), 1500);
};
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
