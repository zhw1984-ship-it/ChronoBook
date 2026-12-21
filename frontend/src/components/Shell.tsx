import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth, useToast } from "../auth";
import { assetUrl, desktopToMobile } from "../utils";
import { Icon } from "./ui";

const DESKTOP_NAV = [
  { to: "/", label: "账本", end: true },
  { to: "/new", label: "记一笔" },
  { to: "/characters", label: "角色" },
  { to: "/categories", label: "分类" },
  { to: "/stats", label: "统计" },
  { to: "/news", label: "资讯" },
  { to: "/import", label: "插件同步" },
  { to: "/achievements", label: "成就" },
];

export function DesktopShell({ children }: { children: ReactNode }) {
  const { user, logoutUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handler = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [menuOpen]);

  const displayName = user?.nickname || user?.username || "冒险者";
  const navItems =
    user?.role === 1
      ? [
          ...DESKTOP_NAV,
          { to: "/admin/users", label: "管理" },
          { to: "/admin/ledgers", label: "用户手帐" },
          { to: "/admin/raids", label: "副本" },
          { to: "/admin/categories", label: "系统分类" },
        ]
      : DESKTOP_NAV;
  const handleLogout = async () => {
    setMenuOpen(false);
    await logoutUser();
    showToast("已退出登录", "success");
    navigate("/login");
  };

  const switchMobile = () => {
    sessionStorage.setItem("cb_manual_end", "mobile");
    navigate(desktopToMobile(location.pathname));
  };

  return (
    <div className="desktop-root">
      <header className="desktop-header">
        <div className="desktop-header-inner">
          <div className="brand" onClick={() => navigate("/")} role="button" tabIndex={0}>
            <img src={assetUrl("book.png")} alt="时光手帐" className="brand-icon" />
            <div>
              <div className="brand-title">时光手帐</div>
              <div className="brand-sub">魔兽世界时光服 · 打团收支手帐</div>
            </div>
          </div>
          <nav className="desktop-nav">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `desktop-nav-link ${isActive ? "active" : ""}`}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <Link
            className="desktop-download-btn"
            to="/download"
            title="查看插件使用说明并下载"
          >
            <Icon name="download" size={15} />
            插件下载
          </Link>
          <div className="user-menu" ref={menuRef}>
            <button
              type="button"
              className="user-chip"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
            >
              <span className="avatar">{displayName.slice(0, 1).toUpperCase()}</span>
              <span className="user-chip-text">
                <span className="user-chip-name">{displayName}</span>
                <span className="user-chip-sub">@{user?.username}</span>
              </span>
              <span className="multi-caret">▾</span>
            </button>
            {menuOpen && (
              <div className="user-dropdown">
                <div className="user-dropdown-head">
                  <div className="user-dropdown-name">{displayName}</div>
                  <div className="user-dropdown-email">{user?.email}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    navigate("/profile");
                  }}
                >
                  <Icon name="user" size={16} />
                  个人资料与密码
                </button>
                {user?.role === 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      navigate("/admin/users");
                    }}
                  >
                    <Icon name="folder" size={16} />
                    管理后台
                  </button>
                )}
                <button type="button" onClick={switchMobile}>
                  <Icon name="switch" size={16} />
                  切换至移动端
                </button>
                <button type="button" className="danger" onClick={handleLogout}>
                  <Icon name="logout" size={16} />
                  退出登录
                </button>
              </div>
            )}
          </div>
        </div>
      </header>
      <main className="desktop-main">{children}</main>
      <footer className="desktop-footer">
        <span>时光手帐 · 记录每一次冒险的荣耀与收获</span>
        <button type="button" className="link-btn" onClick={switchMobile}>
          切换至移动端页面
        </button>
      </footer>
    </div>
  );
}

const MOBILE_NAV = [
  { to: "/m", label: "账本", icon: "book" as const, end: true },
  { to: "/m/news", label: "资讯", icon: "news" as const },
  { to: "/m/new", label: "记一笔", icon: "plus" as const, primary: true },
  { to: "/m/stats", label: "统计", icon: "chart" as const },
  { to: "/m/me", label: "我的", icon: "user" as const },
];

export function MobileShell({
  children,
  title,
  backTo,
  showNav = true,
  rightAction,
}: {
  children: ReactNode;
  title?: string;
  backTo?: string;
  showNav?: boolean;
  rightAction?: ReactNode;
}) {
  const navigate = useNavigate();

  useEffect(() => {
    document.body.classList.add("cb-mobile-route");
    return () => document.body.classList.remove("cb-mobile-route");
  }, []);

  return (
    <div className="mobile-stage">
      <div className="phone-frame">
        <div className="phone-island" />
        <div className="phone-screen">
          <div className={`mobile-shell ${showNav ? "with-nav" : ""}`}>
            <header className="mobile-topbar">
              <div className="mobile-topbar-left">
                {backTo ? (
                  <button type="button" className="mobile-back" onClick={() => navigate(backTo)}>
                    <Icon name="back" size={20} />
                  </button>
                ) : null}
                {title ? (
                  <div className="mobile-title">{title}</div>
                ) : (
                  <div className="mobile-brand">
                    <img src={assetUrl("book.png")} alt="时光手帐" />
                    <div>
                      <div className="mobile-brand-name">时光手帐</div>
                      <div className="mobile-brand-sub">时光服打团记账</div>
                    </div>
                  </div>
                )}
              </div>
              <div className="mobile-topbar-right">{rightAction}</div>
            </header>
            <main className="mobile-content">{children}</main>
            {showNav && (
              <nav className="mobile-bottom-nav">
                {MOBILE_NAV.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `mobile-nav-item ${isActive ? "active" : ""} ${item.primary ? "primary" : ""}`
                    }
                  >
                    {item.primary ? (
                      <span className="mobile-nav-plus">
                        <Icon name="plus" size={22} />
                      </span>
                    ) : (
                      <Icon name={item.icon} size={20} />
                    )}
                    <span>{item.label}</span>
                  </NavLink>
                ))}
              </nav>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
