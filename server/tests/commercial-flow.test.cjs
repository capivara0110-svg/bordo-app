const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const http = require("node:http");
const { createHmac } = require("node:crypto");
const { spawn } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..", "..");
const port = 34000 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}/api`;
const dbPath = path.join(os.tmpdir(), `bordo-commercial-${process.pid}-${Date.now()}.db`);
const mercadoPagoPort = 35000 + Math.floor(Math.random() * 1000);
const mercadoPagoSecret = "mercado-pago-webhook-secret-test";
const paymentTestSecret = "bordo-payment-test-secret";
let server;
let mercadoPagoServer;
let mercadoPagoReference = "";

async function request(pathname, options = {}, token) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  const body = await response.json();
  return { status: response.status, body };
}

async function waitForServer() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      // Server is still starting.
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Servidor de teste nao iniciou");
}

test.before(async () => {
  mercadoPagoServer = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString("utf8")) : {};
    res.setHeader("Content-Type", "application/json");

    if (req.method === "POST" && req.url === "/preapproval") {
      mercadoPagoReference = body.external_reference;
      res.end(JSON.stringify({
        id: "preapproval-test-1",
        status: "pending",
        payer_id: "payer-test-1",
        next_payment_date: "2026-08-16T00:00:00.000Z",
        init_point: "https://sandbox.mercadopago.test/checkout/preapproval-test-1",
      }));
      return;
    }

    if (req.method === "GET" && req.url === "/preapproval/preapproval-test-1") {
      res.end(JSON.stringify({
        id: "preapproval-test-1",
        status: "active",
        payer_id: "payer-test-1",
        next_payment_date: "2026-08-16T00:00:00.000Z",
        external_reference: mercadoPagoReference,
      }));
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: "not_found" }));
  });
  await new Promise((resolve) => mercadoPagoServer.listen(mercadoPagoPort, "127.0.0.1", resolve));

  server = spawn(process.execPath, ["server/index.cjs"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(port),
      BORDO_DB_PATH: dbPath,
      DATABASE_URL: "",
      PG_URL: "",
      JWT_SECRET: "commercial-secret",
      PUBLIC_APP_URL: `http://127.0.0.1:${port}`,
      NODE_ENV: "test",
      MERCADOPAGO_ACCESS_TOKEN: "TEST-access-token",
      MERCADOPAGO_WEBHOOK_SECRET: mercadoPagoSecret,
      MERCADOPAGO_API_BASE_URL: `http://127.0.0.1:${mercadoPagoPort}`,
      BORDO_PAYMENT_TEST_SECRET: paymentTestSecret,
    },
    stdio: "ignore",
  });
  await waitForServer();
});

test.after(async () => {
  if (server && !server.killed) {
    server.kill();
    await new Promise((resolve) => server.once("exit", resolve));
  }
  if (mercadoPagoServer) {
    await new Promise((resolve) => mercadoPagoServer.close(resolve));
  }
  for (const suffix of ["", "-shm", "-wal"]) {
    fs.rmSync(`${dbPath}${suffix}`, { force: true });
  }
});

test("fluxo comercial manual bloqueia inadimplencia sem apagar dados", async () => {
  const stamp = Date.now();
  const owner = await request("/auth/registro", {
    method: "POST",
    body: JSON.stringify({
      nome: "Dono Comercial",
      nome_empresa: "Marina Comercial",
      email: `comercial-${stamp}@teste.local`,
      senha: "senha-segura-1",
    }),
  });
  assert.equal(owner.status, 201);

  const checkout = await request("/assinaturas/checkout", {
    method: "POST",
    body: JSON.stringify({ plano: "profissional", provider: "manual" }),
  }, owner.body.token);
  assert.equal(checkout.status, 201);
  assert.equal(checkout.body.provider, "manual");
  assert.match(checkout.body.checkout_url, /checkout\/manual/);

  const subscriptions = await request("/assinaturas/admin", {}, owner.body.token);
  assert.equal(subscriptions.status, 200);
  const company = subscriptions.body.find((item) => item.id === owner.body.user.empresa_id);
  assert.ok(company);

  const blocked = await request(`/assinaturas/admin/${company.id}`, {
    method: "PUT",
    body: JSON.stringify({ billing_status: "past_due", ativo: 1 }),
  }, owner.body.token);
  assert.equal(blocked.status, 200);
  assert.equal(blocked.body.billing_status, "past_due");
  assert.equal(blocked.body.assinatura.ativo, false);

  const deniedOrder = await request("/ordens", {
    method: "POST",
    body: JSON.stringify({ embarcacao: "Lancha Bloqueada", tipo: "Limpeza" }),
  }, owner.body.token);
  assert.equal(deniedOrder.status, 402);

  const stillReadable = await request("/empresa", {}, owner.body.token);
  assert.equal(stillReadable.status, 200);
  assert.equal(stillReadable.body.nome, "Marina Comercial");

  const mercadoPagoCheckout = await request("/assinaturas/checkout", {
    method: "POST",
    body: JSON.stringify({ plano: "marina_essencial", provider: "mercadopago" }),
  }, owner.body.token);
  assert.equal(mercadoPagoCheckout.status, 201);
  assert.equal(mercadoPagoCheckout.body.provider, "mercadopago");
  assert.equal(mercadoPagoCheckout.body.subscription_id, "preapproval-test-1");
  assert.match(mercadoPagoCheckout.body.checkout_url, /^https:\/\/sandbox\.mercadopago\.test/);

  const invalidWebhook = await request("/assinaturas/webhook/mercadopago?data.id=preapproval-test-1", {
    method: "POST",
    body: JSON.stringify({ type: "subscription_preapproval", data: { id: "preapproval-test-1" } }),
  });
  assert.equal(invalidWebhook.status, 401);

  const timestamp = String(Date.now());
  const requestId = "request-payment-test-1";
  const manifest = `id:preapproval-test-1;request-id:${requestId};ts:${timestamp};`;
  const signature = createHmac("sha256", mercadoPagoSecret).update(manifest).digest("hex");
  const webhookOptions = {
    method: "POST",
    headers: {
      "x-request-id": requestId,
      "x-signature": `ts=${timestamp},v1=${signature}`,
    },
    body: JSON.stringify({ type: "subscription_preapproval", data: { id: "preapproval-test-1" } }),
  };
  const approvedWebhook = await request(
    "/assinaturas/webhook/mercadopago?data.id=preapproval-test-1",
    webhookOptions,
  );
  assert.equal(approvedWebhook.status, 200);

  const duplicateWebhook = await request(
    "/assinaturas/webhook/mercadopago?data.id=preapproval-test-1",
    webhookOptions,
  );
  assert.equal(duplicateWebhook.status, 200);

  const activeSubscription = await request("/assinaturas/admin", {}, owner.body.token);
  assert.equal(activeSubscription.status, 200);
  assert.equal(activeSubscription.body[0].billing_status, "active");
  assert.equal(activeSubscription.body[0].plano, "marina_essencial");

  const unsupportedWebhook = await request("/assinaturas/webhook/manual", {
    method: "POST",
    body: JSON.stringify({ empresa_id: owner.body.user.empresa_id, tipo: "payment", status: "active" }),
  });
  assert.equal(unsupportedWebhook.status, 404);

  const testWebhook = await request("/assinaturas/webhook/test", {
    method: "POST",
    headers: { "x-bordo-test-secret": paymentTestSecret },
    body: JSON.stringify({
      id: "test-event-1",
      empresa_id: owner.body.user.empresa_id,
      tipo: "subscription.updated",
      status: "past_due",
    }),
  });
  assert.equal(testWebhook.status, 200);

  const duplicateTestWebhook = await request("/assinaturas/webhook/test", {
    method: "POST",
    headers: { "x-bordo-test-secret": paymentTestSecret },
    body: JSON.stringify({
      id: "test-event-1",
      empresa_id: owner.body.user.empresa_id,
      tipo: "subscription.updated",
      status: "past_due",
    }),
  });
  assert.equal(duplicateTestWebhook.status, 200);
  assert.equal(duplicateTestWebhook.body.duplicate, true);
});
