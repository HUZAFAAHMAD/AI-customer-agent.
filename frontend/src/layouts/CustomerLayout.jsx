import { useState, useEffect, useRef } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

// Phase 4 Topic 3: Shared layout with <Outlet />
export default function CustomerLayout() {
  const { isLoggedIn, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef(null);
  const location = useLocation();

  // Close mobile menu on route change
  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname]);

  // Close mobile menu when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setMenuOpen(false);
      }
    }
    if (menuOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [menuOpen]);

  return (
    <div className="app-shell customer-shell">
      {/* Top Navigation Bar */}
      <header className="customer-topbar">
        <div className="brand-logo">
          <span className="logo-icon">🤖</span>
          <span className="logo-text">SupportAI</span>
          <span className="brand-tag">Customer Portal</span>
        </div>

        {/* Desktop & Tablet Navigation */}
        <nav className="topbar-nav">
          <NavLink
            to="/"
            className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
          >
            💬 Support Chat
          </NavLink>

          <NavLink
            to="/admin"
            className={({ isActive }) =>
              `nav-link desktop-only-nav ${isActive ? "active" : ""}`
            }
          >
            🛡️ Admin Panel
          </NavLink>

          {isLoggedIn ? (
            <button onClick={logout} className="btn-logout-small desktop-only-nav">
              Logout
            </button>
          ) : (
            <NavLink to="/login" className="nav-link login-pill desktop-only-nav">
              Admin Login
            </NavLink>
          )}

          {/* Compact Mobile Menu for Admin Panel & Auth */}
          <div className="mobile-menu-wrapper" ref={menuRef}>
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Open menu"
              aria-expanded={menuOpen}
            >
              ⋮
            </button>

            {menuOpen && (
              <div className="mobile-menu-dropdown" role="menu">
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `mobile-menu-item ${isActive ? "active" : ""}`
                  }
                  role="menuitem"
                >
                  🛡️ Admin Panel
                </NavLink>
                {isLoggedIn ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      logout();
                    }}
                    className="mobile-menu-item mobile-menu-logout"
                    role="menuitem"
                  >
                    🚪 Logout
                  </button>
                ) : (
                  <NavLink
                    to="/login"
                    className="mobile-menu-item"
                    role="menuitem"
                  >
                    🔐 Admin Login
                  </NavLink>
                )}
              </div>
            )}
          </div>
        </nav>
      </header>

      {/* Main Content (Phase 4 Topic 3: <Outlet /> mirrors {% block content %}) */}
      <main className="customer-main">
        <Outlet />
      </main>
    </div>
  );
}
