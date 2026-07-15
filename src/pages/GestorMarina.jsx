import React, { useState, useEffect } from "react";
import { C, fonts } from "../styles/theme.js";
import { api } from "../services/api.js";
import StatusBadge from "../components/StatusBadge.jsx";
import Header from "../components/Header.jsx";
import AppNav from "../components/AppNav.jsx";
import { compressImageFile } from "../utils/photos.js";

const emptyOrder = {
  modelo: "",
  cliente_id: "",
  embarcacao_id: "",
  embarcacao: "",
  cliente: "",
  tipo: "Servico",
  prioridade: "normal",
  status: "aguardando",
  descricao: "",
  responsavel_id: "",
  responsavel: "",
  auxiliares: [],
  local: "",
  previsao: "",
  observacao: "",
  tarefas: "",
};

const emptyClient = {
  nome: "",
  documento: "",
  telefone: "",
  email: "",
  observacao: "",
};

const emptyBoat = {
  cliente_id: "",
  nome: "",
  tipo: "",
  marca: "",
  modelo: "",
  tamanho: "",
  registro: "",
  proxima_manutencao: "",
  validade_documento: "",
  observacao: "",
};

const emptyTeamMember = {
  nome: "",
  funcao: "Marinharia",
  cargo: "Marinharia",
  telefone: "",
  disponibilidade: "disponivel",
  habilitacao: "",
  certificado: "",
  observacao: "",
};

const emptyInvite = {
  nome: "",
  email: "",
  cargo: "",
  perfil: "marinheiro",
  papel: "membro",
};

const statusOptions = [
  ["todos", "Todos"],
  ["aguardando", "Aguardando"],
  ["em_andamento", "Em andamento"],
  ["concluida", "Concluida"],
  ["cancelada", "Cancelada"],
];

const priorityOptions = [
  ["baixa", "Baixa"],
  ["media", "Media"],
  ["normal", "Normal"],
  ["alta", "Alta"],
  ["urgente", "Urgente"],
];

const functionOptions = [
  "Limpeza",
  "Marinharia",
  "Marinheiro",
  "Mecanico",
  "Eletrica",
  "Fibra",
  "Pintura",
  "Polimento",
  "Coordenacao",
];

const availabilityOptions = [
  ["disponivel", "Disponivel"],
  ["ocupado", "Ocupado"],
  ["folga", "Folga"],
  ["indisponivel", "Indisponivel"],
];

const workerProfileLabels = {
  marinheiro: "Marinheiro / tripulacao",
  marinharia: "Marinharia / limpeza",
  tecnico: "Tecnico de manutencao",
};

const profileFromTeamFunction = (value = "") => {
  const normalized = value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (["mecanico", "eletrica", "tecnico", "manutencao"].some((term) => normalized.includes(term))) return "tecnico";
  if (["limpeza", "marinharia", "fibra", "pintura", "polimento"].some((term) => normalized.includes(term))) return "marinharia";
  return "marinheiro";
};

const photoCategories = [
  ["geral", "Geral"],
  ["antes", "Antes"],
  ["durante", "Durante"],
  ["depois", "Depois"],
  ["documento", "Documento"],
];

const budgetStatusOptions = [
  ["rascunho", "Rascunho"],
  ["enviado", "Enviado"],
  ["aprovado", "Aprovado"],
  ["recusado", "Recusado"],
];

const budgetItemTypes = [
  ["servico", "Servico"],
  ["material", "Material usado"],
  ["hora", "Horas trabalhadas"],
  ["mao_obra", "Mao de obra"],
  ["outro", "Outro"],
];

function dateKey(value) {
  return String(value || "").slice(0, 10);
}

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function daysBetween(start, end) {
  if (!start || !end) return null;
  const startDate = new Date(`${start}T00:00:00`);
  const endDate = new Date(`${end}T00:00:00`);
  return Math.round((endDate - startDate) / 86400000);
}

function money(value) {
  return Number(value || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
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

function orderPriorityWeight(value) {
  return { urgente: 0, alta: 1, normal: 2, media: 3, baixa: 4 }[value] ?? 3;
}

function sortOrdersForManager(items) {
  const statusWeight = { em_andamento: 0, aguardando: 1, concluida: 8, cancelada: 9 };
  return [...items].sort((a, b) => {
    const aDue = dateKey(a.previsao) || "9999-99-99";
    const bDue = dateKey(b.previsao) || "9999-99-99";
    return [
      statusWeight[a.status] ?? 5,
      orderPriorityWeight(a.prioridade),
      aDue,
      a.codigo || "",
    ].join("|").localeCompare([
      statusWeight[b.status] ?? 5,
      orderPriorityWeight(b.prioridade),
      bDue,
      b.codigo || "",
    ].join("|"));
  });
}

export default function GestorMarina({ profile, onLogout, onCompany, onPlatformAdmin }) {
  const [tab, setTab] = useState("dashboard");

  // Dados da API
  const [dashboard, setDashboard] = useState(null);
  const [ordens, setOrdens] = useState([]);
  const [limpezas, setLimpezas] = useState([]);
  const [equipe, setEquipe] = useState([]);
  const [bercos, setBercos] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [embarcacoes, setEmbarcacoes] = useState([]);
  const [agenda, setAgenda] = useState([]);
  const [modelosOS, setModelosOS] = useState([]);
  const [alertasOperacao, setAlertasOperacao] = useState([]);
  const [auditoria, setAuditoria] = useState([]);
  const [errosMonitoramento, setErrosMonitoramento] = useState([]);
  const [produtividade, setProdutividade] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [orderForm, setOrderForm] = useState(emptyOrder);
  const [showOrderForm, setShowOrderForm] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState(null);
  const [savingOrder, setSavingOrder] = useState(false);
  const [orderMessage, setOrderMessage] = useState("");
  const [orderFilter, setOrderFilter] = useState("todos");
  const [orderSection, setOrderSection] = useState("ativas");
  const [expandedOrders, setExpandedOrders] = useState({});
  const [orderSearch, setOrderSearch] = useState("");
  const [newTask, setNewTask] = useState({});
  const [executionDraft, setExecutionDraft] = useState({});
  const [budgetDraft, setBudgetDraft] = useState({});
  const [budgetMessage, setBudgetMessage] = useState({});
  const [clientForm, setClientForm] = useState(emptyClient);
  const [boatForm, setBoatForm] = useState(emptyBoat);
  const [teamForm, setTeamForm] = useState(emptyTeamMember);
  const [inviteForm, setInviteForm] = useState(emptyInvite);
  const [editingClientId, setEditingClientId] = useState(null);
  const [editingBoatId, setEditingBoatId] = useState(null);
  const [editingTeamId, setEditingTeamId] = useState(null);
  const [showClientForm, setShowClientForm] = useState(false);
  const [showBoatForm, setShowBoatForm] = useState(false);
  const [clientMessage, setClientMessage] = useState("");
  const [clientSearch, setClientSearch] = useState("");
  const [boatMessage, setBoatMessage] = useState("");
  const [boatSearch, setBoatSearch] = useState("");
  const [activeBoatCleaningId, setActiveBoatCleaningId] = useState(null);
  const [boatCleaningDraft, setBoatCleaningDraft] = useState({});
  const [teamMessage, setTeamMessage] = useState("");
  const [teamSearch, setTeamSearch] = useState("");
  const [teamAvailability, setTeamAvailability] = useState("todos");
  const [lastInviteLink, setLastInviteLink] = useState("");
  const [savingInvite, setSavingInvite] = useState(false);
  const [showTeamInvite, setShowTeamInvite] = useState(false);
  const [showTeamForm, setShowTeamForm] = useState(false);
  const [agendaResponsavel, setAgendaResponsavel] = useState("todos");
  const [agendaSearch, setAgendaSearch] = useState("");
  const [clientHistory, setClientHistory] = useState(null);
  const [boatHistory, setBoatHistory] = useState(null);
  const [historyLoading, setHistoryLoading] = useState("");
  const [photoPanel, setPhotoPanel] = useState(null);
  const [photoForm, setPhotoForm] = useState({ url: "", legenda: "", categoria: "geral" });
  const [photoMessage, setPhotoMessage] = useState("");
  const [photoSaving, setPhotoSaving] = useState(false);
  const [qrPanel, setQrPanel] = useState(null);
  const [reportPanel, setReportPanel] = useState(null);
  const [reportMessage, setReportMessage] = useState("");
  const [reportAcceptName, setReportAcceptName] = useState("");
  const [notificationDraft, setNotificationDraft] = useState({ canal: "app", titulo: "", corpo: "", destinatario: "" });
  const [operationMessage, setOperationMessage] = useState("");
  const [operationSearch, setOperationSearch] = useState("");
  const [operationView, setOperationView] = useState("modelos");
  const [berthSearch, setBerthSearch] = useState("");
  const [berthStatus, setBerthStatus] = useState("todos");
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const tabs = [
    { id: "dashboard", icon: "📊", label: "Painel" },
    { id: "limpeza", icon: "🧽", label: "Limpeza" },
    { id: "ordens", icon: "🔧", label: "Serviços" },
    { id: "embarcacoes", icon: "🛥️", label: "Barcos" },
    { id: "agenda", icon: "📅", label: "Agenda" },
    { id: "clientes", icon: "🧾", label: "Clientes" },
    { id: "equipe", icon: "👥", label: "Equipe" },
    { id: "operacao", icon: "🧭", label: "Controle" },
    { id: "bercos", icon: "⚓", label: "Berços" },
  ];

  const managerName = profile.user?.name || profile.company?.name || "Gestor";
  const responsibleOptions = [
    { value: `gestor:${profile.userId || "atual"}`, label: `${managerName} - Gestor`, name: managerName, memberId: "" },
    ...equipe.map((member) => ({
      value: String(member.id),
      label: `${member.nome} - ${member.funcao || member.cargo || "Equipe"}`,
      name: member.nome || "",
      memberId: member.id,
    })),
  ];
  const selectedResponsibleValue = orderForm.responsavel_id
    ? String(orderForm.responsavel_id)
    : orderForm.responsavel === managerName
      ? `gestor:${profile.userId || "atual"}`
      : "";

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError("");
      try {
        const [dash, ord, limp, trip, ber, cli, emb, agd, modelos, alertas, logs, erros, prod] = await Promise.all([
          api.dashboard.dados(),
          api.ordens.listar(),
          api.limpezas.listar(),
          api.tripulacao.listar(),
          api.bercos.listar(),
          api.clientes.listar(),
          api.embarcacoes.listar(),
          api.agenda.listar(),
          api.ordens.modelos(),
          api.embarcacoes.alertas(),
          api.auditoria.listar(),
          api.monitoramento.erros(),
          api.dashboard.produtividade(),
        ]);
        setDashboard(dash);
        setOrdens(ord);
        setLimpezas(limp);
        setEquipe(trip);
        setBercos(ber);
        setClientes(cli);
        setEmbarcacoes(emb);
        setAgenda(agd);
        setModelosOS(modelos);
        setAlertasOperacao(alertas);
        setAuditoria(logs);
        setErrosMonitoramento(erros);
        setProdutividade(prod);
      } catch (err) {
        console.error("Erro ao carregar dashboard:", err);
        setError(err.message || "Nao foi possivel carregar o painel");
      }
      setLoading(false);
    }
    loadData();
  }, []);

  const filteredOrders = ordens.filter((os) => {
    const matchesStatus = orderFilter === "todos" || os.status === orderFilter;
    const text = `${os.codigo} ${os.embarcacao} ${os.cliente} ${os.local} ${os.responsavel} ${os.descricao}`.toLowerCase();
    return matchesStatus && text.includes(orderSearch.trim().toLowerCase());
  });

  const refreshAgenda = async () => {
    setAgenda(await api.agenda.listar());
  };

  const openPhotoPanel = async (tipo, item) => {
    setPhotoMessage("");
    setPhotoForm({ url: "", legenda: "", categoria: "geral" });
    try {
      const fotos = tipo === "ordem"
        ? await api.ordens.fotos(item.id)
        : tipo === "limpeza"
          ? await api.limpezas.fotos(item.id)
          : await api.embarcacoes.fotos(item.id);
      setPhotoPanel({ tipo, item, fotos });
    } catch (err) {
      setPhotoMessage(err.message || "Nao foi possivel carregar as fotos");
    }
  };

  const closePhotoPanel = () => {
    setPhotoPanel(null);
    setPhotoForm({ url: "", legenda: "", categoria: "geral" });
    setPhotoMessage("");
  };

  const openReportPanel = async (os) => {
    setReportMessage("");
    setReportAcceptName(os.cliente || "");
    try {
      const relatorio = await api.ordens.relatorio(os.id);
      setReportPanel(relatorio);
    } catch (err) {
      setReportMessage(err.message || "Nao foi possivel carregar o relatorio.");
    }
  };

  const closeReportPanel = () => {
    setReportPanel(null);
    setReportMessage("");
    setReportAcceptName("");
  };

  const acceptReport = async () => {
    if (!reportPanel?.ordem) return;
    try {
      const relatorio = await api.ordens.aceitarRelatorio(reportPanel.ordem.id, {
        aceito: true,
        aceito_por: reportAcceptName,
      });
      setReportPanel(relatorio);
      setOrdens((current) => current.map((os) => (
        os.id === relatorio.ordem.id ? relatorio.ordem : os
      )));
      setReportMessage("Aceite registrado com sucesso.");
    } catch (err) {
      setReportMessage(err.message || "Nao foi possivel registrar o aceite.");
    }
  };

  const printReport = () => {
    window.print();
  };

  const shareReport = () => {
    if (!reportPanel?.ordem) return;
    const ordem = reportPanel.ordem;
    const empresaNome = reportPanel.empresa?.nome || profile?.company?.name || "";
    const total = reportPanel.orcamento ? money(reportPanel.orcamento.total) : "";
    const tarefas = reportPanel.tarefas || [];
    const feitas = tarefas.filter((item) => Number(item.done)).length;
    const texto = [
      `BORDO - Relatorio da ${ordem.codigo}`,
      empresaNome ? `Empresa: ${empresaNome}` : "",
      `Embarcacao/servico: ${ordem.embarcacao}`,
      ordem.cliente ? `Cliente: ${ordem.cliente}` : "",
      ordem.local ? `Local: ${ordem.local}` : "",
      `Status: ${ordem.status}`,
      `Checklist: ${feitas}/${tarefas.length} tarefa(s) concluidas`,
      total ? `Total: ${total}` : "",
      "Acesse o BORDO para ver fotos e detalhes:",
      window.location.href,
    ].filter(Boolean).join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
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
      const saved = photoPanel.tipo === "ordem"
        ? await api.ordens.adicionarFoto(photoPanel.item.id, photoForm)
        : photoPanel.tipo === "limpeza"
          ? await api.limpezas.adicionarFoto(photoPanel.item.id, photoForm)
          : await api.embarcacoes.adicionarFoto(photoPanel.item.id, photoForm);
      setPhotoPanel((current) => ({ ...current, fotos: [saved, ...current.fotos] }));
      setPhotoForm({ url: "", legenda: "", categoria: "geral" });
      setPhotoMessage("Foto salva com sucesso.");
      if (photoPanel.tipo === "ordem") {
        setOrdens((current) => current.map((os) => (
          os.id === photoPanel.item.id ? { ...os, fotos: Number(os.fotos || 0) + 1 } : os
        )));
      } else if (photoPanel.tipo === "limpeza") {
        setLimpezas((current) => current.map((limpeza) => (
          limpeza.id === photoPanel.item.id ? { ...limpeza, fotos: Number(limpeza.fotos || 0) + 1 } : limpeza
        )));
      }
    } catch (err) {
      setPhotoMessage(err.message || "Nao foi possivel salvar a foto");
    } finally {
      setPhotoSaving(false);
    }
  };

  const toggleLimpezaItem = async (limpezaId, itemId) => {
    try {
      const updated = await api.limpezas.toggleItem(limpezaId, itemId);
      setLimpezas((current) => current.map((limpeza) => (
        limpeza.id === limpezaId ? updated : limpeza
      )));
    } catch (err) {
      setOperationMessage(err.message || "Nao foi possivel atualizar o checklist da limpeza.");
    }
  };

  const updateLimpezaStatus = async (limpezaId, status) => {
    try {
      const updated = await api.limpezas.atualizarStatus(limpezaId, status);
      setLimpezas((current) => current.map((limpeza) => (
        limpeza.id === limpezaId ? updated : limpeza
      )));
      setOperationMessage(status === "concluida" ? "Limpeza marcada como pronta." : "Limpeza iniciada.");
    } catch (err) {
      setOperationMessage(err.message || "Nao foi possivel atualizar a limpeza.");
    }
  };

  const criarLimpezaParaBarco = async (embarcacao) => {
    const draft = boatCleaningDraft[embarcacao.id] || {};
    setBoatMessage("");
    try {
      const created = await api.limpezas.criar({
        embarcacao_id: embarcacao.id,
        responsavel: managerName,
        previsao: todayKey(),
        observacao: draft.observacao || "",
      });
      setLimpezas((current) => [created, ...current]);
      setBoatCleaningDraft((current) => ({ ...current, [embarcacao.id]: { observacao: "" } }));
      setBoatMessage("Limpeza criada e vinculada ao barco.");
    } catch (err) {
      setBoatMessage(err.message || "Nao foi possivel criar a limpeza para este barco.");
    }
  };

  const updateOrderForm = (field, value) => {
    setOrderForm((current) => ({ ...current, [field]: value }));
    setOrderMessage("");
  };

  const selectOrderClient = (id) => {
    const cliente = clientes.find((item) => String(item.id) === String(id));
    setOrderForm((current) => ({
      ...current,
      cliente_id: id,
      cliente: cliente?.nome || current.cliente,
    }));
    setOrderMessage("");
  };

  const selectOrderBoat = (id) => {
    const embarcacao = embarcacoes.find((item) => String(item.id) === String(id));
    const cliente = embarcacao?.cliente_id
      ? clientes.find((item) => String(item.id) === String(embarcacao.cliente_id))
      : null;
    setOrderForm((current) => ({
      ...current,
      embarcacao_id: id,
      embarcacao: embarcacao?.nome || "",
      cliente_id: id ? (cliente?.id || embarcacao?.cliente_id || "") : "",
      cliente: id ? (cliente?.nome || embarcacao?.cliente_nome || "") : "",
    }));
    setOrderMessage("");
  };

  const selectOrderResponsible = (id) => {
    const option = responsibleOptions.find((item) => item.value === id);
    setOrderForm((current) => ({
      ...current,
      responsavel_id: option?.memberId || "",
      responsavel: id ? (option?.name || current.responsavel) : "",
    }));
    setOrderMessage("");
  };

  const selectOrderModel = (id) => {
    const modelo = modelosOS.find((item) => item.id === id);
    setOrderForm((current) => ({
      ...current,
      modelo: id,
      tipo: modelo?.tipo || current.tipo,
      tarefas: current.tarefas || (modelo?.tarefas || []).join("\n"),
    }));
    setOrderMessage("");
  };

  const toggleOrderAuxiliar = (id) => {
    setOrderForm((current) => {
      const value = Number(id);
      const currentIds = current.auxiliares || [];
      return {
        ...current,
        auxiliares: currentIds.includes(value)
          ? currentIds.filter((item) => item !== value)
          : [...currentIds, value],
      };
    });
    setOrderMessage("");
  };

  const startNewOrder = () => {
    setOrderForm(emptyOrder);
    setEditingOrderId(null);
    setShowOrderForm(true);
    setOrderMessage("");
    setTimeout(() => document.querySelector("[data-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const startOrderForClient = (cliente) => {
    setOrderForm({
      ...emptyOrder,
      cliente_id: cliente.id,
      cliente: cliente.nome || "",
    });
    setEditingOrderId(null);
    setShowOrderForm(true);
    setOrderMessage("");
    setTab("ordens");
    setTimeout(() => document.querySelector("[data-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const startOrderForBoat = (embarcacao) => {
    const cliente = embarcacao.cliente_id
      ? clientes.find((item) => String(item.id) === String(embarcacao.cliente_id))
      : null;
    setOrderForm({
      ...emptyOrder,
      cliente_id: cliente?.id || embarcacao.cliente_id || "",
      cliente: cliente?.nome || embarcacao.cliente_nome || "",
      embarcacao_id: embarcacao.id,
      embarcacao: embarcacao.nome || "",
      local: embarcacao.local || "",
    });
    setEditingOrderId(null);
    setShowOrderForm(true);
    setOrderMessage("");
    setTab("ordens");
    setTimeout(() => document.querySelector("[data-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const startOrderForTeamMember = (member) => {
    setOrderForm({
      ...emptyOrder,
      responsavel_id: member.id,
      responsavel: member.nome || "",
      observacao: `OS deixada para ${member.nome || "funcionario"} dar continuidade no local.`,
    });
    setEditingOrderId(null);
    setShowOrderForm(true);
    setOrderMessage(`OS preparada para ${member.nome || "funcionario"}. Complete barco, prazo e checklist.`);
    setTab("ordens");
    setTimeout(() => document.querySelector("[data-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const startOrderFromModel = (modelo) => {
    setOrderForm({
      ...emptyOrder,
      modelo: modelo.id,
      tipo: modelo.tipo || emptyOrder.tipo,
      tarefas: (modelo.tarefas || []).join("\n"),
    });
    setEditingOrderId(null);
    setShowOrderForm(true);
    setOrderMessage("");
    setTab("ordens");
    setTimeout(() => document.querySelector("[data-order-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  };

  const startEditOrder = (order) => {
    setOrderForm({
      modelo: "",
      cliente_id: order.cliente_id || "",
      embarcacao_id: order.embarcacao_id || "",
      embarcacao: order.embarcacao || "",
      cliente: order.cliente || "",
      tipo: order.tipo || "Servico",
      prioridade: order.prioridade || "normal",
      status: order.status || "aguardando",
      descricao: order.descricao || "",
      responsavel_id: order.responsavel_id || "",
      responsavel: order.responsavel || "",
      auxiliares: (order.auxiliares || []).map((item) => Number(item.membro_id)),
      local: order.local || "",
      previsao: order.previsao || "",
      observacao: order.observacao || "",
      tarefas: "",
    });
    setEditingOrderId(order.id);
    setShowOrderForm(true);
    setTab("ordens");
    setOrderMessage("");
  };

  const closeOrderForm = () => {
    setShowOrderForm(false);
    setEditingOrderId(null);
    setOrderForm(emptyOrder);
  };

  const saveOrder = async (event) => {
    event.preventDefault();
    setSavingOrder(true);
    setOrderMessage("");
    try {
      const saved = editingOrderId
        ? await api.ordens.editar(editingOrderId, orderForm)
        : await api.ordens.criar(orderForm);
      setOrdens((current) => {
        const exists = current.some((item) => item.id === saved.id);
        return exists
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...current];
      });
      setOrderMessage(editingOrderId ? "OS atualizada com sucesso." : "OS criada com sucesso.");
      await refreshAgenda();
      closeOrderForm();
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel salvar a OS");
    } finally {
      setSavingOrder(false);
    }
  };

  const updateOrderStatus = async (orderId, status) => {
    try {
      const updated = await api.ordens.atualizarStatus(orderId, status);
      setOrdens((current) => current.map((item) => (item.id === orderId ? updated : item)));
      await refreshAgenda();
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel alterar o status");
    }
  };

  const addOrderTask = async (orderId) => {
    const tarefa = String(newTask[orderId] || "").trim();
    if (!tarefa) return;
    try {
      const updated = await api.ordens.criarTarefa(orderId, tarefa);
      setOrdens((current) => current.map((item) => (item.id === orderId ? updated : item)));
      setNewTask((current) => ({ ...current, [orderId]: "" }));
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel adicionar a tarefa");
    }
  };

  const toggleOrderTask = async (orderId, taskId) => {
    try {
      const updated = await api.ordens.toggleTarefa(orderId, taskId);
      setOrdens((current) => current.map((item) => (item.id === orderId ? updated : item)));
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel atualizar a tarefa");
    }
  };

  const updateExecutionDraft = (orderId, field, value) => {
    setExecutionDraft((current) => ({
      ...current,
      [orderId]: {
        membro_id: "",
        descricao: "",
        ...(current[orderId] || {}),
        [field]: value,
      },
    }));
  };

  const saveExecution = async (orderId) => {
    const draft = executionDraft[orderId] || {};
    const descricao = String(draft.descricao || "").trim();
    if (!descricao) {
      setOrderMessage("Descreva o que foi feito antes de registrar.");
      return;
    }
    try {
      const saved = await api.ordens.registrarExecucao(orderId, {
        membro_id: draft.membro_id,
        descricao,
      });
      setOrdens((current) => current.map((item) => (
        item.id === orderId
          ? { ...item, execucoes: [saved, ...(item.execucoes || [])] }
          : item
      )));
      setExecutionDraft((current) => ({ ...current, [orderId]: { membro_id: "", descricao: "" } }));
      setOrderMessage("Execucao registrada com sucesso.");
    } catch (err) {
      setOrderMessage(err.message || "Nao foi possivel registrar a execucao");
    }
  };

  const updateBudgetDraft = (orderId, field, value) => {
    setBudgetDraft((current) => ({
      ...current,
      [orderId]: {
        tipo: "servico",
        descricao: "",
        funcao: "",
        quantidade: 1,
        unidade: "un",
        valor_unitario: "",
        desconto: "",
        acrescimo: "",
        aprovado_por: "",
        ...(current[orderId] || {}),
        [field]: value,
      },
    }));
    setBudgetMessage((current) => ({ ...current, [orderId]: "" }));
  };

  const updateOrderBudgetState = (orderId, orcamento) => {
    setOrdens((current) => current.map((item) => (
      item.id === orderId ? { ...item, orcamento } : item
    )));
  };

  const saveBudgetItem = async (orderId) => {
    const draft = budgetDraft[orderId] || {};
    if (!String(draft.descricao || "").trim()) {
      setBudgetMessage((current) => ({ ...current, [orderId]: "Informe a descricao do item." }));
      return;
    }
    try {
      const orcamento = await api.ordens.adicionarItemOrcamento(orderId, {
        tipo: draft.tipo || "servico",
        descricao: draft.descricao,
        funcao: draft.funcao,
        quantidade: draft.quantidade,
        unidade: draft.unidade,
        valor_unitario: draft.valor_unitario,
      });
      updateOrderBudgetState(orderId, orcamento);
      setBudgetDraft((current) => ({
        ...current,
        [orderId]: { ...(current[orderId] || {}), tipo: "servico", descricao: "", funcao: "", quantidade: 1, unidade: "un", valor_unitario: "" },
      }));
      setBudgetMessage((current) => ({ ...current, [orderId]: "Item adicionado ao orcamento." }));
    } catch (err) {
      setBudgetMessage((current) => ({ ...current, [orderId]: err.message || "Nao foi possivel salvar o item." }));
    }
  };

  const saveBudgetAdjustments = async (orderId, status = null) => {
    const draft = budgetDraft[orderId] || {};
    const order = ordens.find((item) => item.id === orderId);
    try {
      const orcamento = await api.ordens.atualizarOrcamento(orderId, {
        status: status || order?.orcamento?.status || "rascunho",
        desconto: draft.desconto !== "" && draft.desconto != null ? draft.desconto : order?.orcamento?.desconto,
        acrescimo: draft.acrescimo !== "" && draft.acrescimo != null ? draft.acrescimo : order?.orcamento?.acrescimo,
      });
      updateOrderBudgetState(orderId, orcamento);
      setBudgetMessage((current) => ({ ...current, [orderId]: "Orcamento atualizado." }));
    } catch (err) {
      setBudgetMessage((current) => ({ ...current, [orderId]: err.message || "Nao foi possivel atualizar o orcamento." }));
    }
  };

  const removeBudgetItem = async (orderId, itemId) => {
    try {
      const orcamento = await api.ordens.removerItemOrcamento(orderId, itemId);
      updateOrderBudgetState(orderId, orcamento);
      setBudgetMessage((current) => ({ ...current, [orderId]: "Item removido." }));
    } catch (err) {
      setBudgetMessage((current) => ({ ...current, [orderId]: err.message || "Nao foi possivel remover o item." }));
    }
  };

  const approveBudget = async (orderId, aprovado) => {
    const draft = budgetDraft[orderId] || {};
    try {
      const orcamento = await api.ordens.aprovarOrcamento(orderId, {
        aprovado,
        aprovado_por: draft.aprovado_por,
      });
      updateOrderBudgetState(orderId, orcamento);
      setBudgetMessage((current) => ({ ...current, [orderId]: aprovado ? "Aprovacao registrada." : "Recusa registrada." }));
    } catch (err) {
      setBudgetMessage((current) => ({ ...current, [orderId]: err.message || "Nao foi possivel registrar a aprovacao." }));
    }
  };

  const updateClientForm = (field, value) => {
    setClientForm((current) => ({ ...current, [field]: value }));
    setClientMessage("");
  };

  const editClient = (cliente) => {
    setClientForm({
      nome: cliente.nome || "",
      documento: cliente.documento || "",
      telefone: cliente.telefone || "",
      email: cliente.email || "",
      observacao: cliente.observacao || "",
    });
    setEditingClientId(cliente.id);
    setShowClientForm(true);
    setClientMessage("");
    setTimeout(() => document.querySelector("[data-client-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const clearClientForm = () => {
    setClientForm(emptyClient);
    setEditingClientId(null);
    setShowClientForm(false);
  };

  const openNewClientForm = () => {
    setClientForm(emptyClient);
    setEditingClientId(null);
    setShowClientForm(true);
    setClientMessage("");
    setTimeout(() => document.querySelector("[data-client-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const saveClient = async (event) => {
    event.preventDefault();
    setClientMessage("");
    try {
      const saved = editingClientId
        ? await api.clientes.editar(editingClientId, clientForm)
        : await api.clientes.criar(clientForm);
      setClientes((current) => {
        const exists = current.some((item) => item.id === saved.id);
        const next = exists
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved];
        return next.sort((a, b) => a.nome.localeCompare(b.nome));
      });
      setClientMessage(editingClientId ? "Cliente atualizado com sucesso." : "Cliente cadastrado com sucesso.");
      clearClientForm();
    } catch (err) {
      setClientMessage(err.message || "Nao foi possivel salvar o cliente");
    }
  };

  const openClientHistory = async (cliente) => {
    setHistoryLoading(`cliente-${cliente.id}`);
    setClientMessage("");
    try {
      setClientHistory(await api.clientes.historico(cliente.id));
    } catch (err) {
      setClientMessage(err.message || "Nao foi possivel carregar o historico");
    } finally {
      setHistoryLoading("");
    }
  };

  const updateBoatForm = (field, value) => {
    setBoatForm((current) => ({ ...current, [field]: value }));
    setBoatMessage("");
  };

  const editBoat = (embarcacao) => {
    setBoatForm({
      cliente_id: embarcacao.cliente_id || "",
      nome: embarcacao.nome || "",
      tipo: embarcacao.tipo || "",
      marca: embarcacao.marca || "",
      modelo: embarcacao.modelo || "",
      tamanho: embarcacao.tamanho || "",
      registro: embarcacao.registro || "",
      proxima_manutencao: embarcacao.proxima_manutencao || "",
      validade_documento: embarcacao.validade_documento || "",
      observacao: embarcacao.observacao || "",
    });
    setEditingBoatId(embarcacao.id);
    setShowBoatForm(true);
    setBoatMessage("");
    setTimeout(() => document.querySelector("[data-boat-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const clearBoatForm = () => {
    setBoatForm(emptyBoat);
    setEditingBoatId(null);
    setShowBoatForm(false);
  };

  const openNewBoatForm = () => {
    setBoatForm(emptyBoat);
    setEditingBoatId(null);
    setShowBoatForm(true);
    setBoatMessage("");
    setTimeout(() => document.querySelector("[data-boat-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const openQrPanel = async (embarcacao) => {
    setBoatMessage("");
    try {
      setQrPanel(await api.embarcacoes.qrcode(embarcacao.id));
    } catch (err) {
      setBoatMessage(err.message || "Nao foi possivel gerar o QR Code");
    }
  };

  const saveOperationalNotification = async () => {
    if (!notificationDraft.titulo.trim()) {
      setOperationMessage("Informe o titulo da notificacao.");
      return;
    }
    try {
      await api.notificacoes.criar({
        tipo: notificationDraft.canal === "app" ? "info" : "externo",
        icone: notificationDraft.canal === "whatsapp" ? "W" : notificationDraft.canal === "email" ? "@" : "!",
        titulo: notificationDraft.titulo,
        corpo: notificationDraft.corpo,
        canal: notificationDraft.canal,
        destinatario: notificationDraft.destinatario,
        categoria: "operacao",
      });
      setNotificationDraft({ canal: "app", titulo: "", corpo: "", destinatario: "" });
      setOperationMessage("Notificacao registrada. Email/WhatsApp ficam pendentes ate integrar o provedor.");
    } catch (err) {
      setOperationMessage(err.message || "Nao foi possivel registrar a notificacao.");
    }
  };

  const saveBoat = async (event) => {
    event.preventDefault();
    setBoatMessage("");
    try {
      const saved = editingBoatId
        ? await api.embarcacoes.editar(editingBoatId, boatForm)
        : await api.embarcacoes.criar(boatForm);
      setEmbarcacoes((current) => {
        const exists = current.some((item) => item.id === saved.id);
        const next = exists
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved];
        return next.sort((a, b) => a.nome.localeCompare(b.nome));
      });
      setBoatMessage(editingBoatId ? "Embarcacao atualizada com sucesso." : "Embarcacao cadastrada com sucesso.");
      clearBoatForm();
    } catch (err) {
      setBoatMessage(err.message || "Nao foi possivel salvar a embarcacao");
    }
  };

  const openBoatHistory = async (embarcacao) => {
    setHistoryLoading(`embarcacao-${embarcacao.id}`);
    setBoatMessage("");
    try {
      setBoatHistory(await api.embarcacoes.historico(embarcacao.id));
    } catch (err) {
      setBoatMessage(err.message || "Nao foi possivel carregar o historico");
    } finally {
      setHistoryLoading("");
    }
  };

  const updateTeamForm = (field, value) => {
    setTeamForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "funcao" ? { cargo: value } : {}),
    }));
    setTeamMessage("");
  };

  const updateInviteForm = (field, value) => {
    setInviteForm((current) => ({
      ...current,
      [field]: value,
      ...(field === "perfil" ? {
        cargo: current.cargo || workerProfileLabels[value] || "",
      } : {}),
    }));
    setTeamMessage("");
    setLastInviteLink("");
  };

  const createTeamInvite = async (event) => {
    event.preventDefault();
    setSavingInvite(true);
    setTeamMessage("");
    setLastInviteLink("");
    try {
      const convite = await api.empresa.criarConvite(inviteForm);
      setLastInviteLink(convite.link);
      setInviteForm(emptyInvite);
      setTeamMessage("Link de funcionario gerado com sucesso.");
    } catch (err) {
      setTeamMessage(err.message || "Nao foi possivel gerar o link do funcionario");
    } finally {
      setSavingInvite(false);
    }
  };

  const copyInviteLink = async (link) => {
    try {
      await navigator.clipboard.writeText(link);
      setTeamMessage("Link copiado para enviar ao funcionario.");
    } catch {
      setTeamMessage("Nao consegui copiar automaticamente. Selecione o link e copie manualmente.");
    }
  };

  const shareInviteLink = (link) => {
    const text = [
      `Convite para entrar na equipe ${profile.company?.name || "BORDO"}`,
      "Crie sua senha pelo link abaixo para ver suas tarefas, registrar fotos e informar o que foi feito:",
      link,
    ].join("\n");
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  };

  const clearTeamForm = () => {
    setTeamForm(emptyTeamMember);
    setEditingTeamId(null);
    setShowTeamForm(false);
  };

  const openNewTeamForm = () => {
    setTeamForm(emptyTeamMember);
    setEditingTeamId(null);
    setShowTeamInvite(false);
    setShowTeamForm(true);
    setTimeout(() => document.querySelector("[data-team-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const toggleTeamInvite = () => {
    setShowTeamForm(false);
    setShowTeamInvite((value) => !value);
  };

  const changeTab = (nextTab) => {
    if (nextTab !== "clientes") {
      setShowClientForm(false);
    }
    if (nextTab !== "embarcacoes") {
      setShowBoatForm(false);
    }
    if (nextTab !== "equipe") {
      setShowTeamForm(false);
      setShowTeamInvite(false);
    }
    setTab(nextTab);
  };

  const editTeamMember = (member) => {
    setTeamForm({
      nome: member.nome || "",
      funcao: member.funcao || member.cargo || "Marinharia",
      cargo: member.cargo || member.funcao || "Marinharia",
      telefone: member.telefone || "",
      disponibilidade: member.disponibilidade || "disponivel",
      habilitacao: member.habilitacao || "",
      certificado: member.certificado || "",
      observacao: member.observacao || "",
    });
    setEditingTeamId(member.id);
    setShowTeamInvite(false);
    setShowTeamForm(true);
    setTeamMessage("");
    setTimeout(() => document.querySelector("[data-team-form]")?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
  };

  const saveTeamMember = async (event) => {
    event.preventDefault();
    setTeamMessage("");
    setLastInviteLink("");
    const isEditing = Boolean(editingTeamId);
    try {
      const saved = isEditing
        ? await api.tripulacao.editar(editingTeamId, teamForm)
        : await api.tripulacao.criar(teamForm);
      setEquipe((current) => {
        const exists = current.some((item) => item.id === saved.id);
        const next = exists
          ? current.map((item) => (item.id === saved.id ? saved : item))
          : [...current, saved];
        return next.sort((a, b) => a.nome.localeCompare(b.nome));
      });
      if (!isEditing) {
        try {
          const perfil = profileFromTeamFunction(saved.funcao || saved.cargo);
          const convite = await api.empresa.criarConvite({
            nome: saved.nome || teamForm.nome,
            email: "",
            cargo: saved.cargo || saved.funcao || teamForm.cargo || teamForm.funcao,
            perfil,
            papel: "membro",
          });
          setLastInviteLink(convite.link);
          setShowTeamInvite(false);
          setTeamMessage("Prestador cadastrado e link de acesso gerado com sucesso.");
        } catch (inviteErr) {
          setTeamMessage(inviteErr.message || "Prestador cadastrado, mas nao foi possivel gerar o link de acesso agora.");
        }
      } else {
        setTeamMessage("Prestador atualizado com sucesso.");
      }
      clearTeamForm();
    } catch (err) {
      setTeamMessage(err.message || "Nao foi possivel salvar o prestador");
    }
  };

  const renderTab = () => {
    if (loading) return <div style={{ padding: 40, textAlign: "center", color: "rgba(255,255,255,0.3)" }}>Carregando...</div>;
    if (error) return <StateMessage title="Nao foi possivel carregar o painel" body={error} />;

    switch (tab) {
      case "dashboard":
        if (!dashboard) return <StateMessage title="Painel vazio" body="Ainda nao existem dados suficientes para montar o dashboard." />;
        return (
          <div className="bordo-page-body">
            <div className="bordo-card-grid">
              {[
                { label: "OS Ativas", value: dashboard.os.ativas, icon: "🔧", color: C.gold },
                { label: "Berços Ocupados", value: dashboard.bercos.ocupados + "/" + dashboard.bercos.total, icon: "⚓", color: C.aqua },
                { label: "Equipe", value: dashboard.equipe.total + " membros", icon: "👥", color: C.green },
                { label: "Estoque Baixo", value: dashboard.estoque.baixo + " itens", icon: "📦", color: C.rust },
              ].map(c => (
                <div key={c.label} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 14 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                    <span style={{ fontSize: 11, color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>{c.label}</span>
                    <span style={{ fontSize: 16 }}>{c.icon}</span>
                  </div>
                  <div style={{ fontSize: 22, fontWeight: 800, color: c.color, fontFamily: fonts.display }}>{c.value}</div>
                </div>
              ))}
            </div>

            <section style={{ ...panelStyle, margin: "14px 0", display: "grid", gap: 12 }}>
              <div>
                <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Menu principal</div>
                <div style={{ color: C.white, fontFamily: fonts.display, fontSize: 18, fontWeight: 900, marginTop: 3 }}>O que voce quer abrir agora?</div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
                {[
                  { id: "limpeza", icon: "🧽", title: "Limpeza", desc: "Marinharia, checklist, fotos e historico por barco." },
                  { id: "ordens", icon: "🔧", title: "Serviços", desc: "OS, orçamento, tarefas e relatorio." },
                  { id: "embarcacoes", icon: "🛥️", title: "Barcos", desc: "Cadastro, documentos, fotos e historico." },
                  { id: "agenda", icon: "📅", title: "Agenda", desc: "Prazos, atrasos e equipe do dia." },
                  { id: "clientes", icon: "🧾", title: "Clientes", desc: "Base de clientes e historico." },
                  { id: "equipe", icon: "👥", title: "Equipe", desc: "Funcionarios, convites e acessos." },
                ].map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    style={{
                      textAlign: "left",
                      background: item.id === "limpeza" ? "rgba(35,210,226,0.12)" : "rgba(255,255,255,0.05)",
                      border: `1px solid ${item.id === "limpeza" ? "rgba(35,210,226,0.28)" : "rgba(255,255,255,0.08)"}`,
                      borderRadius: 14,
                      padding: 12,
                      cursor: "pointer",
                      minHeight: 104,
                    }}
                  >
                    <div style={{ fontSize: 22, marginBottom: 8 }}>{item.icon}</div>
                    <div style={{ color: C.white, fontSize: 13, fontWeight: 900 }}>{item.title}</div>
                    <div style={{ color: "rgba(255,255,255,0.44)", fontSize: 11, lineHeight: 1.35, marginTop: 4 }}>{item.desc}</div>
                  </button>
                ))}
              </div>
            </section>

            {dashboard.notificacoes.naoLidas > 0 && (
              <div style={{ background: "rgba(243,156,18,0.1)", border: "1px solid rgba(243,156,18,0.2)", borderRadius: 12, padding: "10px 14px", marginBottom: 16, fontSize: 13, color: C.gold, fontWeight: 600 }}>
                🔔 {dashboard.notificacoes.naoLidas} notificação(ns) não lida(s)
              </div>
            )}

            <div className="bordo-list-grid">
              {dashboard.ultimasOS.length === 0 && <StateMessage title="Nenhuma ordem recente" body="Quando uma OS for criada, ela aparece aqui." compact />}
              {dashboard.ultimasOS.length > 0 && (
              <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: C.white, marginBottom: 10 }}>📋 Últimas Ordens</div>
              {dashboard.ultimasOS.map(os => (
                <div key={os.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12, marginBottom: 8 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: C.white }}>{os.codigo}</span>
                    <StatusBadge status={os.status} />
                  </div>
                  <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{os.embarcacao} · {os.responsavel || "—"}</div>
                </div>
              ))}
              </div>
              )}
            </div>
          </div>
        );

      case "agenda": {
        const hoje = todayKey();
        const normalizedAgendaSearch = agendaSearch.trim().toLowerCase();
        const agendaPorResponsavel = agendaResponsavel === "todos"
          ? agenda
          : agenda.filter((os) => (
            String(os.responsavel_id || "") === String(agendaResponsavel)
            || (os.auxiliares || []).some((auxiliar) => String(auxiliar.membro_id) === String(agendaResponsavel))
          ));
        const agendaFiltrada = sortOrdersForManager(agendaPorResponsavel.filter((os) => {
          if (!normalizedAgendaSearch) return true;
          const text = `${os.codigo} ${os.embarcacao} ${os.cliente} ${os.local} ${os.responsavel} ${os.descricao} ${os.tipo}`.toLowerCase();
          return text.includes(normalizedAgendaSearch);
        }));
        const atrasadas = agendaFiltrada.filter((os) => dateKey(os.previsao) < hoje && !isClosedOrder(os));
        const hojeAgenda = agendaFiltrada.filter((os) => dateKey(os.previsao) === hoje && !isClosedOrder(os));
        const proximas = agendaFiltrada.filter((os) => dateKey(os.previsao) > hoje && !isClosedOrder(os));
        const concluidas = agendaFiltrada.filter((os) => isClosedOrder(os));
        const urgentes = agendaFiltrada.filter((os) => !isClosedOrder(os) && ["urgente", "alta"].includes(os.prioridade));
        const semResponsavel = agendaFiltrada.filter((os) => !isClosedOrder(os) && !os.responsavel && !os.responsavel_id);
        const workload = equipe
          .map((member) => ({
            member,
            count: agenda.filter((os) => !isClosedOrder(os) && (
              String(os.responsavel_id || "") === String(member.id)
              || (os.auxiliares || []).some((auxiliar) => String(auxiliar.membro_id) === String(member.id))
            )).length,
          }))
          .filter((item) => item.count > 0)
          .sort((a, b) => b.count - a.count)
          .slice(0, 4);

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Agenda operacional</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{agendaFiltrada.length} servicos com previsao</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Planeje por prazo, responsavel e urgencia sem perder o historico da OS.
                  </div>
                </div>
                <button type="button" onClick={startNewOrder} style={primarySmallButton}>+ Nova OS</button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Atrasadas" value={atrasadas.length} />
                <SmallStat label="Hoje" value={hojeAgenda.length} />
                <SmallStat label="Urgentes" value={urgentes.length} />
                <SmallStat label="Sem resp." value={semResponsavel.length} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label="Responsavel">
                  <select value={agendaResponsavel} onChange={(event) => setAgendaResponsavel(event.target.value)} style={inputStyle}>
                    <option value="todos">Todos os responsaveis</option>
                    {equipe.map((member) => <option key={member.id} value={member.id}>{member.nome} - {member.funcao || member.cargo}</option>)}
                  </select>
                </Field>
                <Field label="Buscar na agenda">
                  <input
                    value={agendaSearch}
                    onChange={(event) => setAgendaSearch(event.target.value)}
                    placeholder="OS, barco, cliente, local..."
                    style={inputStyle}
                  />
                </Field>
              </div>

              {workload.length > 0 && (
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {workload.map(({ member, count }) => (
                    <span key={member.id} style={tagStyle}>{member.nome}: {count}</span>
                  ))}
                </div>
              )}
            </section>

            <AgendaSection title="Atrasadas" items={atrasadas} empty="Nenhum servico atrasado." onEdit={startEditOrder} />
            <AgendaSection title="Hoje" items={hojeAgenda} empty="Nada previsto para hoje." onEdit={startEditOrder} />
            <AgendaSection title="Proximas" items={proximas} empty="Nenhum servico futuro com previsao." onEdit={startEditOrder} />
            <AgendaSection title="Concluidas" items={concluidas} empty="Nenhum servico previsto foi concluido ainda." muted onEdit={startEditOrder} />
          </div>
        );
      }

      case "operacao": {
        const normalizedOperationSearch = operationSearch.trim().toLowerCase();
        const matchesOperationSearch = (...parts) => {
          if (!normalizedOperationSearch) return true;
          return parts.filter(Boolean).join(" ").toLowerCase().includes(normalizedOperationSearch);
        };
        const visibleModels = modelosOS.filter((modelo) => matchesOperationSearch(modelo.label, modelo.tipo, ...(modelo.tarefas || [])));
        const visibleAlerts = alertasOperacao.filter((alerta) => matchesOperationSearch(alerta.titulo, alerta.embarcacao, alerta.tipo, alerta.status, alerta.data));
        const visibleErrors = errosMonitoramento.filter((erro) => matchesOperationSearch(erro.status, erro.method, erro.path, erro.mensagem, erro.request_id));
        const visibleAudit = auditoria.filter((log) => matchesOperationSearch(log.acao, log.entidade, log.resumo, log.usuario_nome));
        const criticalAlerts = alertasOperacao.filter((alerta) => alerta.status === "vencido" || alerta.status === "urgente").length;
        const recentErrors = errosMonitoramento.length;
        const recentAudit = auditoria.length;
        const operationViews = [
          ["modelos", "Modelos"],
          ["alertas", "Alertas"],
          ["comunicacao", "Comunicados"],
          ["sistema", "Sistema"],
        ];

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Controle operacional</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>Modelos de OS, alertas e comunicados</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Padronize servicos, acompanhe vencimentos importantes e registre avisos para a equipe.
                  </div>
                </div>
                <button type="button" onClick={startNewOrder} style={primarySmallButton}>+ Nova OS</button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Modelos" value={modelosOS.length} />
                <SmallStat label="Alertas" value={criticalAlerts} />
                <SmallStat label="Canais" value={3} />
                <SmallStat label="Sistema" value={recentErrors + recentAudit} />
              </div>

              <input
                value={operationSearch}
                onChange={(event) => setOperationSearch(event.target.value)}
                placeholder="Buscar modelo, alerta, comunicado ou sistema..."
                style={inputStyle}
              />

              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {operationViews.map(([value, label]) => {
                  const active = operationView === value;
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setOperationView(value)}
                      style={{
                        ...ghostButton,
                        flex: "0 0 auto",
                        borderColor: active ? C.aqua : "rgba(255,255,255,0.12)",
                        background: active ? "rgba(35,210,226,0.16)" : ghostButton.background,
                        color: active ? C.white : ghostButton.color,
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </section>

            {operationMessage && <InlineMessage tone={operationMessage.includes("Nao") || operationMessage.includes("Informe") ? "error" : "success"}>{operationMessage}</InlineMessage>}

            {operationView === "modelos" && (
              <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <div>
                    <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Modelos de OS e checklist</div>
                    <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                      Abra servicos padronizados com tarefas pre-preenchidas.
                    </div>
                  </div>
                  </div>
                {visibleModels.length === 0 && <StateMessage title="Nenhum modelo encontrado" body="Ajuste a busca para encontrar modelos de OS." compact />}
                <div className="bordo-list-grid">
                  {visibleModels.map((modelo) => (
                    <div key={modelo.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                        <div>
                          <div style={{ color: C.white, fontWeight: 800, fontSize: 13 }}>{modelo.label}</div>
                          <div style={{ color: "rgba(255,255,255,0.38)", fontSize: 11, marginTop: 3 }}>{modelo.tipo || "Servico"} · {(modelo.tarefas || []).length} tarefa(s)</div>
                        </div>
                        <button type="button" onClick={() => startOrderFromModel(modelo)} style={ghostButton}>Usar</button>
                      </div>
                      <div style={{ display: "grid", gap: 5, marginTop: 8 }}>
                        {(modelo.tarefas || []).slice(0, 6).map((tarefa) => <span key={tarefa} style={{ color: "rgba(255,255,255,0.58)", fontSize: 11 }}>- {tarefa}</span>)}
                        {(modelo.tarefas || []).length > 6 && <span style={tagStyle}>+{modelo.tarefas.length - 6} tarefa(s)</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {operationView === "alertas" && (
              <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16 }}>
                <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Alertas preventivos</div>
                {visibleAlerts.length === 0 && <StateMessage title="Sem alertas preventivos" body="Datas de manutencao e documentos dentro da margem ou fora da busca." compact />}
                {visibleAlerts.map((alerta) => (
                  <div key={`${alerta.embarcacao_id}-${alerta.tipo}`} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12, borderLeft: `3px solid ${alerta.status === "vencido" ? C.rust : alerta.status === "urgente" ? C.gold : C.aqua}` }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                      <div>
                        <div style={{ color: C.white, fontWeight: 800, fontSize: 13 }}>{alerta.titulo} · {alerta.embarcacao}</div>
                        <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, marginTop: 4 }}>
                          {alerta.data} · {alerta.dias < 0 ? `${Math.abs(alerta.dias)} dia(s) vencido` : `vence em ${alerta.dias} dia(s)`}
                        </div>
                      </div>
                      <span style={{ ...tagStyle, color: alerta.status === "vencido" ? C.rust : alerta.status === "urgente" ? C.gold : C.aqua }}>{alerta.status}</span>
                    </div>
                  </div>
                ))}
              </section>
            )}

            {operationView === "comunicacao" && (
              <section style={{ ...panelStyle, display: "grid", gap: 10, marginBottom: 16 }}>
                <div>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Comunicados operacionais</div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    Registre avisos para app, email ou WhatsApp conforme o canal operacional.
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 8 }}>
                  <select value={notificationDraft.canal} onChange={(event) => setNotificationDraft((current) => ({ ...current, canal: event.target.value }))} style={inputStyle}>
                    <option value="app">App</option>
                    <option value="email">Email</option>
                    <option value="whatsapp">WhatsApp</option>
                  </select>
                  <input value={notificationDraft.destinatario} onChange={(event) => setNotificationDraft((current) => ({ ...current, destinatario: event.target.value }))} placeholder="Destino" style={inputStyle} />
                </div>
                <input value={notificationDraft.titulo} onChange={(event) => setNotificationDraft((current) => ({ ...current, titulo: event.target.value }))} placeholder="Titulo" style={inputStyle} />
                <textarea value={notificationDraft.corpo} onChange={(event) => setNotificationDraft((current) => ({ ...current, corpo: event.target.value }))} placeholder="Mensagem" style={{ ...inputStyle, minHeight: 72, resize: "vertical" }} />
                <button type="button" onClick={saveOperationalNotification} style={primarySmallButton}>Registrar comunicado</button>
              </section>
            )}

            {operationView === "sistema" && (
              <>
                <section style={{ ...panelStyle, display: "grid", gap: 10, marginBottom: 16 }}>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Erros monitorados</div>
                  {visibleErrors.length === 0 && <StateMessage title="Sem erros recentes" body="Falhas capturadas pela API aparecem aqui." compact />}
                  {visibleErrors.slice(0, 10).map((erro) => (
                    <div key={erro.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, borderLeft: `3px solid ${C.rust}` }}>
                      <div style={{ color: C.white, fontSize: 12, fontWeight: 800 }}>{erro.status || 500} · {erro.method} {erro.path}</div>
                      <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, marginTop: 3 }}>{erro.mensagem}</div>
                      <div style={{ color: "rgba(255,255,255,0.32)", fontSize: 10, marginTop: 4 }}>ID {erro.request_id || "-"} · {String(erro.criado_em || "").slice(0, 16).replace("T", " ")}</div>
                    </div>
                  ))}
                </section>

                <section style={{ ...panelStyle, display: "grid", gap: 10 }}>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Auditoria recente</div>
                  {visibleAudit.length === 0 && <StateMessage title="Sem auditoria ainda" body="Alteracoes importantes aparecem aqui." compact />}
                  {visibleAudit.slice(0, 20).map((log) => (
                    <div key={log.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10 }}>
                      <div style={{ color: C.white, fontSize: 12, fontWeight: 800 }}>{log.acao} · {log.entidade}</div>
                      <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, marginTop: 3 }}>{log.resumo}</div>
                      <div style={{ color: "rgba(255,255,255,0.32)", fontSize: 10, marginTop: 4 }}>{log.usuario_nome || "Sistema"} · {String(log.criado_em || "").slice(0, 16).replace("T", " ")}</div>
                    </div>
                  ))}
                </section>
              </>
            )}
          </div>
        );
      }

      case "clientes": {
        const normalizedClientSearch = clientSearch.trim().toLowerCase();
        const clientsWithStats = clientes.map((cliente) => {
          const boats = embarcacoes.filter((embarcacao) => String(embarcacao.cliente_id) === String(cliente.id));
          const clientOrders = ordens.filter((os) => String(os.cliente_id) === String(cliente.id) || os.cliente === cliente.nome);
          const openClientOrders = clientOrders.filter((os) => !isClosedOrder(os));
          const complete = Boolean(cliente.telefone && cliente.email && cliente.documento);
          return { cliente, boats, clientOrders, openClientOrders, complete };
        });
        const visibleClients = clientsWithStats.filter(({ cliente, boats }) => {
          if (!normalizedClientSearch) return true;
          const text = `${cliente.nome} ${cliente.telefone} ${cliente.email} ${cliente.documento} ${boats.map((boat) => boat.nome).join(" ")}`.toLowerCase();
          return text.includes(normalizedClientSearch);
        });
        const clientsWithBoats = clientsWithStats.filter((item) => item.boats.length > 0).length;
        const clientsWithOpenOrders = clientsWithStats.filter((item) => item.openClientOrders.length > 0).length;
        const incompleteClients = clientsWithStats.filter((item) => !item.complete).length;

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Base de clientes</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{visibleClients.length} de {clientes.length} clientes</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Cadastre, encontre historico e abra OS sem redigitar dados.
                  </div>
                </div>
                <button type="button" onClick={openNewClientForm} style={primarySmallButton}>+ Cliente</button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Total" value={clientes.length} />
                <SmallStat label="Com barcos" value={clientsWithBoats} />
                <SmallStat label="Com OS" value={clientsWithOpenOrders} />
                <SmallStat label="Incompletos" value={incompleteClients} />
              </div>

              <input
                placeholder="Buscar por nome, telefone, email, documento ou barco..."
                value={clientSearch}
                onChange={(event) => setClientSearch(event.target.value)}
                style={inputStyle}
              />
            </section>

            {clientMessage && <InlineMessage tone={clientMessage.includes("sucesso") ? "success" : "error"}>{clientMessage}</InlineMessage>}

            {showClientForm && (
            <form data-client-form onSubmit={saveClient} style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16, borderColor: editingClientId ? "rgba(247,181,80,0.35)" : panelStyle.borderColor }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>
                    {editingClientId ? "Editar cliente" : "Novo cliente"}
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    Base comercial para OS, embarcacoes e historico.
                  </div>
                </div>
                <button type="button" onClick={clearClientForm} style={ghostButton}>Cancelar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label="Nome">
                  <input required value={clientForm.nome} onChange={(event) => updateClientForm("nome", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Telefone">
                  <input value={clientForm.telefone} onChange={(event) => updateClientForm("telefone", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Email">
                  <input type="email" value={clientForm.email} onChange={(event) => updateClientForm("email", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Documento">
                  <input value={clientForm.documento} onChange={(event) => updateClientForm("documento", event.target.value)} style={inputStyle} />
                </Field>
              </div>
              <Field label="Observacao">
                <textarea value={clientForm.observacao} onChange={(event) => updateClientForm("observacao", event.target.value)} style={{ ...inputStyle, minHeight: 72, resize: "vertical" }} />
              </Field>
              <button type="submit" style={primarySmallButton}>{editingClientId ? "Salvar cliente" : "Cadastrar cliente"}</button>
            </form>
            )}

            {clientHistory && (
              <HistoryPanel
                title={`Historico de ${clientHistory.cliente.nome}`}
                subtitle={`${clientHistory.embarcacoes.length} embarcacao(oes) vinculada(s)`}
                ordens={clientHistory.ordens}
                onClose={() => setClientHistory(null)}
              />
            )}

            <div className="bordo-list-grid">
              {visibleClients.length === 0 && <StateMessage title="Nenhum cliente encontrado" body="Cadastre o primeiro cliente ou ajuste a busca." compact />}
              {visibleClients.map(({ cliente, boats, clientOrders, openClientOrders, complete }) => (
                <div key={cliente.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 14, padding: 14, marginBottom: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{cliente.nome}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{cliente.telefone || "Sem telefone"} · {cliente.email || "sem email"}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                        <span style={tagStyle}>{boats.length} barco(s)</span>
                        <span style={tagStyle}>{clientOrders.length} OS</span>
                        <span style={{ ...tagStyle, color: openClientOrders.length ? C.gold : C.green }}>{openClientOrders.length} aberta(s)</span>
                        <span style={{ ...tagStyle, color: complete ? C.green : C.rust }}>{complete ? "Cadastro ok" : "Completar dados"}</span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <button type="button" onClick={() => openClientHistory(cliente)} style={ghostButton}>
                        {historyLoading === `cliente-${cliente.id}` ? "Abrindo..." : "Historico"}
                      </button>
                      <button type="button" onClick={() => startOrderForClient(cliente)} style={ghostButton}>Nova OS</button>
                      <button type="button" onClick={() => editClient(cliente)} style={ghostButton}>Editar</button>
                    </div>
                  </div>
                  {boats.length > 0 && (
                    <div style={{ marginTop: 10, display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {boats.slice(0, 4).map((boat) => <span key={boat.id} style={tagStyle}>{boat.nome}</span>)}
                      {boats.length > 4 && <span style={tagStyle}>+{boats.length - 4}</span>}
                    </div>
                  )}
                  {cliente.observacao && <p style={{ fontSize: 12, color: "rgba(255,255,255,0.55)", margin: "10px 0 0" }}>{cliente.observacao}</p>}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "embarcacoes": {
        const today = todayKey();
        const normalizedBoatSearch = boatSearch.trim().toLowerCase();
        const boatsWithStats = embarcacoes.map((embarcacao) => {
          const boatOrders = ordens.filter((os) => String(os.embarcacao_id) === String(embarcacao.id) || os.embarcacao === embarcacao.nome);
          const openBoatOrders = boatOrders.filter((os) => !isClosedOrder(os));
          const maintenance = dateKey(embarcacao.proxima_manutencao);
          const documentDue = dateKey(embarcacao.validade_documento);
          const maintenanceOverdue = maintenance && maintenance < today;
          const documentOverdue = documentDue && documentDue < today;
          const hasAlert = maintenanceOverdue || documentOverdue;
          const complete = Boolean(embarcacao.cliente_id && embarcacao.tipo && embarcacao.tamanho && embarcacao.registro);
          return { embarcacao, boatOrders, openBoatOrders, maintenance, documentDue, maintenanceOverdue, documentOverdue, hasAlert, complete };
        });
        const visibleBoats = boatsWithStats.filter(({ embarcacao }) => {
          if (!normalizedBoatSearch) return true;
          const text = `${embarcacao.nome} ${embarcacao.cliente_nome} ${embarcacao.tipo} ${embarcacao.tamanho} ${embarcacao.marca} ${embarcacao.modelo} ${embarcacao.registro}`.toLowerCase();
          return text.includes(normalizedBoatSearch);
        });
        const linkedBoats = boatsWithStats.filter((item) => item.embarcacao.cliente_id).length;
        const boatsWithOpenOrders = boatsWithStats.filter((item) => item.openBoatOrders.length > 0).length;
        const boatsWithAlerts = boatsWithStats.filter((item) => item.hasAlert).length;
        const incompleteBoats = boatsWithStats.filter((item) => !item.complete).length;

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Frota e embarcacoes</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{visibleBoats.length} de {embarcacoes.length} barcos</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Consulte cliente, manutencao, documentos, historico, fotos e QR.
                  </div>
                </div>
                <button type="button" onClick={openNewBoatForm} style={primarySmallButton}>+ Barco</button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Vinculados" value={linkedBoats} />
                <SmallStat label="Com OS" value={boatsWithOpenOrders} />
                <SmallStat label="Alertas" value={boatsWithAlerts} />
                <SmallStat label="Incompletos" value={incompleteBoats} />
              </div>

              <input
                placeholder="Buscar por barco, cliente, tipo, marca, modelo ou registro..."
                value={boatSearch}
                onChange={(event) => setBoatSearch(event.target.value)}
                style={inputStyle}
              />
            </section>

            {boatMessage && <InlineMessage tone={boatMessage.includes("sucesso") ? "success" : "error"}>{boatMessage}</InlineMessage>}

            {showBoatForm && (
            <form data-boat-form onSubmit={saveBoat} style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16, borderColor: editingBoatId ? "rgba(247,181,80,0.35)" : panelStyle.borderColor }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>
                    {editingBoatId ? "Editar embarcacao" : "Nova embarcacao"}
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    Vincule o barco ao cliente para abrir OS com poucos cliques.
                  </div>
                </div>
                <button type="button" onClick={clearBoatForm} style={ghostButton}>Cancelar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label="Nome da embarcacao">
                  <input required value={boatForm.nome} onChange={(event) => updateBoatForm("nome", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Cliente">
                  <select value={boatForm.cliente_id} onChange={(event) => updateBoatForm("cliente_id", event.target.value)} style={inputStyle}>
                    <option value="">Sem cliente vinculado</option>
                    {clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>)}
                  </select>
                </Field>
                <Field label="Tipo">
                  <input value={boatForm.tipo} onChange={(event) => updateBoatForm("tipo", event.target.value)} style={inputStyle} placeholder="Lancha, veleiro..." />
                </Field>
                <Field label="Tamanho">
                  <input value={boatForm.tamanho} onChange={(event) => updateBoatForm("tamanho", event.target.value)} style={inputStyle} placeholder="32 pes" />
                </Field>
                <Field label="Marca">
                  <input value={boatForm.marca} onChange={(event) => updateBoatForm("marca", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Modelo">
                  <input value={boatForm.modelo} onChange={(event) => updateBoatForm("modelo", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Registro">
                  <input value={boatForm.registro} onChange={(event) => updateBoatForm("registro", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Proxima manutencao">
                  <input type="date" value={boatForm.proxima_manutencao} onChange={(event) => updateBoatForm("proxima_manutencao", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Validade documento">
                  <input type="date" value={boatForm.validade_documento} onChange={(event) => updateBoatForm("validade_documento", event.target.value)} style={inputStyle} />
                </Field>
              </div>
              <Field label="Observacao">
                <textarea value={boatForm.observacao} onChange={(event) => updateBoatForm("observacao", event.target.value)} style={{ ...inputStyle, minHeight: 72, resize: "vertical" }} />
              </Field>
              <button type="submit" style={primarySmallButton}>{editingBoatId ? "Salvar embarcacao" : "Cadastrar embarcacao"}</button>
            </form>
            )}

            {photoPanel?.tipo === "embarcacao" && (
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

            {qrPanel && (
              <section style={{ ...panelStyle, display: "grid", gap: 10, marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>QR Code da embarcacao</div>
                  <button type="button" onClick={() => setQrPanel(null)} style={ghostButton}>Fechar</button>
                </div>
                <div style={{ background: C.white, borderRadius: 10, padding: 12, width: 250, maxWidth: "100%" }} dangerouslySetInnerHTML={{ __html: qrPanel.svg }} />
                <input readOnly value={qrPanel.url} style={inputStyle} />
              </section>
            )}

            {boatHistory && (
              <HistoryPanel
                title={`Historico de ${boatHistory.embarcacao.nome}`}
                subtitle={boatHistory.embarcacao.cliente_nome || "Sem cliente vinculado"}
                ordens={boatHistory.ordens}
                limpezas={boatHistory.limpezas || []}
                onClose={() => setBoatHistory(null)}
              />
            )}

            <div className="bordo-list-grid">
              {visibleBoats.length === 0 && <StateMessage title="Nenhuma embarcacao encontrada" body="Cadastre barcos ou ajuste a busca." compact />}
              {visibleBoats.map(({ embarcacao, boatOrders, openBoatOrders, maintenance, documentDue, maintenanceOverdue, documentOverdue, hasAlert, complete }) => (
                (() => {
                  const boatCleanings = limpezas.filter((limpeza) => String(limpeza.embarcacao_id) === String(embarcacao.id) || limpeza.embarcacao === embarcacao.nome);
                  const activeCleaning = boatCleanings.find((limpeza) => !isClosedOrder(limpeza));
                  const lastCleaning = activeCleaning || boatCleanings[0];
                  const cleaningDraft = boatCleaningDraft[embarcacao.id] || { observacao: "" };
                  const showCleaningPanel = String(activeBoatCleaningId) === String(embarcacao.id);
                  return (
                <div key={embarcacao.id} style={{
                  background: "rgba(255,255,255,0.05)",
                  border: `1px solid ${hasAlert ? "rgba(192,57,43,0.42)" : "rgba(255,255,255,0.07)"}`,
                  borderRadius: 14,
                  padding: 14,
                  marginBottom: 10,
                }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{embarcacao.nome}</div>
                      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{embarcacao.cliente_nome || "Sem cliente"} · {embarcacao.tipo || "tipo livre"}</div>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                        <span style={tagStyle}>{boatOrders.length} OS</span>
                        <span style={tagStyle}>{boatCleanings.length} limpeza(s)</span>
                        <span style={{ ...tagStyle, color: openBoatOrders.length ? C.gold : C.green }}>{openBoatOrders.length} aberta(s)</span>
                        <span style={{ ...tagStyle, color: complete ? C.green : C.rust }}>{complete ? "Cadastro ok" : "Completar dados"}</span>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                      <button type="button" onClick={() => setActiveBoatCleaningId(showCleaningPanel ? null : embarcacao.id)} style={primarySmallButton}>Limpeza</button>
                      <button type="button" onClick={() => startOrderForBoat(embarcacao)} style={ghostButton}>Nova OS</button>
                      <button type="button" onClick={() => openPhotoPanel("embarcacao", embarcacao)} style={ghostButton}>Fotos</button>
                      <button type="button" onClick={() => openQrPanel(embarcacao)} style={ghostButton}>QR</button>
                      <button type="button" onClick={() => openBoatHistory(embarcacao)} style={ghostButton}>
                        {historyLoading === `embarcacao-${embarcacao.id}` ? "Abrindo..." : "Historico"}
                      </button>
                      <button type="button" onClick={() => editBoat(embarcacao)} style={ghostButton}>Editar</button>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                    {[embarcacao.tamanho, embarcacao.marca, embarcacao.modelo, embarcacao.registro].filter(Boolean).map((item) => (
                      <span key={item} style={{ fontSize: 10, background: "rgba(255,255,255,0.08)", borderRadius: 5, padding: "2px 7px", color: "rgba(255,255,255,0.5)" }}>{item}</span>
                    ))}
                    <span style={{ ...tagStyle, color: maintenanceOverdue ? C.rust : "rgba(255,255,255,0.5)" }}>Manut.: {maintenance || "sem data"}</span>
                    <span style={{ ...tagStyle, color: documentOverdue ? C.rust : "rgba(255,255,255,0.5)" }}>Doc.: {documentDue || "sem data"}</span>
                  </div>
                  {embarcacao.observacao && <p style={{ fontSize: 12, color: "rgba(255,255,255,0.55)", margin: "10px 0 0" }}>{embarcacao.observacao}</p>}
                  {showCleaningPanel && (
                    <div style={{ marginTop: 12, background: "rgba(35,210,226,0.07)", border: "1px solid rgba(35,210,226,0.16)", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
                      <div>
                        <div style={{ color: C.white, fontWeight: 900, fontSize: 13 }}>Limpeza deste barco</div>
                        <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 3 }}>
                          Registre limpeza, marque checklist, anexe fotos e salve no historico da embarcacao.
                        </div>
                      </div>

                      {!activeCleaning && (
                        <>
                          {lastCleaning && (
                            <div style={{ color: "rgba(255,255,255,0.52)", fontSize: 11, lineHeight: 1.4 }}>
                              Ultima limpeza: {dateKey(lastCleaning.concluido_em || lastCleaning.criado_em) || "sem data"} · {lastCleaning.responsavel || "sem responsavel"}
                            </div>
                          )}
                          <label style={{ display: "grid", gap: 6, color: "rgba(255,255,255,0.58)", fontSize: 12, fontWeight: 800 }}>
                            Observacoes da limpeza
                            <textarea
                              value={cleaningDraft.observacao || ""}
                              onChange={(event) => setBoatCleaningDraft((current) => ({
                                ...current,
                                [embarcacao.id]: { ...(current[embarcacao.id] || {}), observacao: event.target.value },
                              }))}
                              placeholder="Ex.: limpeza de rotina, barco sera usado hoje, encontrou avaria..."
                              style={{ ...inputStyle, minHeight: 74, resize: "vertical" }}
                            />
                          </label>
                          <button type="button" onClick={() => criarLimpezaParaBarco(embarcacao)} style={primarySmallButton}>
                            Criar limpeza e abrir checklist
                          </button>
                        </>
                      )}

                      {activeCleaning && (
                        <>
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
                            <div>
                              <div style={{ color: C.white, fontSize: 12, fontWeight: 900 }}>{activeCleaning.codigo}</div>
                              <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 2 }}>{activeCleaning.responsavel || "Sem responsavel"} · {dateKey(activeCleaning.criado_em) || "sem data"}</div>
                            </div>
                            <StatusBadge status={activeCleaning.status} />
                          </div>
                          {activeCleaning.observacao && <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, lineHeight: 1.4 }}>{activeCleaning.observacao}</div>}
                          {(activeCleaning.itens || []).map((item) => (
                            <button key={item.id} type="button" onClick={() => toggleLimpezaItem(activeCleaning.id, item.id)} style={{
                              display: "flex", alignItems: "center", gap: 8, width: "100%",
                              background: "transparent", border: "none", padding: "6px 0", textAlign: "left", cursor: "pointer",
                              color: Number(item.done) ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.76)",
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
                          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                            <button type="button" onClick={() => openPhotoPanel("limpeza", activeCleaning)} style={ghostButton}>
                              Fotos ({Number(activeCleaning.fotos || 0)})
                            </button>
                            <button type="button" onClick={() => updateLimpezaStatus(activeCleaning.id, activeCleaning.status === "em_andamento" ? "concluida" : "em_andamento")} style={primarySmallButton}>
                              {activeCleaning.status === "em_andamento" ? "Marcar pronta" : "Iniciar"}
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
                  );
                })()
              ))}
            </div>
          </div>
        );
      }

      case "equipe": {
        const normalizedTeamSearch = teamSearch.trim().toLowerCase();
        const teamWithStats = equipe.map((member) => {
          const memberOrders = ordens.filter((os) => !isClosedOrder(os) && (
            String(os.responsavel_id || "") === String(member.id)
            || (os.auxiliares || []).some((auxiliar) => String(auxiliar.membro_id) === String(member.id))
          ));
          const taskTotal = memberOrders.reduce((sum, os) => sum + (os.itens || []).length, 0);
          const taskDone = memberOrders.reduce((sum, os) => sum + (os.itens || []).filter((item) => Number(item.done)).length, 0);
          const availability = member.disponibilidade || member.status || "disponivel";
          const complete = Boolean(member.telefone && member.funcao && member.habilitacao);
          return { member, memberOrders, taskTotal, taskDone, availability, complete };
        });
        const visibleTeam = teamWithStats.filter(({ member, availability }) => {
          const matchesAvailability = teamAvailability === "todos" || availability === teamAvailability;
          if (!matchesAvailability) return false;
          if (!normalizedTeamSearch) return true;
          const text = `${member.nome} ${member.funcao} ${member.cargo} ${member.telefone} ${member.habilitacao} ${member.certificado}`.toLowerCase();
          return text.includes(normalizedTeamSearch);
        });
        const availableCount = teamWithStats.filter((item) => item.availability === "disponivel").length;
        const busyCount = teamWithStats.filter((item) => ["ocupado", "indisponivel"].includes(item.availability)).length;
        const assignedCount = teamWithStats.filter((item) => item.memberOrders.length > 0).length;
        const incompleteCount = teamWithStats.filter((item) => !item.complete).length;

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Equipe operacional</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{visibleTeam.length} de {equipe.length} prestadores</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Convide funcionarios, acompanhe disponibilidade e distribua OS pela carga real.
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                  <button type="button" onClick={toggleTeamInvite} style={primarySmallButton}>
                    {showTeamInvite ? "Fechar convite" : "Convidar funcionario"}
                  </button>
                  <button type="button" onClick={openNewTeamForm} style={ghostButton}>
                    Novo prestador
                  </button>
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Dispon." value={availableCount} />
                <SmallStat label="Ocupados" value={busyCount} />
                <SmallStat label="Com OS" value={assignedCount} />
                <SmallStat label="Incompletos" value={incompleteCount} />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label="Buscar na equipe">
                  <input
                    value={teamSearch}
                    onChange={(event) => setTeamSearch(event.target.value)}
                    placeholder="Nome, funcao, telefone, documento..."
                    style={inputStyle}
                  />
                </Field>
                <Field label="Disponibilidade">
                  <select value={teamAvailability} onChange={(event) => setTeamAvailability(event.target.value)} style={inputStyle}>
                    <option value="todos">Todas</option>
                    {availabilityOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
              </div>
            </section>

            {teamMessage && <InlineMessage tone={teamMessage.includes("sucesso") ? "success" : "error"}>{teamMessage}</InlineMessage>}

            <ProductivityPanel produtividade={produtividade} />

            {showTeamInvite && (
              <form onSubmit={createTeamInvite} style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16, borderColor: "rgba(35,210,226,0.22)" }}>
                <div>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Link para funcionario</div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    O funcionario abre o link, cria a propria senha e entra vinculado a esta empresa.
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  <Field label="Nome opcional">
                    <input value={inviteForm.nome} onChange={(event) => updateInviteForm("nome", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="E-mail opcional">
                    <input type="email" value={inviteForm.email} onChange={(event) => updateInviteForm("email", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="Cargo">
                    <input value={inviteForm.cargo} onChange={(event) => updateInviteForm("cargo", event.target.value)} placeholder="Ex.: Marinheiro, limpeza..." style={inputStyle} />
                  </Field>
                  <Field label="Area">
                    <select value={inviteForm.perfil} onChange={(event) => updateInviteForm("perfil", event.target.value)} style={inputStyle}>
                      {Object.entries(workerProfileLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  <Field label="Permissao">
                    <select value={inviteForm.papel} onChange={(event) => updateInviteForm("papel", event.target.value)} style={inputStyle}>
                      <option value="membro">Funcionario: ve e executa tarefas atribuidas</option>
                      <option value="tecnico">Tecnico: permissao tecnica avancada</option>
                      <option value="gestor">Gestor: acessa area administrativa</option>
                    </select>
                  </Field>
                </div>
                <button type="submit" disabled={savingInvite} style={primarySmallButton}>
                  {savingInvite ? "Gerando..." : "Gerar link"}
                </button>
              </form>
            )}

            {lastInviteLink && (
              <div style={{ background: "rgba(23,168,189,0.10)", border: "1px solid rgba(23,168,189,0.18)", borderRadius: 14, padding: 12, marginBottom: 16 }}>
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 900, marginBottom: 8 }}>Link de acesso do funcionario</div>
                <input readOnly value={lastInviteLink} style={{ ...inputStyle, width: "100%" }} />
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
                  <button type="button" onClick={() => copyInviteLink(lastInviteLink)} style={ghostButton}>Copiar link</button>
                  <button type="button" onClick={() => shareInviteLink(lastInviteLink)} style={primarySmallButton}>Enviar WhatsApp</button>
                </div>
              </div>
            )}

            {showTeamForm && (
            <form data-team-form onSubmit={saveTeamMember} style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16, borderColor: editingTeamId ? "rgba(247,181,80,0.35)" : panelStyle.borderColor }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                <div>
                  <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>
                    {editingTeamId ? "Editando prestador" : "Cadastrar prestador"}
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                    Edite funcao, telefone, documentos e disponibilidade da equipe.
                  </div>
                </div>
                <button type="button" onClick={clearTeamForm} style={ghostButton}>Cancelar</button>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                <Field label="Nome">
                  <input required value={teamForm.nome} onChange={(event) => updateTeamForm("nome", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Funcao">
                  <select value={teamForm.funcao} onChange={(event) => updateTeamForm("funcao", event.target.value)} style={inputStyle}>
                    {functionOptions.map((item) => <option key={item} value={item}>{item}</option>)}
                  </select>
                </Field>
                <Field label="Disponibilidade">
                  <select value={teamForm.disponibilidade} onChange={(event) => updateTeamForm("disponibilidade", event.target.value)} style={inputStyle}>
                    {availabilityOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                </Field>
                <Field label="Telefone">
                  <input value={teamForm.telefone} onChange={(event) => updateTeamForm("telefone", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Habilitacao">
                  <input value={teamForm.habilitacao} onChange={(event) => updateTeamForm("habilitacao", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Certificado">
                  <input value={teamForm.certificado} onChange={(event) => updateTeamForm("certificado", event.target.value)} style={inputStyle} />
                </Field>
              </div>
              <Field label="Observacao">
                <textarea value={teamForm.observacao} onChange={(event) => updateTeamForm("observacao", event.target.value)} style={{ ...inputStyle, minHeight: 72, resize: "vertical" }} />
              </Field>
              <button type="submit" style={primarySmallButton}>{editingTeamId ? "Salvar alteracoes" : "Cadastrar prestador"}</button>
            </form>
            )}

            <div className="bordo-list-grid">
            {visibleTeam.length === 0 && <StateMessage title="Nenhum prestador encontrado" body="Cadastre a equipe ou ajuste a busca e filtros." compact />}
            {visibleTeam.map(({ member: m, memberOrders, taskTotal, taskDone, availability, complete }) => {
              const progress = taskTotal ? Math.round((taskDone / taskTotal) * 100) : 0;
              return (
              <div key={m.id} style={{
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${complete ? "rgba(255,255,255,0.07)" : "rgba(192,57,43,0.35)"}`,
                borderRadius: 14,
                padding: 14,
                marginBottom: 10,
              }}>
                <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                  <span style={{ fontSize: 28 }}>{m.avatar || "👤"}</span>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{m.nome}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{m.funcao || m.cargo} · {m.telefone || "sem telefone"}</div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                      <span style={tagStyle}>{memberOrders.length} OS aberta(s)</span>
                      <span style={tagStyle}>{taskDone}/{taskTotal} tarefas</span>
                      <span style={{ ...tagStyle, color: complete ? C.green : C.rust }}>{complete ? "Cadastro ok" : "Completar dados"}</span>
                    </div>
                    {m.observacao && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.36)", marginTop: 4 }}>{m.observacao}</div>}
                  </div>
                  <div style={{ display: "grid", gap: 8, justifyItems: "end" }}>
                    <StatusBadge status={availability || "ok"} />
                    <button type="button" onClick={() => startOrderForTeamMember(m)} style={ghostButton}>Criar OS para ele</button>
                    <button type="button" onClick={() => editTeamMember(m)} style={ghostButton}>Editar</button>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.10)", overflow: "hidden", marginTop: 10 }}>
                  <div style={{ width: `${progress}%`, height: "100%", borderRadius: 99, background: progress === 100 ? C.green : C.aqua }} />
                </div>
              </div>
              );
            })}
            </div>
          </div>
        );
      }

      case "limpeza": {
        const abertas = limpezas.filter((item) => !isClosedOrder(item));
        const prontas = limpezas.filter((item) => isClosedOrder(item));
        const emAndamento = limpezas.filter((item) => item.status === "em_andamento");
        const porBarco = limpezas.reduce((groups, item) => {
          const key = item.embarcacao_id || item.embarcacao || "manual";
          if (!groups[key]) groups[key] = { barco: item.embarcacao || "Embarcacao", cliente: item.cliente || "", items: [] };
          groups[key].items.push(item);
          return groups;
        }, {});

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Marinharia e limpeza</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{limpezas.length} registro(s) por barco</div>
                <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                  Aqui ficam as rotinas de limpeza vinculadas diretamente a cada embarcacao, com checklist, fotos, observacoes e data.
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Abertas" value={abertas.length} />
                <SmallStat label="Andamento" value={emAndamento.length} />
                <SmallStat label="Prontas" value={prontas.length} />
              </div>
              {operationMessage && (
                <div style={{ color: /pronta|iniciada/i.test(operationMessage) ? C.green : C.rust, background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10, fontSize: 12, fontWeight: 700 }}>
                  {operationMessage}
                </div>
              )}
            </section>

            {photoPanel?.tipo === "limpeza" && (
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

            {limpezas.length === 0 && (
              <StateMessage title="Nenhuma limpeza registrada" body="Quando a equipe de limpeza escolher um barco e salvar a rotina, o registro aparece aqui por embarcacao." compact />
            )}

            <div className="bordo-list-grid">
              {Object.entries(porBarco).map(([key, group]) => (
                <div key={key} style={{ ...panelStyle, marginBottom: 12, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                    <div>
                      <div style={{ color: C.white, fontFamily: fonts.display, fontWeight: 900 }}>{group.barco}</div>
                      <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>{group.cliente || "Sem cliente"}</div>
                    </div>
                    <span style={tagStyle}>{group.items.length} registro(s)</span>
                  </div>

                  {group.items.map((limpeza) => {
                    const progress = orderProgress(limpeza);
                    return (
                      <div key={limpeza.id} style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)", borderRadius: 12, padding: 12 }}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start", marginBottom: 8 }}>
                          <div>
                            <div style={{ color: C.white, fontSize: 13, fontWeight: 900 }}>{limpeza.codigo}</div>
                            <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 3 }}>
                              {dateKey(limpeza.concluido_em || limpeza.criado_em) || "Sem data"} · {limpeza.responsavel || "Sem responsavel"}
                            </div>
                          </div>
                          <StatusBadge status={limpeza.status} />
                        </div>
                        {limpeza.observacao && <p style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, margin: "0 0 8px", lineHeight: 1.45 }}>{limpeza.observacao}</p>}
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
                          <span style={tagStyle}>{progress.done}/{progress.total} itens</span>
                          <span style={tagStyle}>{Number(limpeza.fotos || 0)} foto(s)</span>
                          <span style={tagStyle}>{limpeza.local || "Sem local"}</span>
                        </div>
                        {(limpeza.itens || []).map((item) => (
                          <button key={item.id} type="button" onClick={() => toggleLimpezaItem(limpeza.id, item.id)} style={{
                            display: "flex", alignItems: "center", gap: 8, width: "100%",
                            background: "transparent", border: "none", padding: "6px 0", textAlign: "left", cursor: "pointer",
                            color: Number(item.done) ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.72)",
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
                        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 10 }}>
                          {!isClosedOrder(limpeza) && (
                            <button type="button" onClick={() => updateLimpezaStatus(limpeza.id, limpeza.status === "em_andamento" ? "concluida" : "em_andamento")} style={primarySmallButton}>
                              {limpeza.status === "em_andamento" ? "Marcar pronta" : "Iniciar"}
                            </button>
                          )}
                          <button type="button" onClick={() => openPhotoPanel("limpeza", limpeza)} style={ghostButton}>
                            Fotos
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        );
      }

      case "ordens": {
        const today = todayKey();
        const openOrders = ordens.filter((os) => !isClosedOrder(os));
        const overdueOrders = openOrders.filter((os) => dateKey(os.previsao) && dateKey(os.previsao) < today);
        const dueTodayOrders = openOrders.filter((os) => dateKey(os.previsao) === today);
        const urgentOrders = openOrders.filter((os) => ["urgente", "alta"].includes(os.prioridade));
        const unassignedOrders = openOrders.filter((os) => !os.responsavel && !os.responsavel_id);
        const orderSections = [
          { id: "ativas", label: "Abertas", filter: (os) => !isClosedOrder(os) },
          { id: "atrasadas", label: "Atrasadas", filter: (os) => !isClosedOrder(os) && dateKey(os.previsao) && dateKey(os.previsao) < today },
          { id: "hoje", label: "Hoje", filter: (os) => !isClosedOrder(os) && dateKey(os.previsao) === today },
          { id: "em_andamento", label: "Em andamento", filter: (os) => os.status === "em_andamento" },
          { id: "sem_responsavel", label: "Sem responsavel", filter: (os) => !isClosedOrder(os) && !os.responsavel && !os.responsavel_id },
          { id: "finalizadas", label: "Finalizadas", filter: (os) => isClosedOrder(os) },
          { id: "todas", label: "Todas", filter: () => true },
        ];
        const activeSection = orderSections.find((section) => section.id === orderSection) || orderSections[0];
        const visibleOrders = sortOrdersForManager(filteredOrders.filter(activeSection.filter));
        const sectionCount = (section) => filteredOrders.filter(section.filter).length;

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                <div>
                  <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Central de servicos</div>
                  <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{visibleOrders.length} de {ordens.length} OS</div>
                  <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                    Priorize prazo, responsavel, andamento e evidencias sem sair da tela.
                  </div>
                </div>
                <button type="button" onClick={startNewOrder} style={primarySmallButton}>+ Nova OS</button>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Abertas" value={openOrders.length} />
                <SmallStat label="Atraso" value={overdueOrders.length} />
                <SmallStat label="Hoje" value={dueTodayOrders.length} />
                <SmallStat label="Urgentes" value={urgentOrders.length} />
              </div>
              {unassignedOrders.length > 0 && (
                <InlineMessage tone="error">
                  {unassignedOrders.length} OS aberta(s) sem responsavel definido.
                </InlineMessage>
              )}
            </section>

            {orderMessage && <InlineMessage tone={/sucesso|atualizad|registrad|criad|salv/i.test(orderMessage) ? "success" : "error"}>{orderMessage}</InlineMessage>}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10, marginBottom: 12 }}>
              <input
                placeholder="Buscar por codigo, barco, cliente, local..."
                value={orderSearch}
                onChange={(event) => setOrderSearch(event.target.value)}
                style={inputStyle}
              />
              <select value={orderFilter} onChange={(event) => setOrderFilter(event.target.value)} style={inputStyle}>
                {statusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>

            <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 8, marginBottom: 12 }}>
              {orderSections.map((section) => {
                const active = activeSection.id === section.id;
                return (
                  <button
                    key={section.id}
                    type="button"
                    onClick={() => setOrderSection(section.id)}
                    style={{
                      ...ghostButton,
                      flex: "0 0 auto",
                      borderColor: active ? C.aqua : "rgba(255,255,255,0.12)",
                      background: active ? "rgba(35,210,226,0.16)" : ghostButton.background,
                      color: active ? C.white : ghostButton.color,
                    }}
                  >
                    {section.label} ({sectionCount(section)})
                  </button>
                );
              })}
            </div>

            {photoPanel?.tipo === "ordem" && (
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

            {reportPanel && (
              <ReportPanel
                report={reportPanel}
                message={reportMessage}
                acceptName={reportAcceptName}
                onAcceptName={setReportAcceptName}
                onAccept={acceptReport}
                onPrint={printReport}
                onShare={shareReport}
                onClose={closeReportPanel}
              />
            )}

            {showOrderForm && (
              <form data-order-form onSubmit={saveOrder} style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center" }}>
                  <div>
                    <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>
                      {editingOrderId ? "Editar ordem de servico" : "Nova ordem de servico"}
                    </div>
                    <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
                      Selecione um barco cadastrado para puxar cliente automaticamente, ou deixe como OS avulsa.
                    </div>
                  </div>
                  <button type="button" onClick={closeOrderForm} style={ghostButton}>Cancelar</button>
                </div>
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase" }}>Identificacao</div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  <Field label={`Barco cadastrado (${embarcacoes.length})`}>
                    <select value={orderForm.embarcacao_id} onChange={(event) => selectOrderBoat(event.target.value)} style={inputStyle}>
                      <option value="">OS avulsa / digitar manualmente</option>
                      {embarcacoes.map((embarcacao) => (
                        <option key={embarcacao.id} value={embarcacao.id}>
                          {embarcacao.nome}{embarcacao.cliente_nome ? ` - ${embarcacao.cliente_nome}` : " - sem cliente"}
                        </option>
                      ))}
                    </select>
                    {embarcacoes.length === 0 && (
                      <span style={{ color: C.gold, fontSize: 11, lineHeight: 1.35 }}>
                        Nenhum barco carregado. Cadastre em Barcos/Embarcacoes ou confira seu acesso.
                      </span>
                    )}
                  </Field>
                  <Field label="Modelo de OS">
                    <select value={orderForm.modelo || ""} onChange={(event) => selectOrderModel(event.target.value)} style={inputStyle}>
                      <option value="">Sem modelo</option>
                      {modelosOS.map((modelo) => <option key={modelo.id} value={modelo.id}>{modelo.label}</option>)}
                    </select>
                  </Field>
                  <Field label="Cliente cadastrado (opcional)">
                    <select value={orderForm.cliente_id} onChange={(event) => selectOrderClient(event.target.value)} style={inputStyle}>
                      <option value="">Digitar manualmente</option>
                      {clientes.map((cliente) => <option key={cliente.id} value={cliente.id}>{cliente.nome}</option>)}
                    </select>
                  </Field>
                  <Field label="Embarcacao ou servico avulso">
                    <input data-order-boat-name value={orderForm.embarcacao} onChange={(event) => updateOrderForm("embarcacao", event.target.value)} style={inputStyle} placeholder="Ex.: Jet Yamaha VX ou Servico avulso" />
                  </Field>
                  <Field label="Cliente">
                    <input value={orderForm.cliente} onChange={(event) => updateOrderForm("cliente", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="Tipo">
                    <input value={orderForm.tipo} onChange={(event) => updateOrderForm("tipo", event.target.value)} style={inputStyle} />
                  </Field>
                </div>
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase" }}>Execucao</div>
                <div style={{ background: "rgba(35,210,226,0.08)", border: "1px solid rgba(35,210,226,0.16)", borderRadius: 12, padding: 10, color: "rgba(255,255,255,0.58)", fontSize: 12, lineHeight: 1.45 }}>
                  Escolha quem vai executar. A OS fica atribuida para esse funcionario continuar no local, registrar fotos, tarefas e observacoes.
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
                  <Field label="Responsavel pela execucao">
                    <select value={selectedResponsibleValue} onChange={(event) => selectOrderResponsible(event.target.value)} style={inputStyle}>
                      <option value="">Sem funcionario / digitar manualmente</option>
                      {responsibleOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
                    </select>
                    {orderForm.responsavel_id && (
                      <span style={{ color: C.green, fontSize: 11, lineHeight: 1.35 }}>
                        Vai aparecer para {orderForm.responsavel} em Minhas OS.
                      </span>
                    )}
                    {!orderForm.responsavel_id && orderForm.responsavel === managerName && (
                      <span style={{ color: C.gold, fontSize: 11, lineHeight: 1.35 }}>
                        Gestor selecionado. Para aparecer no app do funcionario, escolha um membro cadastrado da equipe.
                      </span>
                    )}
                    {equipe.length === 0 && (
                      <span style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, lineHeight: 1.35 }}>
                        Nenhum funcionario carregado ainda. Cadastre em Equipe ou use o gestor/manual.
                      </span>
                    )}
                  </Field>
                  {!orderForm.responsavel_id && (
                    <Field label="Responsavel manual">
                      <input value={orderForm.responsavel} onChange={(event) => updateOrderForm("responsavel", event.target.value)} style={inputStyle} />
                    </Field>
                  )}
                  <Field label="Local / Marina">
                    <input value={orderForm.local} onChange={(event) => updateOrderForm("local", event.target.value)} style={inputStyle} placeholder="Ex.: Marina Itajai, vaga 12" />
                  </Field>
                  <Field label="Previsao">
                    <input value={orderForm.previsao} onChange={(event) => updateOrderForm("previsao", event.target.value)} style={inputStyle} placeholder="Ex.: 28/06/2026" />
                  </Field>
                  <Field label="Prioridade">
                    <select value={orderForm.prioridade} onChange={(event) => updateOrderForm("prioridade", event.target.value)} style={inputStyle}>
                      {priorityOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  </Field>
                  {editingOrderId && (
                    <Field label="Status">
                      <select value={orderForm.status} onChange={(event) => updateOrderForm("status", event.target.value)} style={inputStyle}>
                        {statusOptions.filter(([value]) => value !== "todos").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                      </select>
                    </Field>
                  )}
                </div>
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase" }}>Descricao e checklist</div>
                <Field label="Descricao do servico">
                  <textarea
                    value={orderForm.descricao}
                    onChange={(event) => updateOrderForm("descricao", event.target.value)}
                    style={{ ...inputStyle, minHeight: 96, resize: "vertical" }}
                    placeholder="Explique o que precisa ser feito, observacoes do cliente, local ou cuidado importante."
                  />
                </Field>
                {!editingOrderId && (
                  <Field label="Checklist inicial, uma tarefa por linha">
                    <textarea
                      value={orderForm.tarefas}
                      onChange={(event) => updateOrderForm("tarefas", event.target.value)}
                      style={{ ...inputStyle, minHeight: 112, resize: "vertical" }}
                      placeholder={"Ex.: Registrar foto antes\nConferir material\nExecutar servico\nRegistrar foto depois"}
                    />
                  </Field>
                )}
                <div style={{ color: C.aqua, fontSize: 11, fontWeight: 800, letterSpacing: 1.4, textTransform: "uppercase" }}>Apoio da equipe</div>
                <Field label="Auxiliares">
                  <div style={{ ...panelStyle, padding: 10, display: "grid", gap: 8 }}>
                    {equipe.length === 0 && <span style={{ color: "rgba(255,255,255,0.42)", fontSize: 12 }}>Cadastre a equipe para selecionar auxiliares.</span>}
                    {equipe.map((member) => (
                      <label key={member.id} style={{ display: "flex", alignItems: "center", gap: 8, color: "rgba(255,255,255,0.70)", fontSize: 12 }}>
                        <input
                          type="checkbox"
                          checked={(orderForm.auxiliares || []).includes(Number(member.id))}
                          onChange={() => toggleOrderAuxiliar(member.id)}
                        />
                        {member.nome} · {member.funcao || member.cargo}
                      </label>
                    ))}
                  </div>
                </Field>
                <button type="submit" disabled={savingOrder} style={primarySmallButton}>
                  {savingOrder ? "Salvando..." : editingOrderId ? "Salvar OS" : "Criar OS"}
                </button>
              </form>
            )}

            <div className="bordo-list-grid">
            {visibleOrders.length === 0 && <StateMessage title="Nenhuma OS encontrada" body="Crie uma nova ordem ou ajuste os filtros." compact />}
            {visibleOrders.map(os => {
              const progress = orderProgress(os);
              const due = dateKey(os.previsao);
              const isOverdue = !isClosedOrder(os) && due && due < today;
              const isDueToday = !isClosedOrder(os) && due === today;
              return (
              <div key={os.id} style={{
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${isOverdue ? "rgba(192,57,43,0.42)" : os.prioridade === "urgente" ? "rgba(243,156,18,0.34)" : "rgba(255,255,255,0.07)"}`,
                borderRadius: 14,
                padding: 14,
                marginBottom: 10,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 700, color: C.white }}>{os.codigo}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.4)" }}>{os.embarcacao} · {os.cliente || "—"}</div>
                    {os.local && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.36)", marginTop: 3 }}>Local: {os.local}</div>}
                  </div>
                  <StatusBadge status={os.status} />
                </div>
                <p style={{ fontSize: 12, color: "rgba(255,255,255,0.6)", marginBottom: 8 }}>{os.descricao}</p>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 10, background: "rgba(255,255,255,0.08)", borderRadius: 5, padding: "2px 7px", color: "rgba(255,255,255,0.5)" }}>{os.tipo}</span>
                  <span style={{ fontSize: 10, background: "rgba(255,255,255,0.08)", borderRadius: 5, padding: "2px 7px", color: os.prioridade === "urgente" ? C.rust : "rgba(255,255,255,0.5)" }}>{os.prioridade}</span>
                  <span style={{ fontSize: 10, background: "rgba(255,255,255,0.08)", borderRadius: 5, padding: "2px 7px", color: "rgba(255,255,255,0.5)" }}>{os.responsavel || "—"}</span>
                  <span style={{ ...tagStyle, color: isOverdue ? C.rust : isDueToday ? C.gold : "rgba(255,255,255,0.5)" }}>Prazo: {due || "sem data"}</span>
                  <span style={tagStyle}>{progress.done}/{progress.total} tarefas</span>
                  <span style={tagStyle}>{Number(os.fotos || 0)} foto(s)</span>
                </div>
                <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.10)", overflow: "hidden", marginTop: 10 }}>
                  <div style={{ width: `${progress.percent}%`, height: "100%", borderRadius: 99, background: progress.percent === 100 ? C.green : C.aqua }} />
                </div>
                {(os.auxiliares || []).length > 0 && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, fontWeight: 700, marginBottom: 5 }}>Auxiliares</div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      {(os.auxiliares || []).map((auxiliar) => (
                        <span key={auxiliar.id} style={tagStyle}>{auxiliar.nome} · {auxiliar.funcao || "Equipe"}</span>
                      ))}
                    </div>
                  </div>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr auto auto", gap: 8, marginTop: 12, alignItems: "center" }}>
                  <select value={os.status} onChange={(event) => updateOrderStatus(os.id, event.target.value)} style={inputStyle}>
                    {statusOptions.filter(([value]) => value !== "todos").map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                  </select>
                  <button type="button" onClick={() => openPhotoPanel("ordem", os)} style={ghostButton}>Fotos ({Number(os.fotos || 0)})</button>
                  <button type="button" onClick={() => startEditOrder(os)} style={ghostButton}>Editar</button>
                </div>
                {os.status !== "concluida" && os.status !== "cancelada" && (
                  <button type="button" onClick={() => updateOrderStatus(os.id, "concluida")} style={{ ...primarySmallButton, width: "100%", marginTop: 8 }}>
                    Concluir OS
                  </button>
                )}
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
                  <button type="button" onClick={() => setExpandedOrders((current) => ({ ...current, [os.id]: !current[os.id] }))} style={ghostButton}>
                    {expandedOrders[os.id] ? "Ocultar detalhes" : "Ver detalhes"}
                  </button>
                  <button type="button" onClick={() => openReportPanel(os)} style={ghostButton}>Relatorio</button>
                </div>
                {expandedOrders[os.id] && (
                <>
                <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.55)", fontSize: 11, fontWeight: 700, marginBottom: 8 }}>
                    <span>Tarefas</span>
                    <span>{(os.itens || []).filter((item) => Number(item.done)).length}/{(os.itens || []).length}</span>
                  </div>
                  {(os.itens || []).map((item) => (
                    <button key={item.id} type="button" onClick={() => toggleOrderTask(os.id, item.id)} style={{
                      display: "flex", alignItems: "center", gap: 8, width: "100%",
                      background: "transparent", border: "none", padding: "6px 0", textAlign: "left", cursor: "pointer",
                      color: Number(item.done) ? "rgba(255,255,255,0.42)" : "rgba(255,255,255,0.76)",
                      textDecoration: Number(item.done) ? "line-through" : "none",
                    }}>
                      <span style={{
                        width: 18, height: 18, borderRadius: 6, flexShrink: 0,
                        border: `2px solid ${Number(item.done) ? C.green : "rgba(255,255,255,0.20)"}`,
                        background: Number(item.done) ? C.green : "transparent",
                        color: C.white, fontSize: 10, display: "grid", placeItems: "center",
                      }}>{Number(item.done) ? "✓" : ""}</span>
                      <span style={{ fontSize: 12 }}>{item.tarefa}</span>
                    </button>
                  ))}
                  <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, marginTop: 8 }}>
                    <input
                      placeholder="Nova tarefa..."
                      value={newTask[os.id] || ""}
                      onChange={(event) => setNewTask((current) => ({ ...current, [os.id]: event.target.value }))}
                      style={inputStyle}
                    />
                    <button type="button" onClick={() => addOrderTask(os.id)} style={ghostButton}>Adicionar</button>
                  </div>
                </div>
                <BudgetPanel
                  os={os}
                  draft={budgetDraft[os.id] || {}}
                  message={budgetMessage[os.id]}
                  onDraft={(field, value) => updateBudgetDraft(os.id, field, value)}
                  onAddItem={() => saveBudgetItem(os.id)}
                  onSaveAdjustments={(status) => saveBudgetAdjustments(os.id, status)}
                  onRemoveItem={(itemId) => removeBudgetItem(os.id, itemId)}
                  onApprove={(aprovado) => approveBudget(os.id, aprovado)}
                />
                <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
                  <div style={{ color: "rgba(255,255,255,0.55)", fontSize: 11, fontWeight: 700, marginBottom: 8 }}>Execucao</div>
                  <div style={{ display: "grid", gridTemplateColumns: "minmax(120px, 180px) 1fr auto", gap: 8, alignItems: "center" }}>
                    <select
                      value={(executionDraft[os.id] || {}).membro_id || ""}
                      onChange={(event) => updateExecutionDraft(os.id, "membro_id", event.target.value)}
                      style={inputStyle}
                    >
                      <option value="">Executor</option>
                      {equipe.map((member) => <option key={member.id} value={member.id}>{member.nome}</option>)}
                    </select>
                    <input
                      placeholder="O que foi feito?"
                      value={(executionDraft[os.id] || {}).descricao || ""}
                      onChange={(event) => updateExecutionDraft(os.id, "descricao", event.target.value)}
                      style={inputStyle}
                    />
                    <button type="button" onClick={() => saveExecution(os.id)} style={ghostButton}>Registrar</button>
                  </div>
                  {(os.execucoes || []).length > 0 && (
                    <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                      {(os.execucoes || []).slice(0, 3).map((execucao) => (
                        <div key={execucao.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10 }}>
                          <div style={{ color: C.white, fontSize: 12, fontWeight: 800 }}>{execucao.autor}</div>
                          <div style={{ color: "rgba(255,255,255,0.62)", fontSize: 12, marginTop: 3 }}>{execucao.descricao}</div>
                          <div style={{ color: "rgba(255,255,255,0.32)", fontSize: 10, marginTop: 4 }}>{execucao.criado_em ? String(execucao.criado_em).slice(0, 16).replace("T", " ") : "agora"}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                </>
                )}
              </div>
              );
            })}
            </div>
          </div>
        );
      }

      case "bercos": {
        const normalizedBerthSearch = berthSearch.trim().toLowerCase();
        const berthStats = {
          livre: bercos.filter((b) => b.status === "livre").length,
          ocupado: bercos.filter((b) => b.status === "ocupado").length,
          reservado: bercos.filter((b) => b.status === "reservado").length,
          manutencao: bercos.filter((b) => b.status === "manutencao").length,
        };
        const occupancyPercent = bercos.length ? Math.round((berthStats.ocupado / bercos.length) * 100) : 0;
        const visibleBerths = bercos.filter((b) => {
          const matchesStatus = berthStatus === "todos" || b.status === berthStatus;
          if (!matchesStatus) return false;
          if (!normalizedBerthSearch) return true;
          const text = `${b.numero} ${b.embarcacao} ${b.cliente} ${b.status} ${b.entrada} ${b.saida}`.toLowerCase();
          return text.includes(normalizedBerthSearch);
        });

        return (
          <div className="bordo-page-body">
            <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 14 }}>
              <div>
                <div style={{ fontSize: 11, color: C.aqua, fontWeight: 900, letterSpacing: 2, textTransform: "uppercase" }}>Mapa de bercos</div>
                <div style={{ fontSize: 20, fontWeight: 900, color: C.white, fontFamily: fonts.display }}>{visibleBerths.length} de {bercos.length} vagas</div>
                <div style={{ color: "rgba(255,255,255,0.46)", fontSize: 12, marginTop: 4, lineHeight: 1.45 }}>
                  Acompanhe ocupacao, reservas e vagas em manutencao da marina.
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <SmallStat label="Ocupados" value={berthStats.ocupado} />
                <SmallStat label="Livres" value={berthStats.livre} />
                <SmallStat label="Reservas" value={berthStats.reservado} />
                <SmallStat label="Manut." value={berthStats.manutencao} />
              </div>

              <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", color: "rgba(255,255,255,0.58)", fontSize: 12, fontWeight: 800, marginBottom: 8 }}>
                  <span>Ocupacao atual</span>
                  <span>{occupancyPercent}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 99, background: "rgba(255,255,255,0.10)", overflow: "hidden" }}>
                  <div style={{ width: `${occupancyPercent}%`, height: "100%", borderRadius: 99, background: occupancyPercent >= 85 ? C.rust : occupancyPercent >= 65 ? C.gold : C.aqua }} />
                </div>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
                <Field label="Buscar berco">
                  <input
                    value={berthSearch}
                    onChange={(event) => setBerthSearch(event.target.value)}
                    placeholder="Numero, barco, cliente..."
                    style={inputStyle}
                  />
                </Field>
                <Field label="Status">
                  <select value={berthStatus} onChange={(event) => setBerthStatus(event.target.value)} style={inputStyle}>
                    <option value="todos">Todos</option>
                    <option value="livre">Livre</option>
                    <option value="ocupado">Ocupado</option>
                    <option value="reservado">Reservado</option>
                    <option value="manutencao">Manutencao</option>
                  </select>
                </Field>
              </div>
            </section>

            <div className="bordo-list-grid">
            {visibleBerths.length === 0 && <StateMessage title="Nenhum berco encontrado" body="Ajuste a busca ou filtro de status." compact />}
            {visibleBerths.map(b => {
              const tone = b.status === "ocupado" ? C.aqua : b.status === "reservado" ? C.gold : b.status === "manutencao" ? C.rust : C.green;
              const isAttention = b.status === "manutencao" || b.status === "reservado";
              return (
              <div key={b.id} style={{
                background: "rgba(255,255,255,0.05)",
                border: `1px solid ${isAttention ? `${tone}66` : "rgba(255,255,255,0.07)"}`,
                borderRadius: 14,
                padding: 14,
                marginBottom: 8,
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                    <div style={{
                      width: 36, height: 36, borderRadius: 10,
                      background: `${tone}33`,
                      display: "flex", alignItems: "center", justifyContent: "center",
                      fontSize: 14, fontWeight: 800, color: tone,
                    }}>
                      {b.numero}
                    </div>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 800, color: C.white }}>{b.embarcacao || "Vaga sem embarcacao"}</div>
                      <div style={{ fontSize: 11, color: "rgba(255,255,255,0.38)" }}>{b.cliente || "Sem cliente vinculado"}</div>
                    </div>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <StatusBadge status={b.status} />
                  </div>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
                  <span style={{ ...tagStyle, color: tone }}>Berco {b.numero}</span>
                  {b.entrada && <span style={tagStyle}>Entrada: {b.entrada}</span>}
                  {b.saida && <span style={tagStyle}>Saida: {b.saida}</span>}
                </div>
              </div>
              );
            })}
            </div>
          </div>
        );
      }
    }
  };

  return (
    <div
      className="bordo-app-screen"
      onFocusCapture={(event) => {
        if (["INPUT", "TEXTAREA", "SELECT"].includes(event.target.tagName)) setKeyboardOpen(true);
      }}
      onBlurCapture={() => setTimeout(() => setKeyboardOpen(false), 120)}
      style={{ minHeight: "100vh", background: C.ocean, paddingBottom: keyboardOpen ? 180 : 80, maxWidth: 480, margin: "0 auto", position: "relative" }}
    >
      <Header title={profile.company?.name || "Minha empresa"} sub="Painel do Gestor" color={C.green} />
      <div className="bordo-desktop-only" style={{ color: "rgba(255,255,255,0.44)", fontSize: 14, margin: "-8px 0 20px" }}>
        Visao geral da operacao, equipe, ordens de servico e ocupacao da marina.
      </div>
      {renderTab()}

      <AppNav
        tabs={tabs}
        activeTab={tab}
        onTabChange={changeTab}
        hidden={keyboardOpen}
        actions={[
          { id: "empresa", icon: "🏢", label: "Empresa", onClick: onCompany },
          ...(profile.platformAdmin ? [{ id: "admin-bordo", icon: "🛡️", label: "Admin BORDO", onClick: onPlatformAdmin }] : []),
          { id: "sair", icon: "🚪", label: "Sair", onClick: onLogout, danger: true },
        ]}
      />
    </div>
  );
}

function StateMessage({ title, body, compact = false }) {
  return (
    <div style={{
      background: "rgba(255,255,255,0.05)",
      border: "1px solid rgba(255,255,255,0.08)",
      borderRadius: 16,
      padding: compact ? 16 : 28,
      color: C.white,
      margin: compact ? 0 : 16,
    }}>
      <div style={{ fontFamily: fonts.display, fontWeight: 800, fontSize: compact ? 16 : 20 }}>{title}</div>
      <div style={{ color: "rgba(255,255,255,0.45)", marginTop: 6, fontSize: 13, lineHeight: 1.5 }}>{body}</div>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label style={{ display: "grid", gap: 6, color: "rgba(255,255,255,0.62)", fontSize: 11, fontWeight: 700 }}>
      {label}
      {children}
    </label>
  );
}

function InlineMessage({ tone, children }) {
  const success = tone === "success";
  return (
    <div role={success ? "status" : "alert"} style={{
      padding: "10px 12px",
      borderRadius: 10,
      marginBottom: 12,
      background: success ? "rgba(39,174,96,0.14)" : "rgba(192,57,43,0.16)",
      color: success ? "#8fe0ae" : "#ffaaa2",
      fontSize: 12,
    }}>
      {children}
    </div>
  );
}

function ProductivityPanel({ produtividade }) {
  if (!produtividade) {
    return (
      <section style={{ ...panelStyle, display: "grid", gap: 10, marginBottom: 16 }}>
        <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>Produtividade</div>
        <StateMessage title="Carregando produtividade" body="Buscando atividades recentes da equipe." compact />
      </section>
    );
  }

  const metrics = [
    ["Colaboradores", produtividade.resumo?.colaboradores || 0, C.aqua],
    ["OS abertas", produtividade.resumo?.ordens_abertas || 0, C.gold],
    ["OS concluidas", produtividade.resumo?.ordens_concluidas || 0, C.green],
    ["Registros", produtividade.resumo?.execucoes || 0, C.purple],
  ];

  return (
    <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 900 }}>
            Produtividade da equipe
          </div>
          <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 4 }}>
            Ultimos {produtividade.periodo_dias || 30} dias: OS, tarefas, fotos e observacoes registradas.
          </div>
        </div>
        <span style={{ ...tagStyle, color: C.aqua }}>Operacao real</span>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8 }}>
        {metrics.map(([label, value, color]) => (
          <div key={label} style={miniMetricStyle}>
            <span style={{ color, fontWeight: 900, textTransform: "uppercase", letterSpacing: 1 }}>{label}</span>
            <strong style={{ color: C.white, fontSize: 20 }}>{value}</strong>
          </div>
        ))}
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 11, fontWeight: 900, textTransform: "uppercase", letterSpacing: 1.4 }}>
          Ranking por colaborador
        </div>
        {produtividade.membros?.length === 0 && (
          <StateMessage title="Sem equipe operacional" body="Cadastre colaboradores para acompanhar produtividade." compact />
        )}
        {(produtividade.membros || []).slice(0, 8).map((member) => {
          const progress = member.tarefas_total
            ? Math.round((member.tarefas_feitas / member.tarefas_total) * 100)
            : 0;
          return (
            <article key={member.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12 }}>
              <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                <div style={{
                  width: 38,
                  height: 38,
                  borderRadius: 12,
                  display: "grid",
                  placeItems: "center",
                  background: "rgba(35,210,226,0.14)",
                  color: C.aqua,
                  fontWeight: 900,
                  flexShrink: 0,
                }}>
                  {member.avatar || member.nome.slice(0, 2).toUpperCase()}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, alignItems: "center" }}>
                    <div style={{ color: C.white, fontSize: 13, fontWeight: 900, overflow: "hidden", textOverflow: "ellipsis" }}>
                      {member.nome}
                    </div>
                    <StatusBadge status={member.status} />
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 3 }}>
                    {member.funcao || "Colaborador"} · {member.ordens_abertas} aberta(s) · {member.ordens_concluidas} concluida(s)
                  </div>
                </div>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6, marginTop: 10 }}>
                <SmallStat label="Tarefas" value={`${member.tarefas_feitas}/${member.tarefas_total}`} />
                <SmallStat label="Fotos" value={member.fotos} />
                <SmallStat label="Registros" value={member.execucoes} />
                <SmallStat label="OS" value={member.ordens_atribuidas} />
              </div>
              <div style={{ height: 5, borderRadius: 999, background: "rgba(255,255,255,0.10)", overflow: "hidden", marginTop: 10 }}>
                <div style={{ height: "100%", width: `${Math.min(progress, 100)}%`, borderRadius: 999, background: progress >= 80 ? C.green : C.aqua }} />
              </div>
            </article>
          );
        })}
      </div>

      <div style={{ display: "grid", gap: 8 }}>
        <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 11, fontWeight: 900, textTransform: "uppercase", letterSpacing: 1.4 }}>
          Ultimas atividades
        </div>
        {(produtividade.atividades || []).length === 0 && (
          <StateMessage title="Sem registros recentes" body="Quando a equipe registrar observacoes na OS, elas aparecem aqui." compact />
        )}
        {(produtividade.atividades || []).slice(0, 8).map((atividade) => (
          <div key={atividade.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10 }}>
            <div style={{ color: C.white, fontSize: 12, fontWeight: 900 }}>
              {atividade.autor} · {atividade.codigo}
            </div>
            <div style={{ color: "rgba(255,255,255,0.60)", fontSize: 12, marginTop: 4, lineHeight: 1.4 }}>
              {atividade.descricao}
            </div>
            <div style={{ color: "rgba(255,255,255,0.34)", fontSize: 10, marginTop: 5 }}>
              {atividade.embarcacao || "Servico avulso"} · {formatDateTime(atividade.criado_em)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function SmallStat({ label, value }) {
  return (
    <div style={{ background: "rgba(255,255,255,0.045)", borderRadius: 9, padding: 8 }}>
      <div style={{ color: "rgba(255,255,255,0.38)", fontSize: 9, fontWeight: 900, textTransform: "uppercase" }}>{label}</div>
      <div style={{ color: C.white, fontSize: 13, fontWeight: 900, marginTop: 3 }}>{value}</div>
    </div>
  );
}

function formatDateTime(value) {
  if (!value) return "agora";
  return String(value).slice(0, 16).replace("T", " ");
}

function BudgetPanel({ os, draft, message, onDraft, onAddItem, onSaveAdjustments, onRemoveItem, onApprove }) {
  const orcamento = os.orcamento || { status: "rascunho", itens: [], subtotal: 0, desconto: 0, acrescimo: 0, total: 0 };
  const statusLabel = budgetStatusOptions.find(([value]) => value === orcamento.status)?.[1] || "Rascunho";

  return (
    <div style={{ marginTop: 12, borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", marginBottom: 8 }}>
        <div>
          <div style={{ color: "rgba(255,255,255,0.55)", fontSize: 11, fontWeight: 800 }}>Orcamento e financeiro</div>
          <div style={{ color: C.white, fontFamily: fonts.display, fontSize: 18, fontWeight: 900, marginTop: 2 }}>{money(orcamento.total)}</div>
        </div>
        <span style={{ ...tagStyle, color: orcamento.status === "aprovado" ? C.green : orcamento.status === "recusado" ? C.rust : C.aqua }}>
          {statusLabel}
        </span>
      </div>

      {message && <InlineMessage tone={message.includes("Nao") || message.includes("Informe") ? "error" : "success"}>{message}</InlineMessage>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginBottom: 10 }}>
        <div style={miniMetricStyle}><span>Subtotal</span><strong>{money(orcamento.subtotal)}</strong></div>
        <div style={miniMetricStyle}><span>Desconto</span><strong>{money(orcamento.desconto)}</strong></div>
        <div style={miniMetricStyle}><span>Acrescimo</span><strong>{money(orcamento.acrescimo)}</strong></div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "minmax(120px, 150px) 1fr", gap: 8, marginBottom: 8 }}>
        <select value={draft.tipo || "servico"} onChange={(event) => onDraft("tipo", event.target.value)} style={inputStyle}>
          {budgetItemTypes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
        <input value={draft.descricao || ""} onChange={(event) => onDraft("descricao", event.target.value)} placeholder="Item, material ou mao de obra" style={inputStyle} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))", gap: 8, alignItems: "center" }}>
        <input value={draft.funcao || ""} onChange={(event) => onDraft("funcao", event.target.value)} placeholder="Funcao" style={inputStyle} />
        <input type="number" min="0" step="0.25" value={draft.quantidade ?? 1} onChange={(event) => onDraft("quantidade", event.target.value)} placeholder="Qtd" style={inputStyle} />
        <input value={draft.unidade || "un"} onChange={(event) => onDraft("unidade", event.target.value)} placeholder="Un" style={inputStyle} />
        <input type="number" min="0" step="0.01" value={draft.valor_unitario || ""} onChange={(event) => onDraft("valor_unitario", event.target.value)} placeholder="Valor" style={inputStyle} />
        <button type="button" onClick={onAddItem} style={ghostButton}>Adicionar</button>
      </div>

      {(orcamento.itens || []).length > 0 && (
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {(orcamento.itens || []).map((item) => (
            <div key={item.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 10, padding: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <div>
                  <div style={{ color: C.white, fontSize: 12, fontWeight: 800 }}>{item.descricao}</div>
                  <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 11, marginTop: 3 }}>
                    {budgetItemTypes.find(([value]) => value === item.tipo)?.[1] || item.tipo}
                    {item.funcao ? ` · ${item.funcao}` : ""} · {Number(item.quantidade)} {item.unidade} x {money(item.valor_unitario)}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ color: C.aqua, fontSize: 12, fontWeight: 900 }}>{money(item.total)}</div>
                  <button type="button" onClick={() => onRemoveItem(item.id)} style={{ ...ghostButton, padding: "5px 8px", marginTop: 5, fontSize: 10 }}>Remover</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr minmax(130px, auto)", gap: 8, marginTop: 10, alignItems: "center" }}>
        <input type="number" min="0" step="0.01" value={draft.desconto ?? orcamento.desconto ?? ""} onChange={(event) => onDraft("desconto", event.target.value)} placeholder="Desconto" style={inputStyle} />
        <input type="number" min="0" step="0.01" value={draft.acrescimo ?? orcamento.acrescimo ?? ""} onChange={(event) => onDraft("acrescimo", event.target.value)} placeholder="Acrescimo" style={inputStyle} />
        <select value={orcamento.status || "rascunho"} onChange={(event) => onSaveAdjustments(event.target.value)} style={inputStyle}>
          {budgetStatusOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: 8, marginTop: 8, alignItems: "center" }}>
        <input value={draft.aprovado_por || ""} onChange={(event) => onDraft("aprovado_por", event.target.value)} placeholder="Aprovado por cliente/responsavel" style={inputStyle} />
        <button type="button" onClick={() => onApprove(true)} style={ghostButton}>Aprovar</button>
        <button type="button" onClick={() => onApprove(false)} style={ghostButton}>Recusar</button>
      </div>
    </div>
  );
}

function ReportPanel({ report, message, acceptName, onAcceptName, onAccept, onPrint, onShare, onClose }) {
  const { empresa, ordem, cliente, embarcacao, tarefas, fotos_por_tipo: fotosPorTipo, orcamento } = report;
  const taskDone = tarefas.filter((item) => Number(item.done)).length;
  const empresaNome = empresa?.nome || "";

  return (
    <section className="bordo-report-panel" style={{ ...panelStyle, display: "grid", gap: 14, marginBottom: 16 }}>
      <div className="bordo-report-actions" style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div>
          <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 900, fontSize: 20 }}>Relatorio {ordem.codigo}</div>
          <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, marginTop: 4 }}>{ordem.embarcacao} · {ordem.cliente || "Cliente nao informado"}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={onPrint} style={ghostButton}>PDF</button>
          <button type="button" onClick={onShare} style={ghostButton}>WhatsApp</button>
          <button type="button" onClick={onClose} style={ghostButton}>Fechar</button>
        </div>
      </div>

      {message && <InlineMessage tone={/sucesso|pronta|compactando/i.test(message) ? "success" : "error"}>{message}</InlineMessage>}

      <div className="bordo-report-sheet" style={{ background: "#ffffff", color: "#162033", borderRadius: 12, padding: 18, display: "grid", gap: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 16, borderBottom: "1px solid #d9e1ea", paddingBottom: 12 }}>
          <div>
            <div style={{ fontFamily: fonts.display, fontWeight: 900, fontSize: 24, color: "#0A2540" }}>BORDO.</div>
            <div style={{ fontSize: 12, color: "#637083" }}>Relatorio de ordem de servico</div>
            {empresaNome && (
              <div style={{ marginTop: 6, fontSize: 13, color: "#0A2540", fontWeight: 800 }}>
                {empresaNome}
              </div>
            )}
            {empresaNome && (
              <div style={{ fontSize: 11, color: "#637083", marginTop: 2 }}>
                Empresa cadastrada no BORDO
              </div>
            )}
          </div>
          <div style={{ textAlign: "right", fontSize: 12, color: "#637083" }}>
            <strong style={{ color: "#0A2540" }}>{ordem.codigo}</strong><br />
            Status: {ordem.status}<br />
            Previsao: {ordem.previsao || "-"}
          </div>
        </div>

        <ReportGrid>
          <ReportBox title="Cliente" rows={[
            ["Nome", cliente.nome || ordem.cliente || "-"],
            ["Documento", cliente.documento || "-"],
            ["Telefone", cliente.telefone || "-"],
            ["Email", cliente.email || "-"],
          ]} />
          <ReportBox title="Embarcacao" rows={[
            ["Nome", embarcacao.nome || ordem.embarcacao || "-"],
            ["Tipo", embarcacao.tipo || "-"],
            ["Marca/modelo", [embarcacao.marca, embarcacao.modelo].filter(Boolean).join(" ") || "-"],
            ["Registro", embarcacao.registro || "-"],
          ]} />
          <ReportBox title="Local" rows={[
            ["Marina/local", ordem.local || "-"],
            ["Previsao", ordem.previsao || "-"],
            ["Responsavel", ordem.responsavel || "-"],
          ]} />
        </ReportGrid>

        <div>
          <h3 style={reportTitleStyle}>Servico</h3>
          <p style={{ fontSize: 13, lineHeight: 1.5 }}>{ordem.descricao || "Sem descricao informada."}</p>
          <div style={{ marginTop: 8, fontSize: 12, color: "#637083" }}>
            Responsavel: {ordem.responsavel || "-"} · Tarefas concluidas: {taskDone}/{tarefas.length}
          </div>
        </div>

        <div>
          <h3 style={reportTitleStyle}>Tarefas</h3>
          <div style={{ display: "grid", gap: 6 }}>
            {tarefas.length === 0 && <span style={reportMutedStyle}>Nenhuma tarefa cadastrada.</span>}
            {tarefas.map((item) => (
              <div key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, borderBottom: "1px solid #edf1f5", paddingBottom: 5, fontSize: 12 }}>
                <span>{item.tarefa}</span>
                <strong>{Number(item.done) ? "Concluida" : "Pendente"}</strong>
              </div>
            ))}
          </div>
        </div>

        <ReportPhotos title="Fotos antes" fotos={fotosPorTipo.antes} />
        <ReportPhotos title="Fotos depois" fotos={fotosPorTipo.depois} />
        <ReportPhotos title="Outras fotos e documentos" fotos={[...fotosPorTipo.durante, ...fotosPorTipo.documento, ...fotosPorTipo.geral]} />

        <div>
          <h3 style={reportTitleStyle}>Orcamento</h3>
          <div style={{ display: "grid", gap: 6 }}>
            {(orcamento?.itens || []).length === 0 && <span style={reportMutedStyle}>Nenhum item financeiro cadastrado.</span>}
            {(orcamento?.itens || []).map((item) => (
              <div key={item.id} style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 12, borderBottom: "1px solid #edf1f5", paddingBottom: 5, fontSize: 12 }}>
                <span>{item.descricao} · {Number(item.quantidade)} {item.unidade}</span>
                <strong>{money(item.total)}</strong>
              </div>
            ))}
          </div>
          <div style={{ display: "grid", justifyContent: "end", gap: 4, marginTop: 10, fontSize: 12 }}>
            <span>Subtotal: <strong>{money(orcamento?.subtotal)}</strong></span>
            <span>Desconto: <strong>{money(orcamento?.desconto)}</strong></span>
            <span>Acrescimo: <strong>{money(orcamento?.acrescimo)}</strong></span>
            <span style={{ fontSize: 15 }}>Total: <strong>{money(orcamento?.total)}</strong></span>
          </div>
        </div>

        <div style={{ border: "1px solid #d9e1ea", borderRadius: 10, padding: 12 }}>
          <h3 style={reportTitleStyle}>Aceite do cliente</h3>
          {Number(ordem.relatorio_aceito) ? (
            <div style={{ fontSize: 13 }}>Aceito por <strong>{ordem.relatorio_aceito_por || cliente.nome || ordem.cliente}</strong> em {String(ordem.relatorio_aceito_em || "").slice(0, 16).replace("T", " ")}</div>
          ) : (
            <span style={reportMutedStyle}>Aguardando aceite do cliente.</span>
          )}
          <div style={{ marginTop: 26, borderTop: "1px solid #162033", width: 260, paddingTop: 6, fontSize: 12 }}>
            Assinatura / aceite
          </div>
        </div>
      </div>

      <div className="bordo-report-actions" style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 8, alignItems: "center" }}>
        <input value={acceptName} onChange={(event) => onAcceptName(event.target.value)} placeholder="Nome de quem aceitou" style={inputStyle} />
        <button type="button" onClick={onAccept} style={primarySmallButton}>Registrar aceite</button>
      </div>
    </section>
  );
}

function ReportGrid({ children }) {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 12 }}>{children}</div>;
}

function ReportBox({ title, rows }) {
  return (
    <div style={{ border: "1px solid #d9e1ea", borderRadius: 10, padding: 12 }}>
      <h3 style={reportTitleStyle}>{title}</h3>
      <div style={{ display: "grid", gap: 5 }}>
        {rows.map(([label, value]) => (
          <div key={label} style={{ display: "grid", gridTemplateColumns: "92px 1fr", gap: 8, fontSize: 12 }}>
            <span style={{ color: "#637083" }}>{label}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
    </div>
  );
}

function ReportPhotos({ title, fotos }) {
  return (
    <div>
      <h3 style={reportTitleStyle}>{title}</h3>
      {fotos.length === 0 && <span style={reportMutedStyle}>Nenhuma foto nesta categoria.</span>}
      {fotos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          {fotos.map((foto) => (
            <figure key={foto.id} style={{ margin: 0, border: "1px solid #d9e1ea", borderRadius: 10, overflow: "hidden" }}>
              <img src={foto.url} alt={foto.legenda || title} style={{ width: "100%", height: 120, objectFit: "cover", display: "block" }} />
              <figcaption style={{ padding: 8, fontSize: 11, color: "#637083" }}>{foto.legenda || foto.categoria || "Foto"}</figcaption>
            </figure>
          ))}
        </div>
      )}
    </div>
  );
}

function HistoryPanel({ title, subtitle, ordens, limpezas = [], onClose }) {
  return (
    <section style={{
      ...panelStyle,
      position: "fixed",
      left: 12,
      right: 12,
      bottom: 84,
      zIndex: 40,
      display: "grid",
      gap: 12,
      maxHeight: "70vh",
      overflowY: "auto",
      boxShadow: "0 24px 80px rgba(0,0,0,0.55)",
      borderColor: "rgba(35, 210, 226, 0.35)",
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div>
          <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>{title}</div>
          <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
            {subtitle} · {ordens.length} OS · {limpezas.length} limpeza(s)
          </div>
        </div>
        <button type="button" onClick={onClose} style={ghostButton}>Fechar</button>
      </div>

      {ordens.length === 0 && limpezas.length === 0 && (
        <StateMessage title="Sem historico ainda" body="Quando uma OS ou limpeza for registrada para este cadastro, ela aparece aqui." compact />
      )}

      {limpezas.length > 0 && (
        <div style={{ display: "grid", gap: 8 }}>
          <div style={{ color: C.aqua, fontSize: 11, fontWeight: 900, letterSpacing: 1.3, textTransform: "uppercase" }}>Limpezas registradas</div>
          {limpezas.map((limpeza) => {
            const progress = orderProgress(limpeza);
            return (
              <div key={`limpeza-${limpeza.id}`} style={{ background: "rgba(35,210,226,0.07)", border: "1px solid rgba(35,210,226,0.14)", borderRadius: 12, padding: 12 }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 800, color: C.white }}>{limpeza.codigo}</div>
                    <div style={{ fontSize: 12, color: "rgba(255,255,255,0.42)" }}>
                      {dateKey(limpeza.concluido_em || limpeza.criado_em) || "Sem data"} · {limpeza.responsavel || "Sem responsavel"}
                    </div>
                  </div>
                  <StatusBadge status={limpeza.status} />
                </div>
                {limpeza.observacao && <p style={{ color: "rgba(255,255,255,0.62)", fontSize: 12, margin: "8px 0" }}>{limpeza.observacao}</p>}
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  <span style={tagStyle}>Limpeza</span>
                  <span style={tagStyle}>{progress.done}/{progress.total} itens</span>
                  <span style={tagStyle}>{Number(limpeza.fotos || 0)} foto(s)</span>
                  <span style={tagStyle}>{limpeza.local || "Sem local"}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {ordens.length > 0 && (
        <div style={{ color: C.gold, fontSize: 11, fontWeight: 900, letterSpacing: 1.3, textTransform: "uppercase" }}>Ordens de servico</div>
      )}

      {ordens.map((os) => (
        <div key={os.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 800, color: C.white }}>{os.codigo}</div>
              <div style={{ fontSize: 12, color: "rgba(255,255,255,0.42)" }}>
                {os.embarcacao} · {os.cliente || "Cliente nao informado"}
              </div>
              {os.local && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.36)", marginTop: 3 }}>Local: {os.local}</div>}
            </div>
            <StatusBadge status={os.status} />
          </div>
          {os.descricao && <p style={{ color: "rgba(255,255,255,0.62)", fontSize: 12, margin: "8px 0" }}>{os.descricao}</p>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <span style={tagStyle}>{os.tipo || "Servico"}</span>
            <span style={tagStyle}>{os.prioridade || "normal"}</span>
            <span style={tagStyle}>{os.responsavel || "Sem responsavel"}</span>
            <span style={tagStyle}>{os.criado_em ? String(os.criado_em).slice(0, 10) : "Sem data"}</span>
          </div>
        </div>
      ))}
    </section>
  );
}

function AgendaSection({ title, items, empty, muted = false, onEdit }) {
  return (
    <section style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ color: muted ? "rgba(255,255,255,0.42)" : C.white, fontWeight: 800, fontFamily: fonts.display }}>{title}</div>
        <span style={{ color: "rgba(255,255,255,0.35)", fontSize: 12 }}>{items.length} OS</span>
      </div>
      {items.length === 0 && <StateMessage title={empty} body="A agenda muda conforme a previsao das ordens de servico." compact />}
      <div className="bordo-list-grid">
        {items.map((os) => <AgendaCard key={os.id} os={os} muted={muted} onEdit={onEdit} />)}
      </div>
    </section>
  );
}

function AgendaCard({ os, muted, onEdit }) {
  const today = todayKey();
  const due = dateKey(os.previsao);
  const delta = daysBetween(today, due);
  const progress = orderProgress(os);
  const overdue = !isClosedOrder(os) && due && due < today;
  const dueToday = !isClosedOrder(os) && due === today;
  const dueLabel = overdue
    ? `${Math.abs(delta)} dia(s) em atraso`
    : dueToday
      ? "Vence hoje"
      : delta != null && delta > 0
        ? `Em ${delta} dia(s)`
        : due || "Sem data";
  const dueColor = overdue ? C.rust : dueToday ? C.gold : C.aqua;

  return (
    <div style={{
      background: "rgba(255,255,255,0.05)",
      border: `1px solid ${overdue ? "rgba(192,57,43,0.42)" : dueToday ? "rgba(243,156,18,0.34)" : "rgba(255,255,255,0.07)"}`,
      borderRadius: 14,
      padding: 14,
      marginBottom: 10,
      opacity: muted ? 0.7 : 1,
    }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 8 }}>
        <div>
          <div style={{ fontSize: 14, color: C.white, fontWeight: 800 }}>{os.codigo}</div>
          <div style={{ fontSize: 12, color: "rgba(255,255,255,0.45)" }}>{dateKey(os.previsao)} · {os.embarcacao}</div>
          {os.local && <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", marginTop: 3 }}>Local: {os.local}</div>}
        </div>
        <StatusBadge status={os.status} />
      </div>
      <div style={{ fontSize: 12, color: "rgba(255,255,255,0.62)", marginBottom: 8 }}>
        {os.cliente || "Cliente nao informado"} · {os.responsavel || "Sem responsavel"}
      </div>
      {os.descricao && <p style={{ color: "rgba(255,255,255,0.58)", fontSize: 12, marginBottom: 8 }}>{os.descricao}</p>}
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <span style={tagStyle}>{os.tipo || "Servico"}</span>
        <span style={{ ...tagStyle, color: ["urgente", "alta"].includes(os.prioridade) ? C.gold : "rgba(255,255,255,0.5)" }}>{os.prioridade || "normal"}</span>
        <span style={{ ...tagStyle, color: dueColor }}>{dueLabel}</span>
        <span style={tagStyle}>{progress.done}/{progress.total} tarefas</span>
      </div>
      <div style={{ height: 6, borderRadius: 99, background: "rgba(255,255,255,0.10)", overflow: "hidden", marginTop: 10 }}>
        <div style={{ width: `${progress.percent}%`, height: "100%", borderRadius: 99, background: progress.percent === 100 ? C.green : C.aqua }} />
      </div>
      {onEdit && (
        <button type="button" onClick={() => onEdit(os)} style={{ ...ghostButton, width: "100%", marginTop: 10 }}>
          Editar OS
        </button>
      )}
    </div>
  );
}

function PhotoPanel({ panel, form, message, saving, onClose, onSubmit, onFile, onChange }) {
  const title = panel.tipo === "ordem"
    ? `Fotos da ${panel.item.codigo}`
    : panel.tipo === "limpeza"
      ? `Fotos da limpeza ${panel.item.embarcacao || panel.item.codigo}`
      : `Fotos de ${panel.item.nome}`;

  return (
    <section style={{ ...panelStyle, display: "grid", gap: 12, marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start" }}>
        <div>
          <div style={{ fontFamily: fonts.display, color: C.white, fontWeight: 800 }}>{title}</div>
          <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 12, marginTop: 3 }}>
            {panel.fotos.length} foto(s) cadastrada(s)
          </div>
        </div>
        <button type="button" onClick={onClose} style={ghostButton}>Fechar</button>
      </div>

      {message && <InlineMessage tone={/sucesso|pronta|compactando/i.test(message) ? "success" : "error"}>{message}</InlineMessage>}

      <form onSubmit={onSubmit} style={{ display: "grid", gap: 10 }}>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: 10 }}>
          <Field label="Foto">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <label style={{ ...primarySmallButton, textAlign: "center", cursor: "pointer" }}>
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
          </Field>
          <Field label="Categoria">
            <select value={form.categoria} onChange={(event) => onChange("categoria", event.target.value)} style={inputStyle}>
              {photoCategories.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Legenda">
          <input value={form.legenda} onChange={(event) => onChange("legenda", event.target.value)} style={inputStyle} placeholder="Ex.: antes do polimento" />
        </Field>
        {form.url && (
          <img src={form.url} alt="Preview da foto" style={{ width: 140, height: 100, objectFit: "cover", borderRadius: 12, border: "1px solid rgba(255,255,255,0.12)" }} />
        )}
        <button type="submit" disabled={saving} style={primarySmallButton}>{saving ? "Salvando..." : "Salvar foto"}</button>
      </form>

      {panel.fotos.length === 0 && <StateMessage title="Nenhuma foto ainda" body="Anexe fotos para registrar antes, durante, depois ou documentos." compact />}
      {panel.fotos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 10 }}>
          {panel.fotos.map((foto) => (
            <div key={foto.id} style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 8 }}>
              <img src={foto.url} alt={foto.legenda || "Foto"} style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 10 }} />
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                <span style={tagStyle}>{foto.categoria || "geral"}</span>
              </div>
              {foto.legenda && <div style={{ color: "rgba(255,255,255,0.58)", fontSize: 11, marginTop: 6 }}>{foto.legenda}</div>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

const panelStyle = {
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.08)",
  borderRadius: 16,
  padding: 16,
};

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

const primarySmallButton = {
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

const tagStyle = {
  fontSize: 10,
  background: "rgba(255,255,255,0.08)",
  borderRadius: 5,
  padding: "2px 7px",
  color: "rgba(255,255,255,0.5)",
};

const miniMetricStyle = {
  background: "rgba(255,255,255,0.05)",
  borderRadius: 10,
  padding: 10,
  display: "grid",
  gap: 4,
  color: "rgba(255,255,255,0.45)",
  fontSize: 11,
};

const reportTitleStyle = {
  margin: "0 0 8px",
  color: "#0A2540",
  fontFamily: fonts.display,
  fontSize: 14,
  fontWeight: 900,
};

const reportMutedStyle = {
  color: "#637083",
  fontSize: 12,
};
