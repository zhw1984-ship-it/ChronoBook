import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth, useToast } from "../auth";
import { assetUrl, desktopToMobile } from "../utils";
import { Icon } from "./ui";

type DesktopIconName = Parameters<typeof Icon>[0]["name"];

interface DesktopNavItem {
  to: string;
  label: string;
  icon: DesktopIconName;
  end?: boolean;
}

const DESKTOP_NAV: DesktopNavItem[] = [
  { to: "/", label: "账本", icon: "book", end: true },
  { to: "/new", label: "记一笔", icon: "plus" },
  { to: "/characters", label: "角色", icon: "users" },
  { to: "/categories", label: "分类", icon: "folder" },
  { to: "/stats", label: "统计", icon: "chart" },
  { to: "/news", label: "资讯", icon: "news" },
  { to: "/import", label: "插件同步", icon: "download" },
  { to: "/achievements", label: "成就", icon: "trophy" },
];

const DESKTOP_ADMIN_NAV: DesktopNavItem[] = [
  { to: "/admin/users", label: "用户管理", icon: "user" },
  { to: "/admin/ledgers", label: "用户手帐", icon: "book" },
  { to: "/admin/raids", label: "副本管理", icon: "calendar" },
  { to: "/admin/categories", label: "系统分类", icon: "folder" },
];

export function DesktopShell({ children }: { children: ReactNode }) {
  const { user, logoutUser } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [jumpKey, setJumpKey] = useState("");
  const [jumpOpen, setJumpOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const jumpRef = useRef<HTMLDivElement>(null);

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

  useEffect(() => {
    if (!jumpOpen) return;
    const handler = (event: MouseEvent) => {
      if (jumpRef.current && !jumpRef.current.contains(event.target as Node)) {
        setJumpOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [jumpOpen]);

  const displayName = user?.nickname || user?.username || "冒险者";
  const allNavItems =
    user?.role === 1 ? [...DESKTOP_NAV, ...DESKTOP_ADMIN_NAV] : DESKTOP_NAV;
  const navItems = allNavItems.filter((item) => !item.to.startsWith("/admin"));
  const adminNavItems = allNavItems.filter((item) => item.to.startsWith("/admin"));
  const currentItem = allNavItems
    .filter((item) =>
      item.end ? location.pathname === item.to : location.pathname.startsWith(item.to),
    )
    .sort((a, b) => b.to.length - a.to.length)[0];
  const currentLabel =
    currentItem?.label ??
    (location.pathname.startsWith("/profile")
      ? "个人资料"
      : location.pathname.startsWith("/admin/ledgers/")
        ? "用户手帐"
        : "时光手帐");

  const jumpMatches = allNavItems.filter((item) =>
    jumpKey.trim() ? item.label.includes(jumpKey.trim()) : true,
  );

  const handleJump = (to: string) => {
    setJumpKey("");
    setJumpOpen(false);
    navigate(to);
  };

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

  const renderNavLink = (item: DesktopNavItem) => (
    <NavLink
      key={item.to}
      to={item.to}
      end={item.end}
      title={item.label}
      className={({ isActive }) => `rail-btn ${isActive ? "active" : ""}`}
    >
      <Icon name={item.icon} size={18} />
      <span>{item.label}</span>
    </NavLink>
  );

  return (
    <div className="desktop-root desktop-shell">
      <div className="desktop-window">
        <header className="desktop-topbar">
          <button
            type="button"
            className="topbar-back"
            title="返回账本"
            onClick={() => navigate("/")}
          >
            <Icon name="back" size={18} />
          </button>
          <div
            className="topbar-brand"
            onClick={() => navigate("/")}
            role="button"
            tabIndex={0}
          >
            <img src={assetUrl("book.png")} alt="时光手帐" className="topbar-brand-icon" />
            <span className="topbar-brand-name">时光手帐</span>
          </div>
          <span className="topbar-current">{currentLabel}</span>
          <div className="topbar-jump" ref={jumpRef}>
            <Icon name="search" size={14} />
            <input
              value={jumpKey}
              onChange={(event) => {
                setJumpKey(event.target.value);
                setJumpOpen(true);
              }}
              onFocus={() => setJumpOpen(true)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && jumpMatches.length > 0) {
                  handleJump(jumpMatches[0].to);
                }
                if (event.key === "Escape") setJumpOpen(false);
              }}
              placeholder="搜索页面，快速跳转…"
            />
            {jumpOpen && jumpMatches.length > 0 && (
              <div className="topbar-jump-panel">
                {jumpMatches.map((item) => (
                  <button
                    key={item.to}
                    type="button"
                    onClick={() => handleJump(item.to)}
                  >
                    <Icon name={item.icon} size={14} />
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="topbar-right">
            <Link className="topbar-download" to="/download" title="查看插件使用说明并下载">
              <Icon name="download" size={14} />
              插件下载
            </Link>
            <button
              type="button"
              className="topbar-icon-btn"
              title="切换至移动端"
              onClick={switchMobile}
            >
              <Icon name="switch" size={16} />
            </button>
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

        <div className="desktop-body">
          <aside className="desktop-rail">
            <div className="rail-group">{navItems.map(renderNavLink)}</div>
            {adminNavItems.length > 0 && (
              <>
                <div className="rail-divider" />
                <div className="rail-group">{adminNavItems.map(renderNavLink)}</div>
              </>
            )}
            <div className="rail-spacer" />
            <NavLink
              to="/profile"
              title="个人资料"
              className={({ isActive }) => `rail-btn ${isActive ? "active" : ""}`}
            >
              <Icon name="user" size={18} />
              <span>我的</span>
            </NavLink>
            <button type="button" className="rail-btn" title="切换移动端" onClick={switchMobile}>
              <Icon name="switch" size={18} />
              <span>移动端</span>
            </button>
          </aside>
          <main className="desktop-main">{children}</main>
        </div>

        <footer className="desktop-footer">
          <span>时光手帐 · 记录每一次冒险的荣耀与收获</span>
          <button type="button" className="link-btn" onClick={switchMobile}>
            切换至移动端页面
          </button>
        </footer>
      </div>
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
