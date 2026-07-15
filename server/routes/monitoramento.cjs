const express = require("express");
const db = require("../database.cjs");
const auth = require("../middleware.cjs");
const { requireAccess } = require("../middleware.cjs");

const router = express.Router();
const canView = requireAccess({
  roles: ["proprietario", "gestor"],
  profiles: ["gestor"],
});

router.get("/erros", auth, canView, async (req, res) => {
  const logs = await db.prepare(
    `SELECT id, request_id, method, path, status, mensagem, criado_em
     FROM error_logs
     WHERE empresa_id IS NULL OR empresa_id = ?
     ORDER BY criado_em DESC, id DESC
     LIMIT 100`,
  ).all(req.usuario.empresa_id);
  return res.json(logs);
});

router.get("/resumo", auth, canView, async (req, res) => {
  const now = Date.now();
  const since24h = new Date(now - 24 * 60 * 60 * 1000).toISOString();
  const since7d = new Date(now - 7 * 24 * 60 * 60 * 1000).toISOString();
  const companyId = req.usuario.empresa_id;

  const errors24h = await db.prepare(
    `SELECT COUNT(*) AS total FROM error_logs
     WHERE (empresa_id IS NULL OR empresa_id = ?) AND criado_em >= ?`,
  ).get(companyId, since24h);
  const errors7d = await db.prepare(
    `SELECT COUNT(*) AS total FROM error_logs
     WHERE (empresa_id IS NULL OR empresa_id = ?) AND criado_em >= ?`,
  ).get(companyId, since7d);
  const lastError = await db.prepare(
    `SELECT request_id, method, path, status, mensagem, criado_em
     FROM error_logs
     WHERE empresa_id IS NULL OR empresa_id = ?
     ORDER BY criado_em DESC, id DESC
     LIMIT 1`,
  ).get(companyId);

  return res.json({
    status: Number(errors24h.total) > 0 ? "atencao" : "saudavel",
    erros_24h: Number(errors24h.total),
    erros_7d: Number(errors7d.total),
    ultimo_erro: lastError || null,
    verificado_em: new Date(now).toISOString(),
  });
});

module.exports = router;
