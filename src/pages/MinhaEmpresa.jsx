import React, { useEffect, useState } from "react";
import Header from "../components/Header.jsx";
import { api } from "../services/api.js";
import { C, fonts } from "../styles/theme.js";

const metricLabels = {
  usuarios: "Usuarios",
  ordensMes: "OS no mes",
  diarioMes: "Diario no mes",
};

const billingStatusLabels = {
  trialing: "Teste",
  pending: "Pendente",
  active: "Ativa",
  past_due: "Inadimplente",
  unpaid: "Nao paga",
  canceled: "Cancelada",
  blocked: "Bloqueada",
};

const emptyCompanyForm = {
  nome: "",
  documento: "",
  telefone: "",
  email: "",
  endereco: "",
  logo_url: "",
};

export default function MinhaEmpresa({ profile, onBack, onLegal, onPlatformAdmin }) {
  const [company, setCompany] = useState(null);
  const [companyForm, setCompanyForm] = useState(emptyCompanyForm);
  const [loading, setLoading] = useState(true);
  const [savingCompany, setSavingCompany] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [checkout, setCheckout] = useState(null);
  const [view, setView] = useState("cadastro");

  const canManage = ["proprietario", "gestor"].includes(profile?.accessRole);

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      const companyData = await api.empresa.dados();
      setCompany(companyData);
      setCompanyForm(toCompanyForm(companyData));
    } catch (requestError) {
      setError(requestError.message || "Nao foi possivel carregar a empresa");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateCompanyForm = (field, value) => {
    setCompanyForm((current) => ({ ...current, [field]: value }));
    setError("");
    setMessage("");
  };

  const saveCompany = async (event) => {
    event.preventDefault();
    setSavingCompany(true);
    setError("");
    setMessage("");
    try {
      const updated = await api.empresa.atualizar(companyForm);
      setCompany(updated);
      setCompanyForm(toCompanyForm(updated));
      setMessage("Dados da empresa atualizados.");
    } catch (requestError) {
      setError(requestError.message || "Nao foi possivel atualizar os dados da empresa");
    } finally {
      setSavingCompany(false);
    }
  };

  const createCheckout = async (plano) => {
    setError("");
    setMessage("");
    try {
      const data = await api.assinaturas.checkout({ plano, provider: "mercadopago" });
      setCheckout(data);
      setMessage("Link de assinatura Mercado Pago criado com seguranca para o BORDO.");
    } catch (requestError) {
      setError(requestError.message || "Nao foi possivel criar checkout");
    }
  };

  const assinatura = company?.assinatura;
  const usageEntries = assinatura ? Object.entries(metricLabels).map(([key, label]) => ({
    key,
    label,
    used: assinatura.uso?.[key] || 0,
    limit: assinatura.limites?.[key],
  })) : [];
  const usageRisk = usageEntries.filter((item) => (
    item.limit !== null
    && item.limit !== undefined
    && item.used >= item.limit
  )).length;
  const companyComplete = Boolean(company?.nome && company?.documento && company?.telefone && company?.email);
  const views = canManage
    ? [["cadastro", "Cadastro"], ["uso", "Uso"], ["assinatura", "Assinatura"], ["legal", "Legal"]]
    : [["cadastro", "Empresa"], ["legal", "Legal"]];

  return (
    <main className="bordo-app-screen bordo-no-sidebar" style={{ minHeight: "100vh", background: C.ocean, maxWidth: 720, margin: "0 auto", paddingBottom: 32 }}>
      <Header title="Minha Empresa" sub="Dados, plano e cobranca do BORDO" onBack={onBack} color={C.green} />

      <div className="bordo-page-body" style={{ padding: "8px 16px 24px" }}>
        {loading && <StateMessage>Carregando empresa...</StateMessage>}
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        {!loading && company && (
          <>
            <section style={{ ...cardStyle, alignItems: "stretch", display: "grid", gap: 12 }}>
              <div>
                <div style={eyebrowStyle}>Organizacao</div>
                <h1 style={{ fontFamily: fonts.display, color: C.white, fontSize: 22, marginTop: 3 }}>
                  {company.nome}
                </h1>
                <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, marginTop: 4 }}>
                  {company.slug}
                </div>
              </div>
              {canManage ? (
                <div style={{ textAlign: "right" }}>
                  <div style={{ ...eyebrowStyle, color: C.gold }}>Plano atual</div>
                  <div style={{ color: C.white, fontWeight: 800, textTransform: "capitalize", marginTop: 5 }}>
                    {company.assinatura?.nome || company.plano}
                  </div>
                  <div style={{
                    color: company.assinatura?.ativo ? C.green : "#ffaaa2",
                    fontSize: 11,
                    marginTop: 4,
                  }}>
                    {company.assinatura?.ativo ? trialText(company.assinatura) : "Plano inativo"}
                  </div>
                </div>
              ) : (
                <div style={{ textAlign: "right" }}>
                  <div style={{ ...eyebrowStyle, color: C.green }}>Acesso</div>
                  <div style={{ color: C.white, fontWeight: 800, marginTop: 5 }}>
                    Funcionario
                  </div>
                  <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 4 }}>
                    Tarefas atribuidas
                  </div>
                </div>
              )}

              <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: 8 }}>
                <Metric label="Plano" value={company.assinatura?.nome || company.plano || "-"} color={C.aqua} />
                <Metric label="Status" value={billingStatusLabels[company.assinatura?.billing_status] || company.assinatura?.billing_status || "Teste"} color={company.assinatura?.ativo ? C.green : "#ffaaa2"} />
                <Metric label="Cadastro" value={companyComplete ? "OK" : "Pendente"} color={companyComplete ? C.green : C.gold} />
                <Metric label="Limites" value={usageRisk ? `${usageRisk} alerta(s)` : "OK"} color={usageRisk ? C.rust : C.green} />
              </div>

              <div style={{ display: "flex", gap: 8, overflowX: "auto", paddingBottom: 4 }}>
                {views.map(([id, label]) => {
                  const active = view === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setView(id)}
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

            {canManage && view === "cadastro" && (
              <form onSubmit={saveCompany} style={{ ...cardStyle, alignItems: "stretch", display: "grid", gap: 12, marginTop: 12, borderColor: companyComplete ? "rgba(255,255,255,0.07)" : "rgba(247,181,80,0.32)" }}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <div>
                    <div style={eyebrowStyle}>Cadastro da empresa</div>
                    <h2 style={{ fontFamily: fonts.display, color: C.white, fontSize: 18, marginTop: 3 }}>
                      Identidade no BORDO
                    </h2>
                  </div>
                  {companyForm.logo_url && (
                    <img
                      src={companyForm.logo_url}
                      alt={companyForm.nome || "Logo da empresa"}
                      style={{ width: 52, height: 52, borderRadius: 12, objectFit: "cover", border: "1px solid rgba(255,255,255,0.12)" }}
                    />
                  )}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
                  <Field label="Nome da empresa">
                    <input required value={companyForm.nome} onChange={(event) => updateCompanyForm("nome", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="CNPJ ou documento">
                    <input value={companyForm.documento} onChange={(event) => updateCompanyForm("documento", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="Telefone">
                    <input value={companyForm.telefone} onChange={(event) => updateCompanyForm("telefone", event.target.value)} style={inputStyle} />
                  </Field>
                  <Field label="E-mail comercial">
                    <input type="email" value={companyForm.email} onChange={(event) => updateCompanyForm("email", event.target.value)} style={inputStyle} />
                  </Field>
                </div>
                <Field label="Endereco">
                  <input value={companyForm.endereco} onChange={(event) => updateCompanyForm("endereco", event.target.value)} style={inputStyle} />
                </Field>
                <Field label="Logo da empresa">
                  <input value={companyForm.logo_url} onChange={(event) => updateCompanyForm("logo_url", event.target.value)} placeholder="https://..." style={inputStyle} />
                </Field>
                <button type="submit" disabled={savingCompany} style={smallPrimaryButton}>
                  {savingCompany ? "Salvando..." : "Salvar dados da empresa"}
                </button>
              </form>
            )}

            {view === "cadastro" && profile.platformAdmin && (
              <section style={{ ...cardStyle, marginTop: 12, borderColor: "rgba(247,181,80,0.22)", background: "rgba(247,181,80,0.08)" }}>
                <div>
                  <div style={{ ...eyebrowStyle, color: C.gold }}>Admin BORDO</div>
                  <div style={{ color: C.white, fontWeight: 900, marginTop: 4 }}>Painel da plataforma</div>
                  <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, marginTop: 4 }}>
                    Empresas, planos e status comercial ficam separados da operacao do cliente.
                  </div>
                </div>
                <button type="button" onClick={onPlatformAdmin} style={smallPrimaryButton}>Abrir admin</button>
              </section>
            )}

            {canManage && view === "uso" && company.assinatura && (
              <section style={{ ...cardStyle, alignItems: "stretch", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", marginTop: 12 }}>
                {Object.entries(metricLabels).map(([key, label]) => (
                  <PlanMetric
                    key={key}
                    label={label}
                    used={company.assinatura.uso[key]}
                    limit={company.assinatura.limites[key]}
                  />
                ))}
              </section>
            )}

            {canManage && view === "assinatura" && (
            <section style={{ ...cardStyle, alignItems: "stretch", display: "grid", gap: 12, marginTop: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                <div>
                  <div style={eyebrowStyle}>Comercial</div>
                  <h2 style={{ fontFamily: fonts.display, color: C.white, fontSize: 18, marginTop: 3 }}>
                    Assinatura do BORDO
                  </h2>
                  <div style={{ color: "rgba(255,255,255,0.45)", fontSize: 12, marginTop: 4 }}>
                    Cobranca da plataforma: {billingStatusLabels[company.assinatura?.billing_status] || company.assinatura?.billing_status || "Teste"}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <button type="button" onClick={() => createCheckout("profissional")} style={smallPrimaryButton}>Profissional</button>
                  <button type="button" onClick={() => createCheckout("marina_essencial")} style={ghostButton}>Marina Essencial</button>
                  <button type="button" onClick={() => createCheckout("marina_pro")} style={ghostButton}>Marina Pro</button>
                  <button type="button" onClick={() => createCheckout("empresa")} style={ghostButton}>Empresa</button>
                </div>
              </div>
              {company.assinatura?.limites && (
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 8 }}>
                  <Metric label="Storage fotos" value={formatStorage(company.assinatura.limites.storageFotosMb)} color={C.aqua} />
                  <Metric label="Retencao fotos" value={formatMonths(company.assinatura.limites.fotosRetencaoMeses)} color={C.gold} />
                  <Metric label="Retencao OS" value={`${company.assinatura.limites.osRetencaoAnos || 5} anos`} color={C.green} />
                  <Metric label="Usuarios" value={formatLimit(company.assinatura.limites.usuarios)} color={C.aqua} />
                </div>
              )}
              {checkout && (
                <div style={{ background: "rgba(255,255,255,0.05)", borderRadius: 12, padding: 12 }}>
                  <div style={{ color: C.white, fontSize: 12, fontWeight: 800 }}>Link de assinatura preparado</div>
                  <input readOnly value={checkout.checkout_url} style={{ ...inputStyle, width: "100%", marginTop: 8 }} />
                  <button type="button" onClick={() => { window.location.href = checkout.checkout_url; }} style={{ ...smallPrimaryButton, marginTop: 8 }}>Abrir Mercado Pago</button>
                </div>
              )}
            </section>
            )}

            {view === "legal" && (
            <section style={{ ...cardStyle, marginTop: 12 }}>
              <div>
                <div style={eyebrowStyle}>Legal</div>
                <div style={{ color: C.white, fontWeight: 800, marginTop: 4 }}>Termos, privacidade e LGPD</div>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button type="button" onClick={() => onLegal?.("privacidade")} style={ghostButton}>Privacidade</button>
                <button type="button" onClick={() => onLegal?.("termos")} style={ghostButton}>Termos</button>
              </div>
            </section>
            )}
          </>
        )}
      </div>
    </main>
  );
}

function toCompanyForm(company) {
  return {
    nome: company?.nome || "",
    documento: company?.documento || "",
    telefone: company?.telefone || "",
    email: company?.email || "",
    endereco: company?.endereco || "",
    logo_url: company?.logo_url || "",
  };
}

function formatLimit(value) {
  return value === null || value === undefined ? "Uso justo" : String(value);
}

function formatStorage(value) {
  if (!value && value !== 0) return "Uso justo";
  return value >= 1000 ? `${Math.round(value / 1000)} GB` : `${value} MB`;
}

function formatMonths(value) {
  if (!value) return "-";
  return value >= 12 ? `${Math.round(value / 12)} anos` : `${value} mes(es)`;
}

function Field({ label, children }) {
  return (
    <label style={{ display: "grid", gap: 6, color: "rgba(255,255,255,0.65)", fontSize: 11, fontWeight: 700 }}>
      {label}
      {children}
    </label>
  );
}

function Alert({ tone, children }) {
  const success = tone === "success";
  return (
    <div role={success ? "status" : "alert"} style={{
      padding: "11px 13px",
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

function StateMessage({ children }) {
  return <div style={{ padding: 40, color: "rgba(255,255,255,0.4)", textAlign: "center" }}>{children}</div>;
}

function Metric({ label, value, color }) {
  return (
    <div style={{ background: "rgba(255,255,255,0.045)", borderRadius: 10, padding: 10, minWidth: 0 }}>
      <div style={{ color, fontSize: 9, fontWeight: 900, letterSpacing: 1.1, textTransform: "uppercase" }}>{label}</div>
      <div style={{ color: C.white, fontSize: 13, fontWeight: 900, marginTop: 4, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{value}</div>
    </div>
  );
}

function PlanMetric({ label, used, limit }) {
  const unlimited = limit === null || limit === undefined;
  const percent = unlimited ? 8 : Math.min((used / Math.max(limit, 1)) * 100, 100);
  const isFull = !unlimited && used >= limit;

  return (
    <div>
      <div style={{ ...eyebrowStyle, color: isFull ? "#ffaaa2" : C.aqua }}>{label}</div>
      <div style={{ color: C.white, fontSize: 18, fontWeight: 800, marginTop: 5 }}>
        {used}<span style={{ color: "rgba(255,255,255,0.38)", fontSize: 12 }}>/{unlimited ? "ilimitado" : limit}</span>
      </div>
      <div style={{ height: 6, borderRadius: 999, background: "rgba(255,255,255,0.08)", marginTop: 9, overflow: "hidden" }}>
        <div style={{
          width: `${percent}%`,
          height: "100%",
          borderRadius: 999,
          background: isFull ? "#ffaaa2" : C.aqua,
        }} />
      </div>
    </div>
  );
}

function trialText(assinatura) {
  if (assinatura.plano !== "trial") return "Conta ativa";
  if (!assinatura.trial_termina_em) return "Teste ativo";

  const diff = new Date(assinatura.trial_termina_em).getTime() - Date.now();
  const days = Math.ceil(diff / 86400000);
  if (days <= 0) return "Teste expirado";
  return `${days} dias de teste`;
}

const cardStyle = {
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.07)",
  borderRadius: 16,
  padding: 16,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 14,
};

const eyebrowStyle = {
  color: C.aqua,
  fontSize: 10,
  fontWeight: 800,
  letterSpacing: 1.8,
  textTransform: "uppercase",
};

const inputStyle = {
  border: "1px solid rgba(255,255,255,0.12)",
  background: "rgba(255,255,255,0.08)",
  color: C.white,
  borderRadius: 10,
  padding: "10px 11px",
  outline: "none",
};

const smallPrimaryButton = {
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
  padding: "10px 14px",
  fontWeight: 700,
  cursor: "pointer",
};
