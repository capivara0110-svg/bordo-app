import React, { useState, useEffect } from "react";
import { C, fonts } from "./styles/theme.js";
import { api } from "./services/api.js";
import { PERFIS_SISTEMA } from "./data/mock.js";
import Landing from "./pages/Landing.jsx";
import Login from "./pages/Login.jsx";
import NauticoPro from "./pages/NauticoPro.jsx";
import GestorMarina from "./pages/GestorMarina.jsx";
import Notificacoes from "./pages/Notificacoes.jsx";
import TelasSuporte from "./pages/TelasSuporte.jsx";
import MinhaEmpresa from "./pages/MinhaEmpresa.jsx";
import Legal from "./pages/Legal.jsx";
import AceitarConvite from "./pages/AceitarConvite.jsx";
import AdminBordo from "./pages/AdminBordo.jsx";

function buildProfile(user) {
  const perfilId = ["marinheiro", "marinharia", "tecnico", "gestor"].includes(user.perfil)
    ? user.perfil
    : "marinheiro";
  const perfilData = PERFIS_SISTEMA.find((item) => item.id === perfilId) || PERFIS_SISTEMA[0];

  return {
    ...perfilData,
    user: {
      name: user.nome,
      role: user.cargo || perfilData.user?.role,
      vessel: user.embarcacao || perfilData.user?.vessel,
    },
    userId: user.id,
    email: user.email,
    company: {
      id: user.empresa_id,
      name: user.empresa_nome,
      plan: user.empresa_plano,
    },
    accessRole: user.papel,
    platformAdmin: Boolean(user.platform_admin),
  };
}

export default function App() {
  const initialInviteToken = typeof window !== "undefined"
    ? window.location.pathname.match(/^\/convite\/([^/]+)/)?.[1] || ""
    : "";
  const [screen, setScreen] = useState(initialInviteToken ? "convite" : "landing");
  const [inviteToken, setInviteToken] = useState(initialInviteToken);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [installPrompt, setInstallPrompt] = useState(null);
  const [installDismissed, setInstallDismissed] = useState(() => (
    typeof window !== "undefined" && localStorage.getItem("bordo_install_dismissed") === "1"
  ));
  const [isOnline, setIsOnline] = useState(() => (
    typeof navigator === "undefined" ? true : navigator.onLine
  ));

  useEffect(() => {
    const token = localStorage.getItem("bordo_token");

    async function restoreSession() {
      if (!token) {
        setLoading(false);
        return;
      }

      try {
        const user = await api.me();
        const restoredProfile = buildProfile(user);
        setProfile(restoredProfile);
        localStorage.setItem("bordo_profile", JSON.stringify(restoredProfile));
        if (!initialInviteToken) setScreen("home");
      } catch {
        localStorage.removeItem("bordo_token");
        localStorage.removeItem("bordo_profile");
      } finally {
        setLoading(false);
      }
    }

    restoreSession();
  }, []);

  useEffect(() => {
    const handleBeforeInstall = (event) => {
      event.preventDefault();
      setInstallPrompt(event);
      setInstallDismissed(localStorage.getItem("bordo_install_dismissed") === "1");
    };
    const handleInstalled = () => {
      setInstallPrompt(null);
      setInstallDismissed(true);
      localStorage.setItem("bordo_install_dismissed", "1");
    };
    const updateConnection = () => setIsOnline(navigator.onLine);

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    window.addEventListener("online", updateConnection);
    window.addEventListener("offline", updateConnection);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
      window.removeEventListener("online", updateConnection);
      window.removeEventListener("offline", updateConnection);
    };
  }, []);

  const navigate = (s, p) => {
    if (p) {
      setProfile(p);
      localStorage.setItem("bordo_profile", JSON.stringify(p));
    }
    setScreen(s);
  };

  const handleLogin = (userData) => {
    localStorage.setItem("bordo_token", userData.token);
    setInviteToken("");
    navigate("home", buildProfile(userData.user));
  };

  const handleLogout = () => {
    localStorage.removeItem("bordo_token");
    localStorage.removeItem("bordo_profile");
    setProfile(null);
    setScreen("landing");
  };

  const installOnPhone = async () => {
    if (!installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => null);
    setInstallPrompt(null);
  };

  const dismissInstall = () => {
    setInstallDismissed(true);
    localStorage.setItem("bordo_install_dismissed", "1");
  };

  const canUseAdminApp = profile && ["proprietario", "gestor"].includes(profile.accessRole);

  if (loading) {
    return (
      <div style={{
        minHeight: "100vh", background: C.ocean,
        display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 16
      }}>
        <div style={{ fontFamily: fonts.display, fontSize: 32, fontWeight: 800, color: C.aqua }}>BORDO.</div>
        <div style={{ color: "rgba(255,255,255,0.3)", fontSize: 14 }}>Carregando...</div>
      </div>
    );
  }

  return (
    <div>
      <style>{`
        * { margin: 0; padding: 0; box-sizing: border-box; }
        html { background: ${C.ocean}; }
        body { font-family: ${fonts.body}; background: ${C.ocean}; min-height: 100vh; }
        #root { min-height: 100vh; background: ${C.ocean}; }
        input:focus { border-color: ${C.aqua} !important; box-shadow: 0 0 0 3px rgba(23,168,189,0.15); }
        button:active { opacity: 0.85; }
        .bordo-page-body { padding: 16px 16px 140px; }
        .bordo-card-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 20px; }
        .bordo-list-grid > * { min-width: 0; }
        .bordo-desktop-only { display: none; }
        .bordo-bottom-nav {
          position: fixed;
          bottom: 0;
          left: 50%;
          transform: translateX(-50%);
          max-width: 480px;
          width: 100%;
          background: rgba(10,37,64,0.96);
          backdrop-filter: blur(12px);
          border-top: 1px solid rgba(255,255,255,0.08);
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 4px;
          padding: 6px;
          padding-bottom: calc(6px + env(safe-area-inset-bottom, 6px));
          z-index: 100;
        }
        .bordo-nav-button {
          min-width: 0;
          min-height: 56px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 2px;
          border-radius: 14px;
          cursor: pointer;
          padding: 6px 4px;
          transition: opacity 0.2s, background 0.2s, border-color 0.2s;
        }
        .bordo-nav-label {
          width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
          font-size: 10px;
          font-weight: 800;
          color: ${C.white};
          text-align: center;
        }
        .bordo-nav-menu {
          position: absolute;
          right: 0;
          bottom: calc(100% + 10px);
          width: min(260px, calc(100vw - 24px));
          background: rgba(8,31,54,0.98);
          border: 1px solid rgba(255,255,255,0.10);
          border-radius: 16px;
          box-shadow: 0 20px 70px rgba(0,0,0,0.34);
          padding: 8px;
          display: grid;
          gap: 4px;
        }
        .bordo-nav-menu-item {
          border: none;
          background: transparent;
          border-radius: 11px;
          padding: 10px;
          display: flex;
          align-items: center;
          gap: 10px;
          cursor: pointer;
          font-size: 13px;
          font-weight: 800;
          text-align: left;
        }
        .bordo-nav-divider {
          height: 1px;
          background: rgba(255,255,255,0.08);
          margin: 4px 2px;
        }
        .bordo-install-banner {
          position: fixed;
          left: 50%;
          bottom: calc(78px + env(safe-area-inset-bottom, 0px));
          transform: translateX(-50%);
          z-index: 150;
          width: min(440px, calc(100vw - 24px));
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px;
          border-radius: 16px;
          border: 1px solid rgba(255,255,255,0.12);
          background: rgba(8,31,54,0.97);
          box-shadow: 0 18px 50px rgba(0,0,0,0.28);
        }
        .bordo-connection-banner {
          position: fixed;
          top: 10px;
          left: 50%;
          transform: translateX(-50%);
          z-index: 180;
          width: min(440px, calc(100vw - 24px));
          border-radius: 12px;
          padding: 10px 12px;
          background: rgba(247,181,80,0.94);
          color: ${C.ocean};
          font-size: 12px;
          font-weight: 900;
          text-align: center;
          box-shadow: 0 12px 34px rgba(0,0,0,0.24);
        }

        @media (min-width: 900px) {
          body { background: radial-gradient(circle at top left, rgba(23,168,189,0.18), transparent 34%), ${C.ocean}; }
          .bordo-app-screen {
            width: min(1180px, calc(100vw - 48px)) !important;
            max-width: none !important;
            margin: 0 auto !important;
            padding: 24px 24px 40px 120px !important;
          }
          .bordo-no-sidebar {
            padding-left: 24px !important;
          }
          .bordo-header {
            position: static !important;
            border-radius: 24px !important;
            margin-bottom: 18px !important;
            padding: 24px 28px !important;
            background: linear-gradient(135deg, rgba(255,255,255,0.10), rgba(255,255,255,0.035)) !important;
            border: 1px solid rgba(255,255,255,0.08) !important;
          }
          .bordo-page-body { padding: 0 !important; }
          .bordo-card-grid { grid-template-columns: repeat(4, minmax(0, 1fr)) !important; gap: 14px !important; }
          .bordo-list-grid {
            display: grid !important;
            grid-template-columns: repeat(auto-fit, minmax(310px, 1fr)) !important;
            gap: 14px !important;
          }
          .bordo-list-grid > * { margin-bottom: 0 !important; }
          .bordo-bottom-nav {
            top: 24px !important;
            bottom: auto !important;
            left: max(24px, calc((100vw - 1180px) / 2 + 24px)) !important;
            transform: none !important;
            width: 80px !important;
            max-width: none !important;
            height: auto !important;
            border: 1px solid rgba(255,255,255,0.08) !important;
            border-radius: 24px !important;
            display: grid !important;
            grid-template-columns: 1fr !important;
            gap: 8px !important;
            padding: 14px 8px !important;
            box-shadow: 0 18px 60px rgba(0,0,0,0.18);
          }
          .bordo-nav-button {
            width: 100% !important;
            padding: 10px 6px !important;
            border-radius: 16px !important;
          }
          .bordo-nav-menu {
            left: calc(100% + 12px) !important;
            right: auto !important;
            top: 0 !important;
            bottom: auto !important;
          }
          .bordo-install-banner {
            bottom: 24px;
          }
          .bordo-desktop-only { display: block; }
        }

        @media print {
          body { background: #ffffff !important; }
          body * { visibility: hidden !important; }
          .bordo-report-panel, .bordo-report-panel * { visibility: visible !important; }
          .bordo-report-panel {
            position: absolute !important;
            inset: 0 auto auto 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            border: none !important;
            background: #ffffff !important;
            box-shadow: none !important;
          }
          .bordo-report-actions { display: none !important; }
          .bordo-report-sheet {
            border-radius: 0 !important;
            padding: 24px !important;
            color: #162033 !important;
          }
        }
      `}</style>

      {!isOnline && (
        <div className="bordo-connection-banner">
          Sem internet agora. Registros pendentes sincronizam quando a conexao voltar.
        </div>
      )}
      {installPrompt && !installDismissed && (
        <div className="bordo-install-banner">
          <div>
            <div style={{ color: C.white, fontWeight: 900, fontSize: 13 }}>Instalar no celular</div>
            <div style={{ color: "rgba(255,255,255,0.52)", fontSize: 11, marginTop: 2 }}>Acesso rapido para OS, fotos e equipe.</div>
          </div>
          <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
            <button type="button" onClick={dismissInstall} style={{ border: "1px solid rgba(255,255,255,0.14)", background: "rgba(255,255,255,0.06)", color: "rgba(255,255,255,0.72)", borderRadius: 10, padding: "8px 10px", fontWeight: 800 }}>
              Depois
            </button>
            <button type="button" onClick={installOnPhone} style={{ border: "none", background: C.aqua, color: C.white, borderRadius: 10, padding: "8px 10px", fontWeight: 900 }}>
              Instalar
            </button>
          </div>
        </div>
      )}

      {screen === "landing" && <Landing onStart={() => navigate("login")} />}
      {screen === "convite" && (
        <AceitarConvite
          token={inviteToken}
          onAccepted={handleLogin}
          onBack={() => {
            window.history.replaceState(null, "", "/");
            setInviteToken("");
            navigate("landing");
          }}
        />
      )}
      {screen === "login" && <Login onLogin={handleLogin} onBack={() => navigate("landing")} />}
      {screen === "home" && canUseAdminApp && (
        <GestorMarina
          profile={profile}
          onLogout={handleLogout}
          onCompany={() => navigate("empresa")}
          onPlatformAdmin={() => navigate("admin-bordo")}
        />
      )}
      {screen === "home" && profile && !canUseAdminApp && (
        <NauticoPro profile={profile} onLogout={handleLogout} />
      )}
      {screen === "notificacoes" && (
        <Notificacoes onBack={() => navigate("home", profile)} />
      )}
      {screen === "suporte" && (
        <TelasSuporte onBack={() => navigate("landing")} />
      )}
      {screen === "empresa" && profile && canUseAdminApp && (
        <MinhaEmpresa
          profile={profile}
          onBack={() => navigate("home")}
          onLegal={(type) => navigate(type === "termos" ? "termos" : "privacidade")}
          onPlatformAdmin={() => navigate("admin-bordo")}
        />
      )}
      {screen === "empresa" && profile && !canUseAdminApp && (
        <NauticoPro profile={profile} onLogout={handleLogout} />
      )}
      {screen === "admin-bordo" && profile?.platformAdmin && (
        <AdminBordo onBack={() => navigate("home")} />
      )}
      {screen === "privacidade" && (
        <Legal type="privacidade" onBack={() => navigate(profile ? "home" : "landing")} />
      )}
      {screen === "termos" && (
        <Legal type="termos" onBack={() => navigate(profile ? "home" : "landing")} />
      )}
    </div>
  );
}
