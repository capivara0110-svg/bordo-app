const express = require("express");
const db = require("../database.cjs");
const auth = require("../middleware.cjs");
const { requireAccess } = require("../middleware.cjs");
const { requirePlanoAtivo } = require("../planos.cjs");
const { audit } = require("../audit.cjs");
const { preparePhotoPayload } = require("../photo-storage.cjs");

const router = express.Router();

const canManageCleaning = requireAccess({
  roles: ["proprietario", "gestor", "tecnico"],
  profiles: ["marinharia", "marinheiro"],
});
const allowedStatus = ["aguardando", "em_andamento", "concluida", "cancelada"];
const allowedPriorities = ["baixa", "media", "normal", "alta", "urgente"];
const allowedPhotoCategories = ["geral", "antes", "durante", "depois", "documento"];
const defaultCleaningTasks = [
  "Casco lavado e sem marcas aparentes de sal ou sujeira",
  "Conves limpo, seco e sem produto escorregadio",
  "Cabine aspirada e superficies limpas",
  "Banheiro limpo, seco e sem odor",
  "Cabos, defensas e passarela em ordem",
  "Foto final da embarcacao pronta anexada",
];

function clean(value) {
  return String(value || "").trim();
}

function hasFullAccess(usuario) {
  return ["proprietario", "gestor"].includes(usuario.papel);
}

async function getUsuarioMembro(usuario) {
  return db.prepare(
    `SELECT id, nome, funcao, cargo
     FROM tripulacao
     WHERE empresa_id = ? AND lower(nome) = lower(?)
     ORDER BY id
     LIMIT 1`,
  ).get(usuario.empresa_id, usuario.nome);
}

async function resolveCliente(value, empresaId) {
  const id = Number(value) || null;
  if (!id) return null;
  return db.prepare("SELECT id, nome FROM clientes WHERE id = ? AND empresa_id = ?")
    .get(id, empresaId);
}

async function resolveEmbarcacao(value, empresaId) {
  const id = Number(value) || null;
  if (!id) return null;
  return db.prepare(
    `SELECT e.id, e.nome, e.cliente_id, c.nome AS cliente_nome
     FROM embarcacoes e
     LEFT JOIN clientes c ON c.id = e.cliente_id AND c.empresa_id = e.empresa_id
     WHERE e.id = ? AND e.empresa_id = ?`,
  ).get(id, empresaId);
}

async function resolveMembro(value, empresaId) {
  const id = Number(value) || null;
  if (!id) return null;
  return db.prepare(
    "SELECT id, nome, funcao, cargo FROM tripulacao WHERE id = ? AND empresa_id = ?",
  ).get(id, empresaId);
}

async function usuarioPodeVerLimpeza(limpeza, usuario) {
  if (!usuario || hasFullAccess(usuario)) return true;

  const membro = await getUsuarioMembro(usuario);
  if (membro && Number(limpeza.responsavel_id) === Number(membro.id)) return true;

  return clean(limpeza.responsavel).toLowerCase() === clean(usuario.nome).toLowerCase();
}

async function getLimpeza(id, empresaId, usuario = null) {
  const limpezaId = Number(id);
  if (!Number.isInteger(limpezaId) || limpezaId <= 0) return null;
  const limpeza = await db.prepare(
    "SELECT * FROM limpezas WHERE id = ? AND empresa_id = ?",
  ).get(limpezaId, empresaId);
  if (!limpeza) return null;
  if (!(await usuarioPodeVerLimpeza(limpeza, usuario))) return null;

  const itens = await db.prepare(
    "SELECT * FROM limpeza_itens WHERE limpeza_id = ? ORDER BY id",
  ).all(limpeza.id);
  return { ...limpeza, itens };
}

async function getFotos(id, empresaId) {
  return db.prepare(
    `SELECT * FROM fotos
     WHERE tipo = 'limpeza' AND referencia_id = ? AND empresa_id = ?
     ORDER BY criado_em DESC, id DESC`,
  ).all(id, empresaId);
}

router.get("/", auth, async (req, res) => {
  const rows = await db.prepare(
    `SELECT * FROM limpezas
     WHERE empresa_id = ?
     ORDER BY criado_em DESC`,
  ).all(req.usuario.empresa_id);

  const hydrated = await Promise.all(rows.map((item) => getLimpeza(item.id, req.usuario.empresa_id, req.usuario)));
  return res.json(hydrated.filter(Boolean));
});

router.post("/", auth, canManageCleaning, requirePlanoAtivo, async (req, res) => {
  const selectedCliente = await resolveCliente(req.body.cliente_id, req.usuario.empresa_id);
  const selectedEmbarcacao = await resolveEmbarcacao(req.body.embarcacao_id, req.usuario.empresa_id);
  const selectedResponsavel = await resolveMembro(req.body.responsavel_id, req.usuario.empresa_id);
  const embarcacao = selectedEmbarcacao?.nome || clean(req.body.embarcacao) || "Embarcacao";
  const cliente = selectedCliente?.nome || selectedEmbarcacao?.cliente_nome || clean(req.body.cliente);

  const count = await db.prepare(
    "SELECT COUNT(*) AS total FROM limpezas WHERE empresa_id = ?",
  ).get(req.usuario.empresa_id);
  const sequence = String(Number(count.total) + 1).padStart(4, "0");
  const codigo = `LIM-${new Date().getFullYear()}-${req.usuario.empresa_id}-${sequence}`;

  const result = await db.prepare(
    `INSERT INTO limpezas
     (empresa_id,codigo,embarcacao,cliente,cliente_id,embarcacao_id,prioridade,status,responsavel,responsavel_id,local,previsao,observacao)
     VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    req.usuario.empresa_id,
    codigo,
    embarcacao,
    cliente,
    selectedCliente?.id || selectedEmbarcacao?.cliente_id || null,
    selectedEmbarcacao?.id || null,
    allowedPriorities.includes(req.body.prioridade) ? req.body.prioridade : "normal",
    "aguardando",
    selectedResponsavel?.nome || clean(req.body.responsavel),
    selectedResponsavel?.id || null,
    clean(req.body.local).slice(0, 160),
    clean(req.body.previsao),
    clean(req.body.observacao).slice(0, 240),
  );

  const tarefas = Array.isArray(req.body.tarefas)
    ? req.body.tarefas.map(clean).filter(Boolean)
    : defaultCleaningTasks;
  for (const item of tarefas) {
    await db.prepare("INSERT INTO limpeza_itens (limpeza_id,item,done) VALUES (?,?,0)")
      .run(result.lastInsertRowid, item);
  }

  const created = await getLimpeza(result.lastInsertRowid, req.usuario.empresa_id, req.usuario);
  await audit(req.usuario, "limpeza", created.id, "criar", `Rotina ${created.codigo} criada`, null, created);
  return res.status(201).json(created);
});

router.put("/:id/status", auth, requirePlanoAtivo, async (req, res) => {
  if (!allowedStatus.includes(req.body.status)) {
    return res.status(400).json({ erro: "Status invalido" });
  }
  const current = await getLimpeza(req.params.id, req.usuario.empresa_id, req.usuario);
  if (!current) return res.status(404).json({ erro: "Limpeza nao encontrada" });

  await db.prepare(
    "UPDATE limpezas SET status = ?, concluido_em = ? WHERE id = ? AND empresa_id = ?",
  ).run(
    req.body.status,
    req.body.status === "concluida" ? new Date().toISOString() : null,
    req.params.id,
    req.usuario.empresa_id,
  );

  const updated = await getLimpeza(req.params.id, req.usuario.empresa_id, req.usuario);
  await audit(req.usuario, "limpeza", updated.id, "alterar_status", `Status da ${updated.codigo}: ${current.status} -> ${updated.status}`, current, updated);
  return res.json(updated);
});

router.put("/:id/item/:itemId", auth, requirePlanoAtivo, async (req, res) => {
  const limpeza = await getLimpeza(req.params.id, req.usuario.empresa_id, req.usuario);
  if (!limpeza) return res.status(404).json({ erro: "Limpeza nao encontrada" });

  const item = await db.prepare(
    "SELECT done FROM limpeza_itens WHERE id = ? AND limpeza_id = ?",
  ).get(req.params.itemId, limpeza.id);
  if (!item) return res.status(404).json({ erro: "Item nao encontrado" });

  await db.prepare(
    "UPDATE limpeza_itens SET done = ? WHERE id = ? AND limpeza_id = ?",
  ).run(item.done ? 0 : 1, req.params.itemId, limpeza.id);

  return res.json(await getLimpeza(limpeza.id, req.usuario.empresa_id, req.usuario));
});

router.get("/:id/fotos", auth, async (req, res) => {
  const limpeza = await getLimpeza(req.params.id, req.usuario.empresa_id, req.usuario);
  if (!limpeza) return res.status(404).json({ erro: "Limpeza nao encontrada" });
  return res.json(await getFotos(limpeza.id, req.usuario.empresa_id));
});

router.post("/:id/fotos", auth, requirePlanoAtivo, async (req, res) => {
  const limpeza = await getLimpeza(req.params.id, req.usuario.empresa_id, req.usuario);
  if (!limpeza) return res.status(404).json({ erro: "Limpeza nao encontrada" });

  const foto = await preparePhotoPayload(req.body, {
    empresaId: req.usuario.empresa_id,
    tipo: "limpeza",
    referenciaId: limpeza.id,
    allowedCategories: allowedPhotoCategories,
  });
  if (foto.erro) return res.status(400).json({ erro: foto.erro });

  const result = await db.prepare(
    `INSERT INTO fotos
     (empresa_id,tipo,referencia_id,url,legenda,categoria,storage_provider,storage_key,mime_type,tamanho_bytes)
     VALUES (?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    req.usuario.empresa_id,
    "limpeza",
    limpeza.id,
    foto.url,
    foto.legenda,
    foto.categoria,
    foto.storage_provider,
    foto.storage_key,
    foto.mime_type,
    foto.tamanho_bytes,
  );

  await db.prepare(
    "UPDATE limpezas SET fotos = fotos + 1 WHERE id = ? AND empresa_id = ?",
  ).run(limpeza.id, req.usuario.empresa_id);

  return res.status(201).json({
    id: result.lastInsertRowid,
    empresa_id: req.usuario.empresa_id,
    tipo: "limpeza",
    referencia_id: Number(limpeza.id),
    ...foto,
  });
});

module.exports = router;
