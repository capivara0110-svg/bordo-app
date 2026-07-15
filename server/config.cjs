const crypto = require("crypto");

const insecureJwtSecrets = new Set([
  "bordo-secret-key-2026",
  "troque-por-um-segredo-forte",
]);

function resolveJwtSecret() {
  const configured = String(process.env.JWT_SECRET || "").trim();
  const production = process.env.NODE_ENV === "production";

  if (production && (!configured || configured.length < 32 || insecureJwtSecrets.has(configured))) {
    throw new Error("JWT_SECRET deve ter pelo menos 32 caracteres seguros em producao");
  }

  if (configured) return configured;

  // Desenvolvimento sem .env recebe uma chave efemera: reiniciar invalida as sessoes.
  return crypto.randomBytes(32).toString("hex");
}

const JWT_SECRET = resolveJwtSecret();

module.exports = { JWT_SECRET, resolveJwtSecret };
