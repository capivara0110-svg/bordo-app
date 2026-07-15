import React, { useState, useEffect } from "react";
import { C, fonts } from "../styles/theme.js";
import { api, syncOfflineQueue } from "../services/api.js";
import { PERFIS_SISTEMA } from "../data/mock.js";
import StatusBadge from "../components/StatusBadge.jsx";
import AppNav from "../components/AppNav.jsx";
import { compressImageFile } from "../utils/photos.js";

function dateKey(value) {
  return String(value || "").slice(0, 10);
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function isClosedOrder(os) {
  return os.status === "concluida" || os.status === "cancelada";
}

function orderProgress(os) {
  const tasks = os.itens || [];
  const done = tasks.filter((item) => Number(item.done)).length;
  return {
    done,
    total: tasks.length,
    percent: tasks.length ? Math.round((done / tasks.length) * 100) : 0,
  };
}

function orderWeight(os) {
  const priority = { urgente: 0, alta: 1, normal: 2, media: 3, baixa: 4 }[os.prioridade] ?? 3;
  const due = dateKey(os.previsao) || "9999-99-99";
  const status = os.status === "em_andamento" ? 0 : os.status === "aguardando" ? 1 : 2;
  return `${isClosedOrder(os) ? 9 : status}-${priority}-${due}`;
}

function sortOrdersForWork(items) {
  return [...items].sort((a, b) => orderWeight(a).localeCompare(orderWeight(b)));
}

export default function NauticoPro({ profile, onLogout }) {
  const fullProfile = PERFIS_SISTEMA.find(p => p.id === profile.id) || profile;
  const isMarinharia = fullProfile.id === "marinharia";
  const workerTabs = fullProfile.id === "marinheiro"
    ? [
        { id: "hoje", icon: "⚓", label: "Hoje" },
        { id: "diario", icon: "📋", label: "Diário" },
        { id: "checklist", icon: "✅", label: "Checklist" },
        { id: "tripulacao", icon: "👥", label: "Equipe" },
        { id: "estoque", icon: "📦", label: "Estoque" },
      ]
    : isMarinharia
      ? [
          { id: "hoje", icon: "🧽", label: "Limpeza" },
          { id: "checklist", icon: "✅", label: "Checklist" },
          { id: "fotos", icon: "📷", label: "Fotos" },
          { id: "diario", icon: "📋", label: "Registro" },
        ]
    : [
        { id: "hoje", icon: "⚓", label: "Hoje" },
        { id: "ordens", icon: "🔧", label: "Serviços" },
        { id: "fotos", icon: "📷", label: "Fotos" },
        { id: "diario", icon: "📋", label: "Registro" },
        { id: "checklist", icon: "✅", label: "Check" },
      ];
  const initialTab = workerTabs[0].id;
  const [tab, setTab] = useState(initialTab);

  // Estados dos dados
  const [diario, setDiario] = useState([]);
  const [checklist, setChecklist] = useState([]);
  const [tripulacao, setTripulacao] = useState([]);
  const [estoque, setEstoque] = useState([]);
  const [ordens, setOrdens] = useState([]);
  const [limpezas, setLimpezas] = useState([]);
  const [embarcacoes, setEmbarcacoes] = useState([]);
  const [loading, setLoading] = useState(true);

  // Modal de criar
  const [showModal, setShowModal] = useState(null); // "diario" | "checklist" | null
  const [formData, setFormData] = useState({});
  const [photoPanel, setPhotoPanel] = useState(null);
  const [photoForm, setPhotoForm] = useState({ url: "", legenda: "", categoria: "geral" });
  const [photoMessage, setPhotoMessage] = useState("");
  const [photoSaving, setPhotoSaving] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [checklistMessage, setChecklistMessage] = useState("");
  const [cleaningDraft, setCleaningDraft] = useState({ embarcacao_id: "", observacao: "" });
  const [executionNotes, setExecutionNotes] = useState({});
  const [orderView, setOrderView] = useState("afazer");
  const [isOnline, setIsOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [syncInfo, setSyncInfo] = useState({ synced: 0, remaining: 0 });
  const tabs = workerTabs;
  const checklistDone = checklist.filter((item) => item.feito).length;
  const checklistProgress = checklist.length ? Math.round((checklistDone / checklist.length) * 100) : 0;

  // Carrega dados ao abrir
  useEffect(() => {
    async function loadData() {
      setLoading(true);
      try {
        const [d, cl, t, e, o, l, boats] = await Promise.all([
          api.diario.listar(),
          api.checklist.listar(),
          api.tripulacao.listar(),
          api.estoque.listar(),
          api.ordens.listar(),
          api.limpezas.listar(),
          api.embarcacoes.operacionais(),
        ]);
        setDiario(d);
        setChecklist(cl);
        setTripulacao(t);
        setEstoque(e);
        setOrdens(o);
        setLimpezas(l);
        setEmbarcacoes(boats);
      } catch (err) {
        console.error("Erro ao carregar dados:", err);
      }
      setLoading(false);
    }
    loadData();
  }, []);

  useEffect(() => {
    const updateConnection = async () => {
      setIsOnline(navigator.onLine);
      if (navigator.onLine) {
        const result = await syncOfflineQueue().catch(() => ({ synced: 0, remaining: 0 }));
        setSyncInfo(result);
      }
    };
    updateConnection();
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  // ─── AÇÕES ─────────────────────────────────────────────
  const criarDiario = async () => {
    if (!formData.tipo || !formData.descricao) return;
    try {
      const novo = await api.diario.criar(formData.tipo, formData.descricao, fullProfile.user?.name);
      setDiario([novo, ...diario]);
      setShowModal(null);
      setFormData({});
    } catch (err) { alert(err.message); }
  };

  const assinarDiario = async (id) => {
    try {
      await api.diario.assinar(id);
      setDiario(diario.map(d => d.id === id ? { ...d, assinado: 1 } : d));
    } catch (err) { alert(err.message); }
  };

  const toggleChecklist = async (id) => {
    try {
      await api.checklist.toggle(id);
      setChecklist(checklist.map(c => c.id === id ? { ...c, feito: c.feito ? 0 : 1 } : c));
    } catch (err) { alert(err.message); }
  };

  const criarChecklist = async () => {
    if (!formData.categoria || !formData.item) return;
    try {
      const novo = await api.checklist.criar(formData.categoria, formData.item);
      setChecklist([...checklist, novo]);
      setChecklistMessage("Item adicionado ao checklist.");
      setShowModal(null);
      setFormData({});
    } catch (err) { alert(err.message); }
  };

  const adicionarModeloChecklist = async (modelo) => {
    setChecklistMessage("");
    const currentKeys = new Set(checklist.map((item) => `${item.categoria}::${item.item}`.toLowerCase()));
    const missing = modelo.itens.filter(([categoria, item]) => !currentKeys.has(`${categoria}::${item}`.toLowerCase()));

    if (missing.length === 0) {
      setChecklistMessage(`${modelo.nome} ja esta completo.`);
      return;
    }

    try {
      const created = [];
      for (const [categoria, item] of missing) {
        const novo = await api.checklist.criar(categoria, item);
        created.push(novo);
      }
      setChecklist((current) => [...current, ...created]);
      setChecklistMessage(`${created.length} item(ns) adicionados em ${modelo.nome}.`);
    } catch (err) {
      setChecklistMessage(err.message || "Nao foi possivel adicionar o modelo.");
    }
  };

  const openPhotoPanel = async (item, tipo = "ordem") => {
    setPhotoMessage("");
    setPhotoForm({ url: "", legenda: "", categoria: "geral" });
    try {
      const fotos = tipo === "limpeza"
        ? await api.limpezas.fotos(item.id)
        : await api.ordens.fotos(item.id);
      setPhotoPanel({ item, fotos, tipo });
    } catch (err) {
      setPhotoMessage(err.message || "Nao foi possivel carregar as fotos");
    }
  };

  const closePhotoPanel = () => {
    setPhotoPanel(null);
    setPhotoForm({ url: "", legenda: "", categoria: "geral" });
    setPhotoMessage("");
  };

  const toggleOrderTask = async (orderId, taskId) => {
    setOrderMessage("");
    try {
      const updated = await api.ordens.toggleTarefa(orderId, taskId);
      setOrdens((current) => current.map((os) => (os.id === orderId ? updated : os)));
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel marcar a tarefa.");
    }
  };

  const toggleLimpezaItem = async (limpezaId, itemId) => {
    setOrderMessage("");
    try {
      const updated = await api.limpezas.toggleItem(limpezaId, itemId);
      setLimpezas((current) => current.map((item) => (item.id === limpezaId ? updated : item)));
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel marcar o item.");
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    setOrderMessage("");
    try {
      const updated = await api.ordens.atualizarStatus(orderId, status);
      setOrdens((current) => current.map((os) => (os.id === orderId ? updated : os)));
      setOrderMessage(status === "concluida" ? "OS concluida." : "OS iniciada.");
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel atualizar a OS.");
    }
  };

  const updateLimpezaStatus = async (limpezaId, status) => {
    setOrderMessage("");
    try {
      const updated = await api.limpezas.atualizarStatus(limpezaId, status);
      setLimpezas((current) => current.map((item) => (item.id === limpezaId ? updated : item)));
      setOrderMessage(status === "concluida" ? "Limpeza marcada como pronta." : "Limpeza iniciada.");
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel atualizar a limpeza.");
    }
  };

  const finishOrder = async (os) => {
    const tasks = os.itens || [];
    const openTasks = tasks.filter((item) => !Number(item.done)).length;
    if (openTasks > 0 && !window.confirm(`Ainda existem ${openTasks} tarefa(s) pendente(s). Concluir mesmo assim?`)) {
      return;
    }
    await updateOrderStatus(os.id, "concluida");
  };

  const finishLimpeza = async (limpeza) => {
    const tasks = limpeza.itens || [];
    const openTasks = tasks.filter((item) => !Number(item.done)).length;
    if (openTasks > 0 && !window.confirm(`Ainda existem ${openTasks} item(ns) pendente(s). Marcar o barco como pronto mesmo assim?`)) {
      return;
    }
    await updateLimpezaStatus(limpeza.id, "concluida");
  };

  const criarLimpezaBarco = async () => {
    const embarcacaoId = Number(cleaningDraft.embarcacao_id);
    if (!embarcacaoId) {
      setOrderMessage("Escolha o barco antes de salvar a limpeza.");
      return;
    }
    setOrderMessage("");
    try {
      const created = await api.limpezas.criar({
        embarcacao_id: embarcacaoId,
        responsavel: fullProfile.user?.name,
        previsao: todayKey(),
        observacao: cleaningDraft.observacao,
      });
      setLimpezas((current) => [created, ...current]);
      setCleaningDraft({ embarcacao_id: "", observacao: "" });
      setOrderMessage("Limpeza criada e vinculada ao barco.");
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel criar a limpeza.");
    }
  };

  const registerExecution = async (orderId) => {
    const descricao = String(executionNotes[orderId] || "").trim();
    if (!descricao) {
      setOrderMessage("Escreva uma observacao antes de registrar.");
      return;
    }
    setOrderMessage("");
    try {
      const execution = await api.ordens.registrarExecucao(orderId, {
        autor: fullProfile.user?.name,
        descricao,
      });
      setOrdens((current) => current.map((os) => (
        os.id === orderId ? { ...os, execucoes: [execution, ...(os.execucoes || [])] } : os
      )));
      setExecutionNotes((current) => ({ ...current, [orderId]: "" }));
      setOrderMessage("Observacao registrada no historico da OS.");
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel registrar a observacao.");
    }
  };

  const updatePhotoFile = async (file) => {
    setPhotoMessage("");
    if (!file) {
      setPhotoForm((current) => ({ ...current, url: "" }));
      return;
    }
    if (file.type && !file.type.startsWith("image/")) {
      setPhotoMessage("Selecione uma imagem valida.");
      return;
    }
    setPhotoMessage("Compactando foto...");
    try {
      const url = await compressImageFile(file);
      setPhotoForm((current) => ({ ...current, url }));
      setPhotoMessage("Foto pronta para salvar.");
    } catch (err) {
      setPhotoMessage(err.message || "Nao foi possivel processar a foto.");
    }
  };

  const savePhoto = async (event) => {
    event.preventDefault();
    if (!photoPanel) return;
    if (!photoForm.url) {
      setPhotoMessage("Selecione uma foto antes de salvar.");
      return;
    }
    setPhotoSaving(true);
    setPhotoMessage("");
    try {
      const isCleaningPhoto = photoPanel.tipo === "limpeza";
      const saved = isCleaningPhoto
        ? await api.limpezas.adicionarFoto(photoPanel.item.id, photoForm)
        : await api.ordens.adicionarFoto(photoPanel.item.id, photoForm);
      setPhotoPanel((current) => ({ ...current, fotos: [saved, ...current.fotos] }));
      if (isCleaningPhoto) {
        setLimpezas((current) => current.map((item) => (
          item.id === photoPanel.item.id ? { ...item, fotos: Number(item.fotos || 0) + 1 } : item
        )));
      } else {
        setOrdens((current) => current.map((os) => (
          os.id === photoPanel.item.id ? { ...os, fotos: Number(os.fotos || 0) + 1 } : os
        )));
      }
      setPhotoForm({ url: "", legenda: "", categoria: "geral" });
      setPhotoMessage("Foto salva com sucesso.");
    } catch (err) {
      setPhotoMessage(err.message || "Nao foi possivel salvar a foto");
    } finally {
      setPhotoSaving(false);
    }
  };

  const UserBar = () => (
    <div className="bordo-header" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 20px", background: "rgba(255,255,255,0.06)", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <span style={{ fontSize: 22 }}>{fullProfile.emoji}</span>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: C.white }}>{fullProfile.user?.name || "Usuário"}</div>
          <div style={{ fontSize: 11, color: "rgba(255,255,255,0.4)" }}>{fullProfile.user?.role} · {fullProfile.user?.vessel}</div>
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span style={{
          background: isOnline ? "rgba(45,212,191,0.12)" : "rgba(239,68,68,0.12)",
          color: isOnline ? C.green : C.rust,
          border: `1px solid ${isOnline ? "rgba(45,212,191,0.25)" : "rgba(239,68,68,0.25)"}`,
          borderRadius: 999,
          padding: "5px 8px",
          fontSize: 10,
          fontWeight: 900,
        }}>
          {isOnline ? (syncInfo.remaining ? `${syncInfo.remaining} pend.` : "Online") : "Offline"}
        </span>
        <button onClick={onLogout} style={{ background: "rgba(255,255,255,0.08)", border: "none", borderRadius: 8, padding: "6px 12px", color: "rgba(255,255,255,0.5)", fontSize: 12, cursor: "pointer" }}>Sair</button>
      </div>
    </div>
  );

  // ─── MODAL ──────────────────────────────────────────────
  const Modal = ({ children }) => (
    <div style={{
      position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", zIndex: 200,
      display: "flex", alignItems: "center", justifyContent: "center", padding: 20
    }} onClick={() => setShowModal(null)}>
      <div style={{
        background: C.ocean, borderRadius: 20, padding: 24, maxWidth: 380,
        width: "100%", border: "1px solid rgba(255,255,255,0.1)"
      }} onClick={e => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );

  const renderTab = () => {
    if (loading) return <div style={{ padding: 40, textAlign: "center", color: "rgba(255,255,255,0.3)" }}>Carregando...</div>;

    switch (tab) {
      case "hoje": {
        const today = todayKey();
        const openOrders = sortOrdersForWork(ordens.filter((os) => !isClosedOrder(os)));
        const openCleanings = sortOrdersForWork(limpezas.filter((item) => !isClosedOrder(item)));
        const workOrders = isMarinharia ? openCleanings : openOrders;
        const dueToday = workOrders.filter((item) => dateKey(item.previsao) === today);
        const overdue = workOrders.filter((os) => dateKey(os.previsao) && dateKey(os.previsao) < today);
        const urgent = workOrders.filter((os) => ["urgente", "alta"].includes(os.prioridade));
        const nextOrders = workOrders.slice(0, 4);
        const inProgress = workOrders.filter((os) => os.status === "em_andamento");
        const cleaningHistory = isMarinharia
          ? limpezas
              .filter((item) => isClosedOrder(item))
              .slice()
              .sort((a, b) => String(b.concluido_em || b.criado_em || "").localeCompare(String(a.concluido_em || a.criado_em || "")))
          : [];
        const historyByBoat = cleaningHistory.reduce((groups, item) => {
          const key = item.embarcacao_id || item.embarcacao || "manual";
          if (!groups[key]) groups[key] = { barco: item.embarcacao || "Embarcacao", cliente: item.cliente || "", items: [] };
          groups[key].items.push(item);
          return groups;
        }, {});

        return (
          <div className="bordo-page-body">
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{isMarinharia ? "Rotina de limpeza" : "Rotina de hoje"}</div>
              <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>
                {isMarinharia ? "Barcos prontos para o patrao" : (fullProfile.user?.name || "Trabalhador nautico")}
              </div>
              <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, marginTop: 4 }}>
                {isMarinharia
                  ? "Limpeza, conferencias, fotos e pendencias no mesmo lugar."
                  : "Prioridade, prazo, checklist e foto no mesmo lugar."}
              </div>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
              <MiniMetric label={isMarinharia ? "Para limpar" : "Hoje"} value={isMarinharia ? workOrders.length : dueToday.length} color={C.aqua} compact />
              <MiniMetric label="Atraso" value={overdue.length} color={overdue.length ? C.rust : C.green} compact />
              <MiniMetric label={isMarinharia ? "Andamento" : "Urgente"} value={isMarinharia ? inProgress.length : urgent.length} color={(isMarinharia ? inProgress.length : urgent.length) ? C.gold : C.green} compact />
            </div>

            {syncInfo.synced > 0 && (
              <div style={{ color: C.green, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>
                {syncInfo.synced} registro(s) offline sincronizado(s).
              </div>
            )}

            {isMarinharia && (
              <section style={{ background: "rgba(255,255,255,0.055)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 14, marginBottom: 14, display: "grid", gap: 10 }}>
                <div>
                  <div style={{ color: C.white, fontWeight: 900, fontSize: 14 }}>Registrar limpeza do barco</div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    Escolha a embarcacao, registre observacoes, fotos e marque o checklist feito.
                  </div>
                </div>
                <label style={fieldStyle}>
                  Embarcacao
                  <select
                    value={cleaningDraft.embarcacao_id}
                    onChange={(event) => setCleaningDraft((current) => ({ ...current, embarcacao_id: event.target.value }))}
                    style={inputStyle}
                  >
                    <option value="">Escolher barco</option>
                    {embarcacoes.map((barco) => (
                      <option key={barco.id} value={barco.id}>
                        {barco.nome}{barco.cliente_nome ? ` - ${barco.cliente_nome}` : ""}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={fieldStyle}>
                  Observacoes da limpeza
                  <textarea
                    value={cleaningDraft.observacao}
                    onChange={(event) => setCleaningDraft((current) => ({ ...current, observacao: event.target.value }))}
                    placeholder="Ex.: limpeza de rotina, barco sera usado hoje, encontrou avaria no estofado..."
                    style={{ ...inputStyle, minHeight: 78, resize: "vertical" }}
                  />
                </label>
                <button type="button" onClick={criarLimpezaBarco} style={primaryButton}>
                  Salvar limpeza do barco
                </button>
              </section>
            )}

            {orderMessage && (
              <div style={{ color: /criada|iniciada|pronta/i.test(orderMessage) ? C.green : C.rust, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>
                {orderMessage}
              </div>
            )}

            {photoPanel && (
              <PhotoPanel
                panel={photoPanel}
                form={photoForm}
                message={photoMessage}
                saving={photoSaving}
                onClose={closePhotoPanel}
                onSubmit={savePhoto}
                onFile={updatePhotoFile}
                onChange={(field, value) => setPhotoForm((current) => ({ ...current, [field]: value }))}
              />
            )}

            {workOrders.length === 0 && (
              <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 18, color: "rgba(255,255,255,0.58)", fontSize: 13, lineHeight: 1.5 }}>
                {isMarinharia
                  ? "Nenhum barco separado para limpeza agora. Use o checklist para registrar a rotina e deixar claro quando algo precisar de atenção."
                  : "Sem servico aberto para voce agora. Use diario e checklist quando precisar registrar algo da embarcacao ou da rotina."}
              </div>
            )}

            {nextOrders.length > 0 && (
              <div style={{ display: "grid", gap: 10 }}>
                {nextOrders.map((os) => {
                  const progress = orderProgress(os);
                  const due = dateKey(os.previsao);
                  const dueTone = due && due < today ? C.rust : due === today ? C.gold : "rgba(255,255,255,0.42)";
                  return (
                    <div key={os.id} style={{ background: "rgba(255,255,255,0.055)", border: `1px solid ${os.prioridade === "urgente" ? "rgba(255,184,77,0.38)" : "rgba(255,255,255,0.08)"}`, borderRadius: 14, padding: 14 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                        <div>
                          <div style={{ color: C.white, fontWeight: 900, fontSize: 14 }}>{isMarinharia ? os.embarcacao : os.codigo}</div>
                          <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 3 }}>{os.embarcacao} · {os.cliente || "Sem cliente"}</div>
                          {os.local && <div style={{ color: "rgba(255,255,255,0.36)", fontSize: 11, marginTop: 3 }}>Local: {os.local}</div>}
                        </div>
                        <StatusBadge status={os.status} />
                      </div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                        <span style={tagStyle}>{isMarinharia ? "Rotina de limpeza" : (os.tipo || "Servico")}</span>
                        <span style={{ ...tagStyle, color: os.prioridade === "urgente" ? C.gold : "rgba(255,255,255,0.5)" }}>{os.prioridade || "normal"}</span>
                        <span style={{ ...tagStyle, color: dueTone }}>Prazo: {due || "sem data"}</span>
                        <span style={tagStyle}>{progress.done}/{progress.total} {isMarinharia ? "itens" : "tarefas"}</span>
                        <span style={tagStyle}>{Number(os.fotos || 0)} foto(s)</span>
                      </div>
                      <p style={{ color: "rgba(255,255,255,0.62)", fontSize: 12, lineHeight: 1.45, margin: "10px 0" }}>{os.descricao || os.observacao || "Sem observacao."}</p>
                      {isMarinharia && (os.itens || []).length > 0 && (
                        <div style={{ background: "rgba(255,255,255,0.04)", borderRadius: 10, padding: "6px 10px", marginBottom: 10 }}>
                          {(os.itens || []).slice(0, 4).map((item) => (
                            <button key={item.id} type="button" onClick={() => toggleLimpezaItem(os.id, item.id)} style={{
                              display: "flex", alignItems: "center", gap: 8, width: "100%",
                              background: "transparent", border: "none", padding: "6px 0", textAlign: "left", cursor: "pointer",
                              color: Number(item.done) ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.74)",
                              textDecoration: Number(item.done) ? "line-through" : "none",
                            }}>
                              <span style={{
                                width: 18, height: 18, borderRadius: 6, flexShrink: 0,
                                border: `2px solid ${Number(item.done) ? C.green : "rgba(255,255,255,0.20)"}`,
                                background: Number(item.done) ? C.green : "transparent",
                                color: C.white, fontSize: 10, display: "grid", placeItems: "center",
                              }}>{Number(item.done) ? "✓" : ""}</span>
                              <span style={{ fontSize: 12 }}>{item.item}</span>
                            </button>
                          ))}
                          {(os.itens || []).length > 4 && (
                            <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 11, padding: "3px 0 2px" }}>
                              +{(os.itens || []).length - 4} item(ns) no checklist
                            </div>
                          )}
                        </div>
                      )}
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                        <button
                          type="button"
                          onClick={() => isMarinharia
                            ? (os.status !== "em_andamento" ? updateLimpezaStatus(os.id, "em_andamento") : finishLimpeza(os))
                            : setTab("ordens")}
                          style={primaryButton}
                        >
                          {isMarinharia ? (os.status !== "em_andamento" ? "Iniciar limpeza" : "Marcar pronto") : "Abrir servico"}
                        </button>
                        <button type="button" onClick={() => openPhotoPanel(os, isMarinharia ? "limpeza" : "ordem")} style={ghostButton}>{isMarinharia ? "Foto do barco" : "Foto rapida"}</button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {isMarinharia && Object.keys(historyByBoat).length > 0 && (
              <section style={{ marginTop: 16 }}>
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 900, letterSpacing: 1.5, textTransform: "uppercase", marginBottom: 8 }}>Historico por barco</div>
                <div style={{ display: "grid", gap: 10 }}>
                  {Object.entries(historyByBoat).map(([key, group]) => (
                    <div key={key} style={{ background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 14, padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
                        <div>
                          <div style={{ color: C.white, fontWeight: 900, fontSize: 13 }}>{group.barco}</div>
                          <div style={{ color: "rgba(255,255,255,0.38)", fontSize: 11, marginTop: 2 }}>{group.cliente || "Sem cliente"}</div>
                        </div>
                        <span style={tagStyle}>{group.items.length} registro(s)</span>
                      </div>
                      {group.items.slice(0, 3).map((item) => {
                        const progress = orderProgress(item);
                        return (
                          <div key={item.id} style={{ borderTop: "1px solid rgba(255,255,255,0.06)", paddingTop: 8, marginTop: 8 }}>
                            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                              <span style={{ color: "rgba(255,255,255,0.68)", fontSize: 12, fontWeight: 800 }}>
                                {dateKey(item.concluido_em || item.criado_em) || "sem data"}
                              </span>
                              <span style={{ ...tagStyle, color: C.green }}>{progress.done}/{progress.total} feito(s)</span>
                            </div>
                            {item.observacao && <div style={{ color: "rgba(255,255,255,0.48)", fontSize: 11, lineHeight: 1.4, marginTop: 5 }}>{item.observacao}</div>}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        );
      }

      case "diario":
        return (
          <div className="bordo-page-body">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Registros</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{diario.length} registros</div>
              </div>
              <button onClick={() => setShowModal("diario")} style={{ background: C.aqua, border: "none", borderRadius: 10, padding: "10px 16px", color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Novo</button>
            </div>
            {diario.length === 0 && <div style={{ textAlign: "center", color: "rgba(255,255,255,0.2)", padding: 40 }}>Nenhum registro ainda</div>}
            <div className="bordo-list-grid">
            {diario.map(r => (
              <div key={r.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 14, marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 1, textTransform: "uppercase", color: r.tipo === "Saída" ? C.aqua : r.tipo === "Ocorrência" ? C.rust : C.gold }}>{r.tipo}</span>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>·</span>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{r.data} às {r.hora}</span>
                </div>
                <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", lineHeight: 1.5, marginBottom: 8 }}>{r.descricao}</p>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>por {r.autor}</span>
                  {r.assinado ? (
                    <span style={{ fontSize: 11, color: C.green, fontWeight: 700 }}>✏️ Assinado</span>
                  ) : (
                    <button onClick={() => assinarDiario(r.id)} style={{ fontSize: 11, color: C.gold, fontWeight: 700, background: "none", border: "none", cursor: "pointer" }}>⏳ Assinar</button>
                  )}
                </div>
              </div>
            ))}
            </div>
            {showModal === "diario" && (
              <Modal>
                <div style={{ fontSize: 16, fontWeight: 700, color: C.white, marginBottom: 16 }}>📋 Novo Registro</div>
                <select value={formData.tipo || ""} onChange={e => setFormData({ ...formData, tipo: e.target.value })}
                  style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: C.white, fontSize: 14, marginBottom: 12 }}>
                  <option value="">Tipo</option>
                  <option value="Saída">Saída</option>
                  <option value="Chegada">Chegada</option>
                  <option value="Ocorrência">Ocorrência</option>
                  <option value="Manutenção">Manutenção</option>
                </select>
                <textarea placeholder="Descrição..." value={formData.descricao || ""} onChange={e => setFormData({ ...formData, descricao: e.target.value })}
                  style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: C.white, fontSize: 14, minHeight: 80, marginBottom: 16, fontFamily: fonts.body }} />
                <button onClick={criarDiario} style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: C.aqua, color: C.white, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Salvar</button>
              </Modal>
            )}
          </div>
        );

      case "checklist":
        const baseChecklistGroups = isMarinharia ? marinhariaChecklistGroups : checklistGroups;
        const knownChecklistValues = baseChecklistGroups.map((group) => group.value);
        const extraChecklistGroups = [...new Set(checklist.map((item) => item.categoria))]
          .filter((categoria) => categoria && !knownChecklistValues.includes(categoria))
          .map((categoria) => ({ value: categoria, label: categoria, desc: "Itens criados pela equipe." }));
        const visibleChecklistGroups = [...baseChecklistGroups, ...extraChecklistGroups];
        const activeTemplates = isMarinharia ? marinhariaChecklistTemplates : standardChecklistTemplates;
        return (
          <div className="bordo-page-body">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>{isMarinharia ? "Limpeza e saída" : "Rotina operacional"}</div>
                <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{isMarinharia ? "Checklist do barco pronto" : "Checklist de campo"}</div>
                <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 4 }}>
                  {isMarinharia
                    ? `${checklistDone}/${checklist.length} itens para entregar a embarcacao limpa, funcional e segura.`
                    : `${checklistDone}/${checklist.length} itens prontos antes de encerrar o dia.`}
                </div>
              </div>
              <button onClick={() => setShowModal("checklist")} style={{ background: C.aqua, border: "none", borderRadius: 10, padding: "10px 16px", color: C.white, fontWeight: 700, fontSize: 13, cursor: "pointer" }}>+ Item</button>
            </div>
            <div style={{ display: "grid", gap: 8, marginBottom: 14 }}>
              {activeTemplates.map((modelo) => (
                <button
                  key={modelo.nome}
                  type="button"
                  onClick={() => adicionarModeloChecklist(modelo)}
                  style={{ ...ghostButton, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, textAlign: "left" }}
                >
                  <span>
                    <strong style={{ display: "block", color: C.white, fontSize: 12 }}>{modelo.nome}</strong>
                    <span style={{ display: "block", color: "rgba(255,255,255,0.42)", fontSize: 11, fontWeight: 500, marginTop: 2 }}>{modelo.desc}</span>
                  </span>
                  <span style={{ color: C.aqua, fontWeight: 900, whiteSpace: "nowrap" }}>Adicionar</span>
                </button>
              ))}
            </div>
            {checklistMessage && (
              <div style={{ color: /adicionado|completo|com sucesso/i.test(checklistMessage) ? C.green : C.rust, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>
                {checklistMessage}
              </div>
            )}
            <div style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.62)", fontSize: 12, fontWeight: 800, marginBottom: 8 }}>
                <span>Progresso geral</span>
                <span>{checklistProgress}%</span>
              </div>
              <div style={{ height: 7, borderRadius: 99, background: "rgba(255,255,255,0.10)" }}>
                <div style={{ width: `${checklistProgress}%`, height: "100%", borderRadius: 99, background: checklistProgress === 100 ? C.green : C.aqua }} />
              </div>
            </div>
            {visibleChecklistGroups.map(group => {
              const items = checklist.filter(i => i.categoria === group.value);
              const done = items.filter(i => i.feito).length;
              return (
                <div key={group.value} style={{ marginBottom: 16, background: "rgba(255,255,255,0.035)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 14, padding: 12 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 8 }}>
                    <div>
                      <span style={{ fontSize: 13, fontWeight: 900, color: C.white }}>{group.label}</span>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.38)", marginTop: 3, lineHeight: 1.35 }}>{group.desc}</div>
                    </div>
                    <span style={{ fontSize: 11, color: done === items.length && items.length ? C.green : C.aqua, fontWeight: 900, whiteSpace: "nowrap" }}>{done}/{items.length}</span>
                  </div>
                  {items.length === 0 && (
                    <div style={{ color: "rgba(255,255,255,0.30)", fontSize: 12, lineHeight: 1.4 }}>
                      Nenhum item nesta categoria.
                    </div>
                  )}
                  {items.map(i => (
                    <div key={i.id} onClick={() => toggleChecklist(i.id)} style={{ display: "flex", alignItems: "center", gap: 10, padding: "8px 0", cursor: "pointer" }}>
                      <div style={{
                        width: 20, height: 20, borderRadius: 6, border: `2px solid ${i.feito ? C.green : "rgba(255,255,255,0.2)"}`,
                        background: i.feito ? C.green : "transparent", display: "flex", alignItems: "center", justifyContent: "center",
                        fontSize: 11, color: C.white, flexShrink: 0
                      }}>
                        {i.feito ? "✓" : ""}
                      </div>
                      <span style={{ fontSize: 13, color: i.feito ? "rgba(255,255,255,0.5)" : "rgba(255,255,255,0.8)", textDecoration: i.feito ? "line-through" : "none" }}>
                        {i.item}
                      </span>
                    </div>
                  ))}
                </div>
              );
            })}
            {showModal === "checklist" && (
              <Modal>
                <div style={{ fontSize: 16, fontWeight: 700, color: C.white, marginBottom: 16 }}>✅ Novo Item</div>
                <select value={formData.categoria || ""} onChange={e => setFormData({ ...formData, categoria: e.target.value })}
                  style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: C.white, fontSize: 14, marginBottom: 12 }}>
                  <option value="">Categoria</option>
                  {visibleChecklistGroups.map((group) => (
                    <option key={group.value} value={group.value}>{group.label}</option>
                  ))}
                </select>
                <input placeholder="Item..." value={formData.item || ""} onChange={e => setFormData({ ...formData, item: e.target.value })}
                  style={{ width: "100%", padding: "12px", borderRadius: 10, border: "1px solid rgba(255,255,255,0.1)", background: "rgba(255,255,255,0.05)", color: C.white, fontSize: 14, marginBottom: 16 }} />
                <button onClick={criarChecklist} style={{ width: "100%", padding: "12px", borderRadius: 10, border: "none", background: C.aqua, color: C.white, fontWeight: 700, fontSize: 14, cursor: "pointer" }}>Adicionar</button>
              </Modal>
            )}
          </div>
        );

      case "tripulacao":
        return (
          <div className="bordo-page-body">
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Tripulação</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{tripulacao.length} membros</div>
            </div>
            <div className="bordo-list-grid">
            {tripulacao.map(m => (
              <div key={m.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 14, marginBottom: 10 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 10 }}>
                  <span style={{ fontSize: 28 }}>{m.avatar || "👤"}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{m.nome}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{m.cargo}</div>
                  </div>
                  <StatusBadge status={m.status} />
                </div>
                <div style={{ display: "flex", gap: 12, fontSize: 11, color: "rgba(255,255,255,0.5)" }}>
                  <span>📄 Hab.: {m.habilitacao || "—"}</span>
                  <span>📜 Cert.: {m.certificado || "—"}</span>
                </div>
              </div>
            ))}
            </div>
          </div>
        );

      case "estoque":
        return (
          <div className="bordo-page-body">
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Estoque</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{estoque.length} itens</div>
            </div>
            <div className="bordo-list-grid">
            {estoque.map(item => {
              const baixo = item.quantidade < item.minimo;
              return (
                <div key={item.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 14, marginBottom: 8, borderLeft: `3px solid ${baixo ? C.rust : C.green}` }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 700, color: C.white }}>{item.nome}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{item.categoria}</div>
                    </div>
                    <div style={{ textAlign: "right" }}>
                      <div style={{ fontSize: 16, fontWeight: 800, color: baixo ? C.rust : C.aqua }}>{item.quantidade}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.3)" }}>{item.unidade}</div>
                    </div>
                  </div>
                  <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 4, height: 4, marginTop: 4 }}>
                    <div style={{ width: `${Math.min(100, (item.quantidade / item.minimo) * 100)}%`, height: "100%", borderRadius: 4, background: baixo ? C.rust : C.aqua }} />
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        );

      case "ordens":
        const openOrders = sortOrdersForWork(ordens.filter((os) => !isClosedOrder(os)));
        const todoOrders = openOrders.filter((os) => os.status !== "em_andamento");
        const doingOrders = openOrders.filter((os) => os.status === "em_andamento");
        const doneOrders = ordens.filter((os) => os.status === "concluida");
        const visibleOrders = orderView === "concluidas"
          ? doneOrders
          : orderView === "andamento"
            ? doingOrders
            : todoOrders;
        return (
          <div className="bordo-page-body">
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Minhas OS</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{openOrders.length} OS para executar</div>
              <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 4 }}>
                O gestor deixa a OS no seu nome e acompanha checklist, fotos e observacoes em tempo real.
              </div>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 14 }}>
              <MiniMetric label="A fazer" value={todoOrders.length} color={C.aqua} />
              <MiniMetric label="Andamento" value={doingOrders.length} color={C.gold} />
              <MiniMetric label="Finalizadas" value={doneOrders.length} color={C.green} />
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8, marginBottom: 14 }}>
              {[
                ["afazer", "A fazer"],
                ["andamento", "Em andamento"],
                ["concluidas", "Concluidas"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setOrderView(value)}
                  style={orderView === value ? primaryButton : ghostButton}
                >
                  {label}
                </button>
              ))}
            </div>
            {orderMessage && <div style={{ color: C.rust, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700, marginBottom: 12 }}>{orderMessage}</div>}
            {photoPanel && (
              <PhotoPanel
                panel={photoPanel}
                form={photoForm}
                message={photoMessage}
                saving={photoSaving}
                onClose={closePhotoPanel}
                onSubmit={savePhoto}
                onFile={updatePhotoFile}
                onChange={(field, value) => setPhotoForm((current) => ({ ...current, [field]: value }))}
              />
            )}
            {ordens.length === 0 && (
              <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 18, textAlign: "center", color: "rgba(255,255,255,0.48)", fontSize: 13, lineHeight: 1.5 }}>
                Nenhum servico atribuido para voce agora. Quando o gestor colocar seu nome como responsavel ou auxiliar, a OS aparece aqui.
              </div>
            )}
            {ordens.length > 0 && visibleOrders.length === 0 && (
              <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 16, padding: 18, textAlign: "center", color: "rgba(255,255,255,0.48)", fontSize: 13, lineHeight: 1.5 }}>
                Nada nesta lista agora.
              </div>
            )}
            <div className="bordo-list-grid">
            {visibleOrders.map(os => {
              const tasks = os.itens || [];
              const progress = orderProgress(os);
              const latestExecution = (os.execucoes || [])[0];
              const due = dateKey(os.previsao);
              const late = due && due < todayKey() && !isClosedOrder(os);
              return (
                <div key={os.id} style={{ background: "rgba(255,255,255,0.05)", border: `1px solid ${late ? "rgba(239,68,68,0.35)" : "rgba(255,255,255,0.07)"}`, borderRadius: 14, padding: 14, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{os.codigo}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{os.embarcacao} · {os.cliente || "Sem cliente"}</div>
                      {os.local && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 3 }}>Local: {os.local}</div>}
                    </div>
                    <StatusBadge status={os.status} />
                  </div>
                  <p style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", marginBottom: 8, lineHeight: 1.4 }}>{os.descricao || "Sem descricao."}</p>
                  <div style={{ display: "grid", gridTemplateColumns: os.status === "aguardando" ? "1fr 1fr" : "1fr", gap: 8, marginBottom: 10 }}>
                    {os.status === "aguardando" && (
                      <button type="button" onClick={() => updateOrderStatus(os.id, "em_andamento")} style={primaryButton}>
                        Iniciar servico
                      </button>
                    )}
                    {!isClosedOrder(os) && (
                      <button type="button" onClick={() => finishOrder(os)} style={ghostButton}>
                        Concluir OS
                      </button>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    <span style={tagStyle}>{os.tipo || "Servico"}</span>
                    <span style={{ ...tagStyle, color: os.prioridade === "urgente" ? C.gold : "rgba(255,255,255,0.5)" }}>{os.prioridade || "normal"}</span>
                    <span style={{ ...tagStyle, color: late ? C.rust : "rgba(255,255,255,0.5)" }}>Prazo: {due || "sem data"}</span>
                    <span style={tagStyle}>{progress.done}/{progress.total} tarefas</span>
                  </div>

                  <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.58)", fontSize: 11, fontWeight: 800, marginBottom: 8 }}>
                      <span>Checklist do servico</span>
                      <span>{progress.percent}%</span>
                    </div>
                    <div style={{ background: "rgba(255,255,255,0.10)", borderRadius: 99, height: 6, marginBottom: 8 }}>
                      <div style={{ width: `${progress.percent}%`, height: "100%", borderRadius: 99, background: C.aqua }} />
                    </div>
                    {tasks.length === 0 && <div style={{ color: "rgba(255,255,255,0.35)", fontSize: 12 }}>Esta OS ainda nao tem checklist.</div>}
                    {tasks.map((item) => (
                      <button key={item.id} type="button" onClick={() => toggleOrderTask(os.id, item.id)} style={{
                        display: "flex", alignItems: "center", gap: 8, width: "100%",
                        background: "transparent", border: "none", padding: "7px 0", textAlign: "left", cursor: "pointer",
                        color: Number(item.done) ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.76)",
                        textDecoration: Number(item.done) ? "line-through" : "none",
                      }}>
                        <span style={{
                          width: 19, height: 19, borderRadius: 6, flexShrink: 0,
                          border: `2px solid ${Number(item.done) ? C.green : "rgba(255,255,255,0.20)"}`,
                          background: Number(item.done) ? C.green : "transparent",
                          color: C.white, fontSize: 10, display: "grid", placeItems: "center",
                        }}>{Number(item.done) ? "✓" : ""}</span>
                        <span style={{ fontSize: 12 }}>{item.tarefa}</span>
                      </button>
                    ))}
                  </div>

                  <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
                    <label style={fieldStyle}>
                      Observacao do servico
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {["Faltou material", "Aguardando peca", "Cliente ausente"].map((text) => (
                          <button
                            key={text}
                            type="button"
                            onClick={() => setExecutionNotes((current) => ({ ...current, [os.id]: text }))}
                            style={{ ...ghostButton, padding: "6px 8px", fontSize: 10 }}
                          >
                            {text}
                          </button>
                        ))}
                      </div>
                      <textarea
                        value={executionNotes[os.id] || ""}
                        onChange={(event) => setExecutionNotes((current) => ({ ...current, [os.id]: event.target.value }))}
                        placeholder="Ex.: limpeza do conves finalizada, falta produto X..."
                        style={{ ...inputStyle, minHeight: 74, resize: "vertical" }}
                      />
                    </label>
                    <button type="button" onClick={() => registerExecution(os.id)} style={{ ...primaryButton, width: "100%", marginTop: 8 }}>
                      Registrar observacao
                    </button>
                    {latestExecution && (
                      <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, lineHeight: 1.4, marginTop: 8 }}>
                        Ultimo registro: {latestExecution.autor} - {latestExecution.descricao}
                      </div>
                    )}
                  </div>

                  <button type="button" onClick={() => openPhotoPanel(os)} style={{ marginTop: 10, width: "100%", border: "1px solid rgba(255,255,255,0.12)", borderRadius: 10, background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.72)", padding: "9px 12px", fontWeight: 700, cursor: "pointer" }}>
                    Fotos ({Number(os.fotos || 0)})
                  </button>
                </div>
              );
            })}
            </div>
          </div>
        );

      case "fotos":
        const photoItems = isMarinharia ? limpezas : ordens;
        return (
          <div className="bordo-page-body">
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: 11, color: C.aqua, fontWeight: 700, letterSpacing: 2, textTransform: "uppercase" }}>Evidencias</div>
              <div style={{ fontSize: 18, fontWeight: 800, color: C.white, fontFamily: fonts.display }}>{isMarinharia ? "Galeria por limpeza" : "Galeria por OS"}</div>
            </div>
            {photoPanel && (
              <PhotoPanel
                panel={photoPanel}
                form={photoForm}
                message={photoMessage}
                saving={photoSaving}
                onClose={closePhotoPanel}
                onSubmit={savePhoto}
                onFile={updatePhotoFile}
                onChange={(field, value) => setPhotoForm((current) => ({ ...current, [field]: value }))}
              />
            )}
            <div className="bordo-list-grid">
              {photoItems.length === 0 && <div style={{ textAlign: "center", color: "rgba(255,255,255,0.25)", padding: 40 }}>{isMarinharia ? "Nenhuma limpeza para fotografar ainda" : "Nenhuma OS para fotografar ainda"}</div>}
              {photoItems.map((os) => (
                <button key={os.id} type="button" onClick={() => openPhotoPanel(os, isMarinharia ? "limpeza" : "ordem")} style={{ textAlign: "left", background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 14, marginBottom: 10, cursor: "pointer" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 800, color: C.white }}>{os.codigo}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", marginTop: 3 }}>{os.embarcacao}</div>
                    </div>
                    <span style={{ fontSize: 12, fontWeight: 800, color: C.aqua }}>{Number(os.fotos || 0)} foto(s)</span>
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.54)", marginTop: 8 }}>{os.descricao || os.observacao || "Sem observacao"}</div>
                </button>
              ))}
            </div>
          </div>
        );

      default:
        return <div style={{ padding: 20, color: C.white }}>Selecione uma aba</div>;
    }
  };

  return (
    <div className="bordo-app-screen" style={{ minHeight: "100vh", background: C.ocean, paddingBottom: 80, maxWidth: 480, margin: "0 auto", position: "relative" }}>
      <UserBar />
      {renderTab()}

      <AppNav tabs={tabs} activeTab={tab} onTabChange={setTab} />
    </div>
  );
}

const photoCategories = [
  ["geral", "Geral"],
  ["antes", "Antes"],
  ["durante", "Durante"],
  ["depois", "Depois"],
  ["documento", "Documento"],
];

const checklistGroups = [
  {
    value: "Seguranca",
    label: "Segurança e salvatagem",
    desc: "Antes de qualquer serviço ou saída: itens obrigatórios, acesso e validade.",
  },
  {
    value: "Pre-servico",
    label: "Pré-serviço",
    desc: "Confere escopo, local, ferramentas e proteção da área.",
  },
  {
    value: "Motor e eletrica",
    label: "Motor e elétrica",
    desc: "Inspeção visual rápida para evitar dano, risco e retrabalho.",
  },
  {
    value: "Limpeza e acabamento",
    label: "Limpeza e acabamento",
    desc: "Produtos, drenos e acabamento final sem mancha ou resíduo.",
  },
  {
    value: "Evidencias",
    label: "Evidências",
    desc: "Fotos e observações que protegem a equipe e informam o gestor.",
  },
  {
    value: "Encerramento",
    label: "Encerramento",
    desc: "Área limpa, pendências claras e gestor avisado quando necessário.",
  },
];

const marinhariaChecklistGroups = [
  {
    value: "Limpeza externa",
    label: "Limpeza externa",
    desc: "Casco, convés, inox, vidros e áreas expostas prontos para uso.",
  },
  {
    value: "Limpeza interna",
    label: "Limpeza interna",
    desc: "Cabine, banheiro, geladeira, estofados e lixo conferidos.",
  },
  {
    value: "Funcionalidades",
    label: "Funcionalidades em dia",
    desc: "Conferências rápidas que evitam o patrão encontrar problema simples.",
  },
  {
    value: "Pronto para o patrao",
    label: "Pronto para o patrão",
    desc: "Última passada antes da chegada: cheiro, organização, cabos e defensas.",
  },
  {
    value: "Saida de barco",
    label: "Checklist de saída",
    desc: "Itens essenciais antes de soltar a embarcação.",
  },
  {
    value: "Evidencias",
    label: "Fotos e evidências",
    desc: "Registro do antes, depois, pendências e avarias.",
  },
];

const limpezaChecklistItems = [
  ["Limpeza externa", "Casco lavado e sem marcas aparentes de sal ou sujeira"],
  ["Limpeza externa", "Convés limpo, seco e sem produto escorregadio"],
  ["Limpeza externa", "Inox, guarda-mancebo e ferragens limpos"],
  ["Limpeza externa", "Vidros e acrílicos limpos sem marcas fortes"],
  ["Limpeza interna", "Cabine aspirada e superfícies limpas"],
  ["Limpeza interna", "Banheiro limpo, seco e sem odor"],
  ["Limpeza interna", "Geladeira, armários e lixeira conferidos"],
  ["Limpeza interna", "Estofados e áreas de descanso organizados"],
  ["Pronto para o patrao", "Cabos, defensas e passarela em ordem"],
  ["Pronto para o patrao", "Cheiro, umidade e visual geral conferidos"],
  ["Evidencias", "Foto final da embarcação pronta anexada"],
];

const saidaChecklistItems = [
  ["Saida de barco", "Combustível e água conferidos para a saída"],
  ["Saida de barco", "Cabos, defensas e âncora prontos para manobra"],
  ["Saida de barco", "Documentos, chave e autorização conferidos"],
  ["Seguranca", "Coletes e itens de salvatagem acessíveis"],
  ["Seguranca", "Extintores e sinalizadores dentro da validade"],
  ["Funcionalidades", "Baterias, chave geral e painel ligados sem alerta"],
  ["Funcionalidades", "Luzes, bomba de porão e buzina testadas"],
  ["Funcionalidades", "Motor ligado e sem vazamento, fumaça ou alarme aparente"],
  ["Evidencias", "Pendência encontrada registrada com foto ou observação"],
];

const standardChecklistTemplates = [
  {
    nome: "Modelo operacional",
    desc: "Itens gerais de serviço, segurança, evidências e encerramento.",
    itens: [
      ["Pre-servico", "OS lida: embarcacao, local, escopo e prioridade conferidos"],
      ["Pre-servico", "Ferramentas, EPIs e material principal separados"],
      ["Evidencias", "Foto antes do servico anexada quando fizer sentido"],
      ["Encerramento", "Checklist da OS concluido ou pendencias explicadas"],
    ],
  },
];

const marinhariaChecklistTemplates = [
  {
    nome: "Modelo de limpeza",
    desc: "Checklist completo para entregar a embarcação limpa e organizada.",
    itens: limpezaChecklistItems,
  },
  {
    nome: "Modelo de saída",
    desc: "Conferência rápida antes de soltar o barco.",
    itens: saidaChecklistItems,
  },
];

function MiniMetric({ label, value, color, compact = false }) {
  return (
    <div style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: compact ? 10 : 12 }}>
      <div style={{ color, fontSize: compact ? 9 : 10, fontWeight: 900, letterSpacing: 1.1, textTransform: "uppercase" }}>{label}</div>
      <div style={{ color: C.white, fontSize: compact ? 19 : 22, fontWeight: 900, marginTop: 4 }}>{value}</div>
    </div>
  );
}

function PhotoPanel({ panel, form, message, saving, onClose, onSubmit, onFile, onChange }) {
  return (
    <section style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 14, padding: 14, marginBottom: 14, display: "grid", gap: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div>
          <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Fotos da {panel.item.codigo}</div>
          <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>{panel.fotos.length} foto(s) cadastrada(s)</div>
        </div>
        <button type="button" onClick={onClose} style={ghostButton}>Fechar</button>
      </div>

      {message && <div style={{ color: /sucesso|pronta|compactando/i.test(message) ? C.green : C.rust, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700 }}>{message}</div>}

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 10 }}>
        <div style={fieldStyle}>
          Foto
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label style={{ ...primaryButton, textAlign: "center", cursor: "pointer" }}>
              Tirar foto
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={(event) => {
                  onFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
                style={{ display: "none" }}
              />
            </label>
            <label style={{ ...ghostButton, textAlign: "center", cursor: "pointer" }}>
              Escolher arquivo
              <input
                type="file"
                accept="image/*"
                onChange={(event) => {
                  onFile(event.target.files?.[0]);
                  event.target.value = "";
                }}
                style={{ display: "none" }}
              />
            </label>
          </div>
        </div>
        <label style={fieldStyle}>
          Tipo de foto
          <select value={form.categoria} onChange={(event) => onChange("categoria", event.target.value)} style={inputStyle}>
            {photoCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label style={fieldStyle}>
          Descricao curta
          <input value={form.legenda} onChange={(event) => onChange("legenda", event.target.value)} style={inputStyle} placeholder="Ex.: casco antes da lavagem" />
        </label>
        {form.url && <img src={form.url} alt="Preview da foto" style={{ width: 140, height: 100, objectFit: "cover", borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)" }} />}
        <button type="submit" disabled={saving} style={primaryButton}>{saving ? "Salvando..." : "Salvar foto"}</button>
      </form>

      {panel.fotos.length === 0 && <div style={{ textAlign: "center", color: "rgba(255,255,255,0.25)", padding: 20 }}>{panel.tipo === "limpeza" ? "Nenhuma foto anexada nesta limpeza" : "Nenhuma foto anexada nesta OS"}</div>}
      {panel.fotos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 10 }}>
          {panel.fotos.map((foto) => (
            <div key={foto.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 8 }}>
              <img src={foto.url} alt={foto.legenda || "Foto da OS"} style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 10 }} />
              <div style={{ fontSize: 10, color: C.aqua, fontWeight: 800, textTransform: "uppercase", marginTop: 8 }}>{foto.categoria || "geral"}</div>
              {foto.legenda && <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 11, marginTop: 5 }}>{foto.legenda}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const inputStyle = {
  width: "100%",
  border: "1px solid rgba(255,255,255,0.12)",
  background: "rgba(255,255,255,0.08)",
  color: C.white,
  borderRadius: 10,
  padding: "10px 11px",
  outline: "none",
  fontFamily: fonts.body,
};

const fieldStyle = {
  display: "grid",
  gap: 6,
  color: "rgba(255,255,255,0.58)",
  fontSize: 12,
  fontWeight: 700,
};

const tagStyle = {
  fontSize: 10,
  background: "rgba(255,255,255,0.08)",
  borderRadius: 5,
  padding: "2px 7px",
  color: "rgba(255,255,255,0.5)",
};

const primaryButton = {
  border: "none",
  borderRadius: 10,
  background: C.aqua,
  color: C.white,
  padding: "10px 14px",
  fontWeight: 700,
  cursor: "pointer",
};

const ghostButton = {
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 10,
  background: "rgba(255,255,255,0.05)",
  color: "rgba(255,255,255,0.72)",
  padding: "9px 12px",
  fontWeight: 700,
  cursor: "pointer",
};
