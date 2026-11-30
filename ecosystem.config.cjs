// PM2 na VPS: npm run setup, npm run build, pm2 start ecosystem.config.cjs && pm2 save
const path = require("node:path");
try { process.loadEnvFile(path.join(__dirname, ".env")); } catch { /* sem .env */ }
const capturaUrl = new URL(process.env.CAPTURA_URL || process.env.RASTRO_URL || "http://127.0.0.1:4310");

module.exports = {
  apps: [
    { name: "garimpo", script: "node_modules/next/dist/bin/next", args: "start -p 3000", env: { NODE_ENV: "production" } },
    { name: "garimpo-captura", cwd: path.join(__dirname, "servicos/captura"), script: path.join(__dirname, "servicos/captura/worker.py"), interpreter: path.join(__dirname, "servicos/captura/.venv/bin/python"), env: { CAPTURA_HOST: "127.0.0.1", CAPTURA_PORT: capturaUrl.port || "4310", CAPTURA_TOKEN: process.env.CAPTURA_TOKEN || process.env.RASTRO_TOKEN || "", GOOGLE_MAPS_SCRAPER_BIN: process.env.GOOGLE_MAPS_SCRAPER_BIN || "", GARIMPO_URL: "http://127.0.0.1:3000", PROSPECCAO_DATA_DIR: path.join(__dirname, "servicos/captura/dados"), PYTHONUNBUFFERED: "1" } },
    { name: "garimpo-whatsapp", cwd: "servicos/whatsapp", script: "npm", args: "start" },
    { name: "garimpo-voz", cwd: "servicos/voz", script: "npm", args: "start" },
  ],
};
