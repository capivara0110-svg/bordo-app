import React, { useEffect, useState } from "react";
import Header from "../components/Header.jsx";
import { api } from "../services/api.js";
import { C, fonts } from "../styles/theme.js";

const statusLabels = {
  trialing: "Teste",
  pending: "Pendente",
  active: "Ativa",
  past_due: "Inadimplente",
  unpaid: "Nao paga",
  canceled: "Cancelada",
  blocked: "Bloqueada",
};

const planLabels = {
  trial: "Gratuito/teste",
  gratis: "Gratuito",
  profissional: "Profissional",
  empresa: "Empresa/equipe",
};

export default function AdminBordo({ onBack }) {
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const loadData = async () => {
    setLoading(true);
    setError("");
    try {
      setCompanies(await api.assinaturas.platformAdmin());
    } catch (requestError) {
      setError(requestError.message || "Nao foi possivel carregar o admin BORDO");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const updateCompany = async (empresaId, dados) => {
    setError("");
    setMessage("");
    try {
      const updated = await api.assinaturas.atualizarPlatformAdmin(empresaId, dados);
      setCompanies((current) => current.map((company) => (
        company.id === empresaId ? updated : company
      )));
      setMessage("Empresa atualizada no admin BORDO.");
    } catch (requestError) {
      setError(requestError.message || "Nao foi possivel atualizar a empresa");
    }
  };

  const totals = {
    active: companies.filter((company) => company.assinatura?.ativo).length,
    blocked: companies.filter((company) => ["blocked", "past_due", "unpaid"].includes(company.billing_status)).length,
    trial: companies.filter((company) => company.plano === "trial").length,
  };

  return (
    <main className="bordo-app-screen bordo-no-sidebar" style={{ minHeight: "100vh", background: C.ocean, maxWidth: 980, margin: "0 auto", paddingBottom: 32 }}>
      <Header title="Admin BORDO" sub="Plataforma, empresas e cobranca" onBack={onBack} color={C.gold} />

      <div className="bordo-page-body" style={{ padding: "8px 16px 24px" }}>
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone="success">{message}</Alert>}

        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 10, marginBottom: 16 }}>
          <Metric label="Empresas" value={companies.length} color={C.aqua} />
          <Metric label="Ativas" value={totals.active} color={C.green} />
          <Metric label="Teste gratuito" value={totals.trial} color={C.gold} />
          <Metric label="Risco" value={totals.blocked} color="#ffaaa2" />
        </section>

        {loading && <StateMessage>Carregando empresas...</StateMessage>}
        {!loading && companies.length === 0 && <StateMessage>Nenhuma empresa cadastrada.</StateMessage>}

        <section style={{ display: "grid", gap: 10 }}>
          {companies.map((company) => (
            <article key={company.id} style={cardStyle}>
              <div style={{ minWidth: 0 }}>
                <div style={{ color: C.white, fontWeight: 900, fontSize: 15 }}>{company.nome}</div>
                <div style={{ color: "rgba(255,255,255,0.42)", fontSize: 11, marginTop: 3 }}>
                  #{company.id} - {company.slug} - criada em {String(company.criado_em || "").slice(0, 10)}
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 }}>
                  <span style={tagStyle}>{planLabels[company.plano] || company.plano}</span>
                  <span style={{
                    ...tagStyle,
                    color: company.assinatura?.ativo ? C.green : "#ffaaa2",
                    borderColor: company.assinatura?.ativo ? "rgba(39,174,96,0.24)" : "rgba(255,170,162,0.24)",
                  }}>
                    {statusLabels[company.billing_status] || company.billing_status || "Teste"}
                  </span>
                  <span style={tagStyle}>{company.assinatura?.uso?.usuarios || 0}/{company.assinatura?.limites?.usuarios ?? "sem limite"} usuarios</span>
                  <span style={tagStyle}>{company.assinatura?.uso?.ordensMes || 0}/{company.assinatura?.limites?.ordensMes ?? "sem limite"} OS/mes</span>
                </div>
              </div>

              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "flex-end" }}>
                <button type="button" onClick={() => updateCompany(company.id, { plano: "profissional", billing_status: "active", ativo: 1 })} style={ghostButton}>
                  Ativar Pro
                </button>
                <button type="button" onClick={() => updateCompany(company.id, { plano: "empresa", billing_status: "active", ativo: 1 })} style={ghostButton}>
                  Ativar Empresa/equipe
                </button>
                <button type="button" onClick={() => updateCompany(company.id, { billing_status: "past_due", ativo: 1 })} style={ghostButton}>
                  Inadimplente
                </button>
                <button type="button" onClick={() => updateCompany(company.id, { billing_status: "blocked", ativo: 1 })} style={dangerButton}>
                  Bloquear
                </button>
              </div>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value, color }) {
  return (
    <div style={{ background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.07)", borderRadius: 14, padding: 14 }}>
      <div style={{ color, fontSize: 10, fontWeight: 900, letterSpacing: 1.4, textTransform: "uppercase" }}>{label}</div>
      <div style={{ color: C.white, fontSize: 24, fontWeight: 900, marginTop: 5 }}>{value}</div>
    </div>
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

const cardStyle = {
  background: "rgba(255,255,255,0.06)",
  border: "1px solid rgba(255,255,255,0.07)",
  borderRadius: 16,
  padding: 16,
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
  gap: 16,
  alignItems: "center",
};

const tagStyle = {
  border: "1px solid rgba(255,255,255,0.10)",
  background: "rgba(255,255,255,0.055)",
  borderRadius: 999,
  padding: "5px 8px",
  color: "rgba(255,255,255,0.60)",
  fontSize: 10,
  fontWeight: 800,
};

const ghostButton = {
  border: "1px solid rgba(255,255,255,0.12)",
  borderRadius: 10,
  background: "rgba(255,255,255,0.05)",
  color: "rgba(255,255,255,0.72)",
  padding: "9px 11px",
  fontWeight: 800,
  cursor: "pointer",
};

const dangerButton = {
  ...ghostButton,
  color: "#ffaaa2",
  borderColor: "rgba(255,170,162,0.22)",
};
