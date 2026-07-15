import React, { useMemo, useState } from "react";
import { C } from "../styles/theme.js";

export default function AppNav({ tabs, activeTab, onTabChange, actions = [], hidden = false, primaryCount = 4 }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const activeInMore = tabs.findIndex((item) => item.id === activeTab) >= primaryCount;

  const visibleTabs = useMemo(() => {
    if (!activeInMore) return tabs.slice(0, primaryCount);
    const activeItem = tabs.find((item) => item.id === activeTab);
    return [activeItem, ...tabs.filter((item) => item.id !== activeTab).slice(0, primaryCount - 1)];
  }, [activeInMore, activeTab, primaryCount, tabs]);

  const moreTabs = tabs.filter((item) => !visibleTabs.some((visible) => visible?.id === item.id));

  const selectTab = (id) => {
    onTabChange(id);
    setMenuOpen(false);
  };

  if (hidden) return null;

  return (
    <nav className="bordo-bottom-nav" aria-label="Navegacao principal">
      {visibleTabs.map((item) => (
        <NavButton
          key={item.id}
          item={item}
          active={activeTab === item.id}
          onClick={() => selectTab(item.id)}
        />
      ))}

      {(moreTabs.length > 0 || actions.length > 0) && (
        <div style={{ position: "relative", minWidth: 64 }}>
          <button
            type="button"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((current) => !current)}
            className="bordo-nav-button"
            style={{
              opacity: activeInMore ? 1 : 0.55,
              background: activeInMore ? "rgba(35,210,226,0.12)" : "transparent",
              border: activeInMore ? "1px solid rgba(35,210,226,0.18)" : "1px solid transparent",
            }}
          >
            <span style={{ fontSize: 20, lineHeight: 1 }}>...</span>
            <span className="bordo-nav-label">Mais</span>
          </button>

          {menuOpen && (
            <div className="bordo-nav-menu">
              {moreTabs.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectTab(item.id)}
                  className="bordo-nav-menu-item"
                  style={{
                    color: activeTab === item.id ? C.white : "rgba(255,255,255,0.72)",
                    background: activeTab === item.id ? "rgba(35,210,226,0.14)" : "transparent",
                  }}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}

              {actions.length > 0 && moreTabs.length > 0 && <div className="bordo-nav-divider" />}

              {actions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.onClick();
                    setMenuOpen(false);
                  }}
                  className="bordo-nav-menu-item"
                  style={{ color: item.danger ? "rgba(255,184,77,0.95)" : "rgba(255,255,255,0.72)" }}
                >
                  <span>{item.icon}</span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </nav>
  );
}

function NavButton({ item, active, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bordo-nav-button"
      style={{
        opacity: active ? 1 : 0.52,
        background: active ? "rgba(35,210,226,0.12)" : "transparent",
        border: active ? "1px solid rgba(35,210,226,0.18)" : "1px solid transparent",
      }}
    >
      <span style={{ fontSize: 20 }}>{item.icon}</span>
      <span className="bordo-nav-label">{item.label}</span>
    </button>
  );
}
