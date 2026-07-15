const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");

const projectRoot = path.resolve(__dirname, "..", "..");
const port = 32000 + Math.floor(Math.random() * 1000);
const baseUrl = `http://127.0.0.1:${port}/api`;
const dbPath = path.join(os.tmpdir(), `bordo-test-${process.pid}-${Date.now()}.db`);
const uploadPath = path.join(os.tmpdir(), `bordo-uploads-${process.pid}-${Date.now()}`);
const platformAdminEmail = `admin-bordo-${process.pid}@teste.local`;
let server;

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
  server = spawn(process.execPath, ["server/index.cjs"], {
    cwd: projectRoot,
    env: {
      ...process.env,
      PORT: String(port),
      BORDO_DB_PATH: dbPath,
      DATABASE_URL: "",
      PG_URL: "",
      JWT_SECRET: "test-secret",
      BORDO_UPLOAD_DIR: uploadPath,
      BORDO_PLATFORM_ADMIN_EMAILS: platformAdminEmail,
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
  for (const suffix of ["", "-shm", "-wal"]) {
    try {
      fs.rmSync(`${dbPath}${suffix}`, { force: true });
    } catch {
      // Windows can briefly retain a SQLite file handle after process exit.
    }
  }
  try {
    fs.rmSync(uploadPath, { recursive: true, force: true });
  } catch {
    // Windows can briefly retain a file handle after process exit.
  }
});

test("isola dados entre empresas e aplica permissoes", async () => {
  const stamp = Date.now();
  const first = await request("/auth/registro", {
    method: "POST",
    body: JSON.stringify({
      nome: "Dono Um",
      nome_empresa: "Marina Um",
      email: platformAdminEmail,
      senha: "senha-segura-1",
    }),
  });
  const second = await request("/auth/registro", {
    method: "POST",
    body: JSON.stringify({
      nome: "Dono Dois",
      nome_empresa: "Marina Dois",
      email: `dono2-${stamp}@teste.local`,
      senha: "senha-segura-2",
    }),
  });

  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.notEqual(first.body.user.empresa_id, second.body.user.empresa_id);
  assert.ok(first.body.user.empresa_trial_termina_em);
  assert.equal(first.body.user.platform_admin, true);
  assert.equal(second.body.user.platform_admin, false);

  const firstCompany = await request("/empresa", {}, first.body.token);
  assert.equal(firstCompany.status, 200);
  assert.equal(firstCompany.body.assinatura.plano, "trial");

  const monitoringSummary = await request("/monitoramento/resumo", {}, first.body.token);
  assert.equal(monitoringSummary.status, 200);
  assert.equal(monitoringSummary.body.status, "saudavel");
  assert.equal(monitoringSummary.body.erros_24h, 0);
  assert.equal(monitoringSummary.body.erros_7d, 0);
  assert.equal(monitoringSummary.body.ultimo_erro, null);

  const updatedCompany = await request("/empresa", {
    method: "PUT",
    body: JSON.stringify({
      nome: "Marina Um Atualizada",
      documento: "12.345.678/0001-90",
      telefone: "(11) 99999-0000",
      email: "contato@marinaum.local",
      endereco: "Pier 1",
      logo_url: "https://example.com/logo.png",
    }),
  }, first.body.token);
  assert.equal(updatedCompany.status, 200);
  assert.equal(updatedCompany.body.nome, "Marina Um Atualizada");
  assert.equal(updatedCompany.body.documento, "12.345.678/0001-90");

  const secondCompanyUnchanged = await request("/empresa", {}, second.body.token);
  assert.equal(secondCompanyUnchanged.status, 200);
  assert.equal(secondCompanyUnchanged.body.nome, "Marina Dois");
  assert.equal(firstCompany.body.assinatura.limites.usuarios, 3);

  const platformCompanies = await request("/assinaturas/platform-admin", {}, first.body.token);
  assert.equal(platformCompanies.status, 200);
  assert.ok(platformCompanies.body.length >= 2);
  assert.ok(platformCompanies.body.some((company) => company.nome === "Marina Um Atualizada"));
  assert.ok(platformCompanies.body.some((company) => company.nome === "Marina Dois"));

  const deniedPlatformCompanies = await request("/assinaturas/platform-admin", {}, second.body.token);
  assert.equal(deniedPlatformCompanies.status, 403);

  const prestador = await request("/tripulacao", {
    method: "POST",
    body: JSON.stringify({
      nome: "Tecnico Um",
      funcao: "Mecanico",
      telefone: "11988887777",
      disponibilidade: "disponivel",
      observacao: "Atende motores diesel",
    }),
  }, first.body.token);
  assert.equal(prestador.status, 201);
  assert.equal(prestador.body.funcao, "Mecanico");
  assert.equal(prestador.body.disponibilidade, "disponivel");

  const prestadorEditado = await request(`/tripulacao/${prestador.body.id}`, {
    method: "PUT",
    body: JSON.stringify({
      nome: "Tecnico Um",
      funcao: "Mecanico",
      telefone: "11988887777",
      disponibilidade: "ocupado",
      observacao: "Alocado em OS critica",
    }),
  }, first.body.token);
  assert.equal(prestadorEditado.status, 200);
  assert.equal(prestadorEditado.body.disponibilidade, "ocupado");

  const auxiliar = await request("/tripulacao", {
    method: "POST",
    body: JSON.stringify({
      nome: "Auxiliar Um",
      funcao: "Limpeza",
      disponibilidade: "disponivel",
    }),
  }, first.body.token);
  assert.equal(auxiliar.status, 201);

  const secondTeam = await request("/tripulacao", {}, second.body.token);
  assert.equal(secondTeam.body.some((item) => item.id === prestador.body.id), false);

  const createdClient = await request("/clientes", {
    method: "POST",
    body: JSON.stringify({
      nome: "Cliente Marina",
      telefone: "11999999999",
      email: "cliente@teste.local",
    }),
  }, first.body.token);
  assert.equal(createdClient.status, 201);
  assert.equal(createdClient.body.nome, "Cliente Marina");

  const createdBoat = await request("/embarcacoes", {
    method: "POST",
    body: JSON.stringify({
      cliente_id: createdClient.body.id,
      nome: "Lancha Privada",
      tipo: "Lancha",
      tamanho: "32 pes",
    }),
  }, first.body.token);
  assert.equal(createdBoat.status, 201);
  assert.equal(createdBoat.body.cliente_nome, "Cliente Marina");

  const secondClients = await request("/clientes", {}, second.body.token);
  const secondBoats = await request("/embarcacoes", {}, second.body.token);
  assert.equal(secondClients.body.length, 0);
  assert.equal(secondBoats.body.length, 0);

  const createdOrder = await request("/ordens", {
    method: "POST",
    body: JSON.stringify({
      cliente_id: createdClient.body.id,
      embarcacao_id: createdBoat.body.id,
      tipo: "Revisao",
      responsavel_id: prestador.body.id,
      auxiliares: [auxiliar.body.id],
      previsao: "2026-07-02",
      tarefas: ["Avaliar motor", "Testar navegacao"],
    }),
  }, first.body.token);
  assert.equal(createdOrder.status, 201);
  assert.equal(createdOrder.body.itens.length, 2);
  assert.equal(createdOrder.body.cliente, "Cliente Marina");
  assert.equal(createdOrder.body.embarcacao, "Lancha Privada");
  assert.equal(createdOrder.body.cliente_id, createdClient.body.id);
  assert.equal(createdOrder.body.embarcacao_id, createdBoat.body.id);
  assert.equal(createdOrder.body.responsavel, "Tecnico Um");
  assert.equal(createdOrder.body.responsavel_id, prestador.body.id);
  assert.equal(createdOrder.body.auxiliares.length, 1);
  assert.equal(createdOrder.body.auxiliares[0].nome, "Auxiliar Um");

  const execution = await request(`/ordens/${createdOrder.body.id}/execucoes`, {
    method: "POST",
    body: JSON.stringify({
      membro_id: prestador.body.id,
      descricao: "Diagnostico inicial do motor",
    }),
  }, first.body.token);
  assert.equal(execution.status, 201);
  assert.equal(execution.body.autor, "Tecnico Um");

  const orderWithExecution = await request("/ordens", {}, first.body.token);
  assert.equal(orderWithExecution.body[0].execucoes.length, 1);
  assert.equal(orderWithExecution.body[0].execucoes[0].descricao, "Diagnostico inicial do motor");

  const firstAgenda = await request("/agenda", {}, first.body.token);
  const secondAgenda = await request("/agenda", {}, second.body.token);
  assert.equal(firstAgenda.status, 200);
  assert.equal(secondAgenda.status, 200);
  assert.equal(firstAgenda.body.length, 1);
  assert.equal(firstAgenda.body[0].codigo, createdOrder.body.codigo);
  assert.equal(firstAgenda.body[0].previsao, "2026-07-02");
  assert.equal(secondAgenda.body.length, 0);

  const samplePhoto = "data:image/png;base64,iVBORw0KGgo=";
  const orderPhoto = await request(`/ordens/${createdOrder.body.id}/fotos`, {
    method: "POST",
    body: JSON.stringify({ url: samplePhoto, legenda: "Antes do servico", categoria: "antes" }),
  }, first.body.token);
  assert.equal(orderPhoto.status, 201);
  assert.equal(orderPhoto.body.categoria, "antes");
  assert.equal(orderPhoto.body.storage_provider, "local_volume");
  assert.match(orderPhoto.body.url, /^\/uploads\//);
  assert.equal(orderPhoto.body.url.startsWith("data:image/"), false);

  const orderPhotos = await request(`/ordens/${createdOrder.body.id}/fotos`, {}, first.body.token);
  assert.equal(orderPhotos.status, 200);
  assert.equal(orderPhotos.body.length, 1);

  const deniedOrderPhotos = await request(`/ordens/${createdOrder.body.id}/fotos`, {}, second.body.token);
  assert.equal(deniedOrderPhotos.status, 404);

  const boatPhoto = await request(`/embarcacoes/${createdBoat.body.id}/fotos`, {
    method: "POST",
    body: JSON.stringify({ url: samplePhoto, legenda: "Casco", categoria: "geral" }),
  }, first.body.token);
  assert.equal(boatPhoto.status, 201);
  assert.equal(boatPhoto.body.storage_provider, "local_volume");
  assert.match(boatPhoto.body.url, /^\/uploads\//);

  const boatPhotos = await request(`/embarcacoes/${createdBoat.body.id}/fotos`, {}, first.body.token);
  assert.equal(boatPhotos.status, 200);
  assert.equal(boatPhotos.body.length, 1);

  const deniedBoatPhotos = await request(`/embarcacoes/${createdBoat.body.id}/fotos`, {}, second.body.token);
  assert.equal(deniedBoatPhotos.status, 404);

  const cleaning = await request("/limpezas", {
    method: "POST",
    body: JSON.stringify({
      cliente_id: createdClient.body.id,
      embarcacao_id: createdBoat.body.id,
      responsavel_id: auxiliar.body.id,
      prioridade: "alta",
      local: "Pier 2",
      previsao: "2026-07-03",
      tarefas: ["Lavar conves", "Registrar foto final"],
    }),
  }, first.body.token);
  assert.equal(cleaning.status, 201);
  assert.equal(cleaning.body.cliente, "Cliente Marina");
  assert.equal(cleaning.body.embarcacao, "Lancha Privada");
  assert.equal(cleaning.body.responsavel, "Auxiliar Um");
  assert.equal(cleaning.body.itens.length, 2);

  const cleaningItem = await request(`/limpezas/${cleaning.body.id}/item/${cleaning.body.itens[0].id}`, {
    method: "PUT",
  }, first.body.token);
  assert.equal(cleaningItem.status, 200);
  assert.equal(Number(cleaningItem.body.itens[0].done), 1);

  const cleaningPhoto = await request(`/limpezas/${cleaning.body.id}/fotos`, {
    method: "POST",
    body: JSON.stringify({ url: samplePhoto, legenda: "Conves limpo", categoria: "depois" }),
  }, first.body.token);
  assert.equal(cleaningPhoto.status, 201);
  assert.equal(cleaningPhoto.body.storage_provider, "local_volume");
  assert.match(cleaningPhoto.body.url, /^\/uploads\//);

  const cleaningStatus = await request(`/limpezas/${cleaning.body.id}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: "concluida" }),
  }, first.body.token);
  assert.equal(cleaningStatus.status, 200);
  assert.equal(cleaningStatus.body.status, "concluida");
  assert.ok(cleaningStatus.body.concluido_em);

  const firstCleanings = await request("/limpezas", {}, first.body.token);
  const secondCleanings = await request("/limpezas", {}, second.body.token);
  assert.equal(firstCleanings.status, 200);
  assert.equal(firstCleanings.body.length, 1);
  assert.equal(secondCleanings.status, 200);
  assert.equal(secondCleanings.body.length, 0);

  const deniedCleaning = await request(`/limpezas/${cleaning.body.id}/fotos`, {}, second.body.token);
  assert.equal(deniedCleaning.status, 404);

  const clientHistory = await request(`/clientes/${createdClient.body.id}/historico`, {}, first.body.token);
  assert.equal(clientHistory.status, 200);
  assert.equal(clientHistory.body.cliente.nome, "Cliente Marina");
  assert.equal(clientHistory.body.embarcacoes.length, 1);
  assert.equal(clientHistory.body.ordens.length, 1);
  assert.equal(clientHistory.body.ordens[0].codigo, createdOrder.body.codigo);

  const boatHistory = await request(`/embarcacoes/${createdBoat.body.id}/historico`, {}, first.body.token);
  assert.equal(boatHistory.status, 200);
  assert.equal(boatHistory.body.embarcacao.nome, "Lancha Privada");
  assert.equal(boatHistory.body.ordens.length, 1);
  assert.equal(boatHistory.body.ordens[0].codigo, createdOrder.body.codigo);
  assert.equal(boatHistory.body.limpezas.length, 1);
  assert.equal(boatHistory.body.limpezas[0].codigo, cleaning.body.codigo);

  const deniedClientHistory = await request(`/clientes/${createdClient.body.id}/historico`, {}, second.body.token);
  const deniedBoatHistory = await request(`/embarcacoes/${createdBoat.body.id}/historico`, {}, second.body.token);
  assert.equal(deniedClientHistory.status, 404);
  assert.equal(deniedBoatHistory.status, 404);

  const editedOrder = await request(`/ordens/${createdOrder.body.id}`, {
    method: "PUT",
    body: JSON.stringify({
      cliente: "Cliente Teste",
      prioridade: "urgente",
      status: "em_andamento",
      responsavel: "Tecnico Um",
    }),
  }, first.body.token);
  assert.equal(editedOrder.status, 200);
  assert.equal(editedOrder.body.cliente, "Cliente Teste");
  assert.equal(editedOrder.body.prioridade, "urgente");
  assert.equal(editedOrder.body.status, "em_andamento");

  const taskAdded = await request(`/ordens/${createdOrder.body.id}/tarefas`, {
    method: "POST",
    body: JSON.stringify({ tarefa: "Registrar fotos" }),
  }, first.body.token);
  assert.equal(taskAdded.status, 201);
  assert.equal(taskAdded.body.itens.length, 3);

  const taskToggled = await request(`/ordens/${createdOrder.body.id}/tarefa/${taskAdded.body.itens[0].id}`, {
    method: "PUT",
  }, first.body.token);
  assert.equal(taskToggled.status, 200);
  assert.equal(Number(taskToggled.body.itens[0].done), 1);

  const firstOrders = await request("/ordens", {}, first.body.token);
  const secondOrders = await request("/ordens", {}, second.body.token);
  assert.equal(firstOrders.body.length, 1);
  assert.equal(secondOrders.body.length, 0);

  const crossTenantUpdate = await request(`/ordens/${createdOrder.body.id}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: "concluida" }),
  }, second.body.token);
  assert.equal(crossTenantUpdate.status, 404);

  const statusUpdated = await request(`/ordens/${createdOrder.body.id}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: "concluida" }),
  }, first.body.token);
  assert.equal(statusUpdated.status, 200);
  assert.equal(statusUpdated.body.status, "concluida");

  const memberEmail = `membro-${stamp}@teste.local`;
  const memberInvite = await request("/empresa/convites", {
    method: "POST",
    body: JSON.stringify({
      nome: "Membro Um",
      email: memberEmail,
      cargo: "Marinheiro",
      perfil: "marinheiro",
      papel: "membro",
    }),
  }, first.body.token);
  assert.equal(memberInvite.status, 201);
  assert.ok(memberInvite.body.link.includes(`/convite/${memberInvite.body.token}`));

  const publicInvite = await request(`/empresa/convites/${memberInvite.body.token}/publico`);
  assert.equal(publicInvite.status, 200);
  assert.equal(publicInvite.body.empresa_nome, "Marina Um Atualizada");

  const acceptedInvite = await request(`/empresa/convites/${memberInvite.body.token}/aceitar`, {
    method: "POST",
    body: JSON.stringify({
      nome: "Membro Um",
      email: memberEmail,
      senha: "senha-membro-1",
    }),
  });
  assert.equal(acceptedInvite.status, 201);
  assert.equal(acceptedInvite.body.user.papel, "membro");

  const teamAfterMember = await request("/tripulacao", {}, first.body.token);
  const memberTeam = teamAfterMember.body.find((item) => item.nome === "Membro Um");
  assert.ok(memberTeam);

  const memberOrder = await request("/ordens", {
    method: "POST",
    body: JSON.stringify({
      embarcacao: "Servico avulso",
      cliente: "Cliente Marina",
      tipo: "Limpeza",
      responsavel_id: memberTeam.id,
      local: "Marina Teste",
      tarefas: ["Executar limpeza", "Registrar foto final"],
    }),
  }, first.body.token);
  assert.equal(memberOrder.status, 201);
  assert.equal(memberOrder.body.responsavel, "Membro Um");

  const secondMember = await request("/empresa/membros", {
    method: "POST",
    body: JSON.stringify({
      nome: "Membro Dois",
      email: `membro2-${stamp}@teste.local`,
      senha: "senha-membro-2",
      perfil: "marinheiro",
      papel: "membro",
    }),
  }, first.body.token);
  assert.equal(secondMember.status, 201);

  const overUserLimit = await request("/empresa/membros", {
    method: "POST",
    body: JSON.stringify({
      nome: "Membro Tres",
      email: `membro3-${stamp}@teste.local`,
      senha: "senha-membro-3",
      perfil: "marinheiro",
      papel: "membro",
    }),
  }, first.body.token);
  assert.equal(overUserLimit.status, 403);
  assert.equal(overUserLimit.body.codigo, "LIMITE_PLANO");

  const memberLogin = await request("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email: memberEmail, senha: "senha-membro-1" }),
  });
  assert.equal(memberLogin.status, 200);

  const deniedOrderCreate = await request("/ordens", {
    method: "POST",
    body: JSON.stringify({ embarcacao: "Nao pode", tipo: "Limpeza" }),
  }, memberLogin.body.token);
  assert.equal(deniedOrderCreate.status, 403);

  const memberOrders = await request("/ordens", {}, memberLogin.body.token);
  assert.equal(memberOrders.status, 200);
  assert.equal(memberOrders.body.length, 1);
  assert.equal(memberOrders.body[0].codigo, memberOrder.body.codigo);

  const deniedMemberDashboard = await request("/dashboard", {}, memberLogin.body.token);
  const deniedMemberClients = await request("/clientes", {}, memberLogin.body.token);
  const deniedMemberBoats = await request("/embarcacoes", {}, memberLogin.body.token);
  const deniedMemberBercos = await request("/bercos", {}, memberLogin.body.token);
  const deniedMemberBillingAdmin = await request("/assinaturas/admin", {}, memberLogin.body.token);
  assert.equal(deniedMemberDashboard.status, 403);
  assert.equal(deniedMemberClients.status, 403);
  assert.equal(deniedMemberBoats.status, 403);
  assert.equal(deniedMemberBercos.status, 403);
  assert.equal(deniedMemberBillingAdmin.status, 403);

  const memberTask = await request(`/ordens/${memberOrder.body.id}/tarefa/${memberOrder.body.itens[0].id}`, {
    method: "PUT",
  }, memberLogin.body.token);
  assert.equal(memberTask.status, 200);
  assert.equal(Number(memberTask.body.itens[0].done), 1);

  const memberExecution = await request(`/ordens/${memberOrder.body.id}/execucoes`, {
    method: "POST",
    body: JSON.stringify({ descricao: "Limpeza iniciada pelo colaborador" }),
  }, memberLogin.body.token);
  assert.equal(memberExecution.status, 201);
  assert.equal(memberExecution.body.autor, "Membro Um");

  const memberPhoto = await request(`/ordens/${memberOrder.body.id}/fotos`, {
    method: "POST",
    body: JSON.stringify({ url: samplePhoto, legenda: "Depois", categoria: "depois" }),
  }, memberLogin.body.token);
  assert.equal(memberPhoto.status, 201);
  assert.equal(memberPhoto.body.storage_provider, "local_volume");

  const memberStatus = await request(`/ordens/${memberOrder.body.id}/status`, {
    method: "PUT",
    body: JSON.stringify({ status: "em_andamento" }),
  }, memberLogin.body.token);
  assert.equal(memberStatus.status, 200);
  assert.equal(memberStatus.body.status, "em_andamento");

  const deniedOrderEdit = await request(`/ordens/${memberOrder.body.id}`, {
    method: "PUT",
    body: JSON.stringify({ prioridade: "urgente" }),
  }, memberLogin.body.token);
  assert.equal(deniedOrderEdit.status, 403);

  const productivity = await request("/dashboard/produtividade", {}, first.body.token);
  assert.equal(productivity.status, 200);
  assert.ok(productivity.body.membros.some((item) => item.nome === "Membro Um"));
  assert.ok(productivity.body.atividades.some((item) => item.autor === "Membro Um"));

  const deniedProductivity = await request("/dashboard/produtividade", {}, memberLogin.body.token);
  assert.equal(deniedProductivity.status, 403);

  const deniedStockWrite = await request("/estoque", {
    method: "POST",
    body: JSON.stringify({ nome: "Item restrito", quantidade: 1 }),
  }, memberLogin.body.token);
  assert.equal(deniedStockWrite.status, 403);
});
