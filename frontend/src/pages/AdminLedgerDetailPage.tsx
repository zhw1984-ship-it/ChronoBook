import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { adminApi, ApiError } from "../api";
import { DesktopShell } from "../components/Shell";
import { EmptyState, LoadingBlock } from "../components/ui";
import type { AdminLedgerDetail } from "../types";
import { formatDateTime, formatMoney } from "../utils";

export function AdminLedgerDetailPage() {
  const navigate = useNavigate();
  const { userId } = useParams();
  const numericId = Number(userId);
  const [detail, setDetail] = useState<AdminLedgerDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPage(1);
  }, [numericId]);

  const load = useCallback(async () => {
    if (!Number.isInteger(numericId) || numericId <= 0) {
      setLoadError("用户不存在");
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError("");
    try {
      const result = await adminApi.ledgerDetail(numericId, { page, page_size: 20 });
      setDetail(result);
      if (result.page !== page) setPage(result.page);
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setLoadError("需要管理员权限才能访问管理后台");
      } else {
        setLoadError(error instanceof ApiError ? error.message : "用户手帐明细加载失败");
      }
      setDetail(null);
    } finally {
      setLoading(false);
    }
  }, [numericId, page]);

  useEffect(() => {
    void load();
  }, [load]);

  const user = detail?.user;
  const items = detail?.items ?? [];
  const totalPages = detail?.total_pages ?? 0;
  const currentPage = detail?.page ?? page;
  const displayName = user ? user.nickname || user.username : "用户";

  return (
    <DesktopShell>
      <div className="admin-ledger-back-row">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => navigate("/admin/ledgers")}
        >
          ← 返回用户手帐列表
        </button>
      </div>

      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADMIN · 用户手帐明细</div>
          <h1>{displayName} 的手帐明细</h1>
          <p>
            {user ? (
              <>
                @{user.username} · {user.email}
                {user.last_transaction_at
                  ? ` · 最后一笔记录 ${formatDateTime(user.last_transaction_at)}`
                  : " · 暂无记录"}
              </>
            ) : (
              "查看用户的个人收支流水明细"
            )}
          </p>
        </div>
        {user && (
          <div className="heading-actions">
            <span className={`badge ${user.role === 1 ? "badge-gold" : "badge-system"}`}>
              {user.role_name}
            </span>
            <span className={`badge ${user.status === 1 ? "badge-income" : "badge-expense"}`}>
              {user.status_name}
            </span>
          </div>
        )}
      </div>

      {loadError && !detail ? (
        <div className="panel">
          <EmptyState title={loadError} description="请确认用户是否存在，并使用管理员账号访问。" />
        </div>
      ) : loading && !detail ? (
        <div className="panel">
          <LoadingBlock text="正在加载用户手帐明细…" />
        </div>
      ) : (
        <>
          <section className="admin-summary-grid admin-ledger-stats">
            <div className="panel admin-summary-card">
              <span>累计收入</span>
              <strong className="income-text">{formatMoney(user?.income_copper ?? 0)}</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>累计支出</span>
              <strong className="expense-text">{formatMoney(user?.expense_copper ?? 0)}</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>净额</span>
              <strong className={(user?.net_copper ?? 0) >= 0 ? "income-text" : "expense-text"}>
                {formatMoney(user?.net_copper ?? 0)}
              </strong>
            </div>
            <div className="panel admin-summary-card">
              <span>记录笔数</span>
              <strong>{user?.transaction_count ?? 0} 笔</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>最后一笔记录时间</span>
              <strong className="small-value">
                {user?.last_transaction_at ? formatDateTime(user.last_transaction_at) : "—"}
              </strong>
            </div>
          </section>

          <section className="panel table-panel">
            {items.length === 0 ? (
              <EmptyState title="该用户暂无手帐记录" description="用户记一笔后，这里会显示明细。" />
            ) : (
              <>
                <table className="data-table admin-table admin-ledger-table">
                  <thead>
                    <tr>
                      <th>发生时间</th>
                      <th>类型</th>
                      <th>分类</th>
                      <th className="num">金额</th>
                      <th>角色</th>
                      <th>副本</th>
                      <th>备注</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td>{formatDateTime(item.occurred_at)}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.type === 1 ? "badge-income" : "badge-expense"
                            }`}
                          >
                            {item.type === 1 ? "收入" : "支出"}
                          </span>
                        </td>
                        <td>{item.category_name}</td>
                        <td className={`num ${item.type === 1 ? "income-text" : "expense-text"}`}>
                          {item.type === 1 ? "+" : "-"}
                          {formatMoney(item.amount_copper)}
                        </td>
                        <td>{item.character_name ?? "—"}</td>
                        <td>{item.raid_instance_name ?? "—"}</td>
                        <td className="admin-ledger-note" title={item.note ?? ""}>
                          {item.note || "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="table-footer">
                  <div className="totals-group">
                    <span>
                      共 <strong>{detail?.total ?? 0}</strong> 笔记录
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
                  </div>
                </div>
              </>
            )}
          </section>
        </>
      )}
    </DesktopShell>
  );
}
