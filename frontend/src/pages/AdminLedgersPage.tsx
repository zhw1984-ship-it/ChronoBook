import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { adminApi, ApiError } from "../api";
import { DesktopShell } from "../components/Shell";
import { EmptyState, Icon, LoadingBlock } from "../components/ui";
import type { AdminLedgerUserList } from "../types";
import { formatDateTime, formatMoney } from "../utils";

export function AdminLedgersPage() {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminLedgerUserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);
  const [jumpPage, setJumpPage] = useState("1");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    adminApi
      .ledgers({ keyword: keyword || undefined, page, page_size: 20 })
      .then((result) => {
        if (!active) return;
        setData(result);
        if (result.page !== page) setPage(result.page);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 403) {
          setLoadError("需要管理员权限才能访问管理后台");
        } else {
          setLoadError(error instanceof ApiError ? error.message : "用户手帐加载失败");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [keyword, page]);

  const items = data?.items ?? [];
  const totalPages = data?.total_pages ?? 0;
  const currentPage = data?.page ?? page;

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADMIN · 用户手帐</div>
          <h1>全部用户手帐概览</h1>
          <p>查看每位用户的累计收入、累计支出、记录笔数与最后一笔记录时间，点击详情查看手帐明细。</p>
        </div>
        <div className="heading-actions">
          <span className="count-pill">仅系统管理员可访问</span>
        </div>
      </div>

      <section className="panel filter-panel admin-filter-panel">
        <div className="filter-row">
          <div className="search-box admin-search">
            <Icon name="search" size={16} />
            <input
              className="search-input"
              value={keywordInput}
              onChange={(event) => setKeywordInput(event.target.value)}
              placeholder="搜索用户名、邮箱或昵称（最多 50 字）"
              maxLength={50}
            />
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setKeywordInput("");
              setKeyword("");
              setPage(1);
            }}
          >
            重置
          </button>
        </div>
      </section>

      {loadError && <div className="form-error">{loadError}</div>}

      <section className="panel table-panel">
        {loading && !data ? (
          <LoadingBlock text="正在加载用户手帐…" />
        ) : items.length === 0 ? (
          <EmptyState title="暂无用户手帐" description="调整搜索条件后再试试。" />
        ) : (
          <>
            <table className="data-table admin-table admin-ledger-table">
              <thead>
                <tr>
                  <th>用户</th>
                  <th className="num">累计收入</th>
                  <th className="num">累计支出</th>
                  <th className="num">记录笔数</th>
                  <th>最后一笔记录时间</th>
                  <th>操作</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <div className="admin-user-cell">
                        <span className="avatar small-avatar">
                          {(item.nickname || item.username).slice(0, 1).toUpperCase()}
                        </span>
                        <div>
                          <div className="admin-user-name">
                            {item.nickname || item.username}
                            <span
                              className={`badge ${
                                item.role === 1 ? "badge-gold" : "badge-system"
                              }`}
                            >
                              {item.role_name}
                            </span>
                            {item.status === 0 && (
                              <span className="badge badge-expense">已禁用</span>
                            )}
                          </div>
                          <div className="m-sub">
                            @{item.username} · {item.email}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="num income-text">{formatMoney(item.income_copper)}</td>
                    <td className="num expense-text">{formatMoney(item.expense_copper)}</td>
                    <td className="num">{item.transaction_count} 笔</td>
                    <td>
                      {item.last_transaction_at ? formatDateTime(item.last_transaction_at) : "—"}
                    </td>
                    <td>
                      <button
                        type="button"
                        className="link-action"
                        onClick={() => navigate(`/admin/ledgers/${item.id}`)}
                      >
                        查看明细
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="table-footer">
              <div className="totals-group">
                <span>
                  共 <strong>{data?.total ?? 0}</strong> 位用户
                </span>
              </div>
              <div className="pagination">
                <span className="page-info">
                  第 {currentPage} / {Math.max(totalPages, 1)} 页
                </span>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage <= 1 || loading}
                  onClick={() => setPage(currentPage - 1)}
                >
                  上一页
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={currentPage >= totalPages || totalPages === 0 || loading}
                  onClick={() => setPage(currentPage + 1)}
                >
                  下一页
                </button>
                <input
                  className="input jump-input"
                  value={jumpPage}
                  onChange={(event) =>
                    setJumpPage(event.target.value.replace(/[^\d]/g, ""))
                  }
                  placeholder="页码"
                />
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    const target = Number(jumpPage);
                    if (Number.isFinite(target) && target >= 1) setPage(target);
                  }}
                >
                  跳转
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </DesktopShell>
  );
}
