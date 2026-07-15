const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const configPath = path.resolve(__dirname, "..", "config.cjs");

function loadConfig(env) {
  return spawnSync(process.execPath, ["-e", `require(${JSON.stringify(configPath)})`], {
    env: { ...process.env, ...env },
    encoding: "utf8",
  });
}

test("recusa JWT ausente ou fraco em producao", () => {
  const missing = loadConfig({ NODE_ENV: "production", JWT_SECRET: "" });
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr, /JWT_SECRET deve ter pelo menos 32 caracteres/);

  const weak = loadConfig({ NODE_ENV: "production", JWT_SECRET: "segredo-curto" });
  assert.notEqual(weak.status, 0);
});

test("aceita JWT forte em producao", () => {
  const strong = loadConfig({
    NODE_ENV: "production",
    JWT_SECRET: "uma-chave-de-producao-com-mais-de-32-caracteres",
  });
  assert.equal(strong.status, 0, strong.stderr);
});
