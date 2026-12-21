import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, adminApi } from "../api";
import { useAuth, useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  LoadingBlock,
  Modal,
} from "../components/ui";
import type {
  AdminUserDetail,
  AdminUserList,
  RolePermissionMatrix,
} from "../types";
import { formatDateTime } from "../utils";

type ConfirmAction =
  | { kind: "role"; user: AdminUserDetail; role: number }
  | { kind: "enable"; user: AdminUserDetail };

export function AdminUsersPage() {
  const { user: currentUser } = useAuth();
  const { showToast } = useToast();
  const [matrix, setMatrix] = useState<RolePermissionMatrix | null>(null);
  const [users, setUsers] = useState<AdminUserList | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  const [keywordInput, setKeywordInput] = useState("");
  const [keyword, setKeyword] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);
  const [jumpPage, setJumpPage] = useState("1");

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [roleDraft, setRoleDraft] = useState(0);
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  const [disableTarget, setDisableTarget] = useState<AdminUserDetail | null>(null);
  const [disableReason, setDisableReason] = useState("");
  const [disableError, setDisableError] = useState("");
  const [disableLoading, setDisableLoading] = useState(false);

  const [resetTarget, setResetTarget] = useState<{
    id: number;
    username: string;
  } | null>(null);
  const [resetPasswordInput, setResetPasswordInput] = useState("");
  const [resetError, setResetError] = useState("");
  const [resetLoading, setResetLoading] = useState(false);

  const [tempPassword, setTempPassword] = useState<{
    username: string;
    password: string;
  } | null>(null);

  useEffect(() => {
    adminApi
      .permissions()
      .then(setMatrix)
      .catch((error) => {
        showToast(error instanceof ApiError ? error.message : "权限配置加载失败", "error");
      });
  }, [showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setKeyword(keywordInput.trim());
      setPage(1);
    }, 320);
    return () => window.clearTimeout(timer);
  }, [keywordInput]);

  const startIso = startDate ? new Date(`${startDate}T00:00:00`).toISOString() : undefined;
  const endIso = endDate ? new Date(`${endDate}T23:59:59`).toISOString() : undefined;

  const query = useMemo(
    () => ({
      keyword: keyword || undefined,
      status: statusFilter === "" ? undefined : Number(statusFilter),
      role: roleFilter === "" ? undefined : Number(roleFilter),
      start_at: startIso,
      end_at: endIso,
    }),
    [keyword, statusFilter, roleFilter, startIso, endIso],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError("");
    adminApi
      .users({ ...query, page, page_size: 20 })
      .then((data) => {
        if (!active) return;
        setUsers(data);
        if (data.page !== page) setPage(data.page);
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 403) {
          setLoadError("需要管理员权限才能访问管理后台");
        } else {
          setLoadError(error instanceof ApiError ? error.message : "用户列表加载失败");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [query, page, refreshKey]);

  const loadDetail = useCallback(
    async (userId: number) => {
      setDetailLoading(true);
      try {
        const data = await adminApi.userDetail(userId);
        setDetail(data);
        setRoleDraft(data.role);
      } catch (error) {
        showToast(error instanceof ApiError ? error.message : "用户详情加载失败", "error");
      } finally {
        setDetailLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (selectedId === null) return;
    setDetail(null);
    void loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const refresh = () => setRefreshKey((value) => value + 1);

  const closeDrawer = () => {
    setSelectedId(null);
    setDetail(null);
    setConfirmAction(null);
    setDisableTarget(null);
  };

  const handleConfirm = async () => {
    if (!confirmAction) return;
    setConfirmLoading(true);
    try {
      if (confirmAction.kind === "role") {
        const updated = await adminApi.updateRole(
          confirmAction.user.id,
          confirmAction.role,
        );
        setDetail(updated);
        setRoleDraft(updated.role);
        showToast("系统角色已更新", "success");
        refresh();
      } else if (confirmAction.kind === "enable") {
        const updated = await adminApi.updateStatus(confirmAction.user.id, 1);
        setDetail(updated);
        showToast("账号已启用", "success");
        refresh();
      }
      setConfirmAction(null);
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "操作失败，请稍后重试", "error");
    } finally {
      setConfirmLoading(false);
    }
  };

  const openResetModal = (target: { id: number; username: string }) => {
    setResetTarget(target);
    setResetPasswordInput("");
    setResetError("");
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    const customPassword = resetPasswordInput.trim();
    if (customPassword) {
      if (
        customPassword.length < 8 ||
        customPassword.length > 20 ||
        !/[A-Za-z]/.test(customPassword) ||
        !/\d/.test(customPassword)
      ) {
        setResetError("新密码须为 8 至 20 位，且同时包含字母和数字");
        return;
      }
    }
    setResetLoading(true);
    setResetError("");
    try {
      const result = await adminApi.resetPassword(
        resetTarget.id,
        customPassword || undefined,
      );
      setTempPassword({
        username: resetTarget.username,
        password: result.temporary_password,
      });
      setResetTarget(null);
      refresh();
    } catch (error) {
      setResetError(error instanceof ApiError ? error.message : "重置失败，请稍后重试");
    } finally {
      setResetLoading(false);
    }
  };

  const handleDisable = async () => {
    if (!disableTarget) return;
    const reason = disableReason.trim();
    if (!reason) {
      setDisableError("禁用账号必须填写原因");
      return;
    }
    setDisableLoading(true);
    setDisableError("");
    try {
      const updated = await adminApi.updateStatus(disableTarget.id, 0, reason);
      setDetail(updated);
      setDisableTarget(null);
      showToast("账号已禁用，用户会话已全部撤销", "success");
      refresh();
    } catch (error) {
      setDisableError(error instanceof ApiError ? error.message : "禁用失败，请稍后重试");
    } finally {
      setDisableLoading(false);
    }
  };

  const permissionName = (code: string) =>
    matrix?.permissions.find((item) => item.code === code)?.name ?? code;

  const confirmConfig = (() => {
    if (!confirmAction) return null;
    if (confirmAction.kind === "role") {
      const from = confirmAction.user.role_name;
      const to = confirmAction.role === 1 ? "系统管理员" : "普通用户";
      return {
        title: "调整系统角色",
        message: (
          <>
            确定将用户 <strong>{confirmAction.user.username}</strong> 的系统角色从{" "}
            <strong>{from}</strong> 调整为 <strong>{to}</strong> 吗？调整后权限立即生效。
          </>
        ),
        confirmLabel: "确认调整",
        danger: confirmAction.role === 1,
      };
    }
    return {
      title: "启用账号",
      message: (
        <>
          确定重新启用账号 <strong>{confirmAction.user.username}</strong> 吗？启用后该用户可重新登录。
        </>
      ),
      confirmLabel: "确认启用",
      danger: false,
    };
  })();

  const summary = users?.summary;
  const items = users?.items ?? [];
  const totalPages = users?.total_pages ?? 0;
  const currentPage = users?.page ?? page;
  const isSelf = detail?.id === currentUser?.id;

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADMIN · 管理后台</div>
          <h1>注册用户与权限配置</h1>
          <p>查看注册用户基础信息、账号状态与对应的权限配置，管理操作会自动记录审计日志。</p>
        </div>
        <div className="heading-actions">
          <span className="count-pill">仅系统管理员可访问</span>
        </div>
      </div>

      {loadError && !users ? (
        <div className="panel">
          <EmptyState title={loadError} description="请使用系统管理员账号登录后再进入管理后台。" />
        </div>
      ) : (
        <>
          <section className="admin-summary-grid">
            <div className="panel admin-summary-card">
              <span>注册用户总数</span>
              <strong>{summary?.total_users ?? 0}</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>正常账号</span>
              <strong className="income">{summary?.active_users ?? 0}</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>禁用账号</span>
              <strong className="expense">{summary?.disabled_users ?? 0}</strong>
            </div>
            <div className="panel admin-summary-card">
              <span>系统管理员</span>
              <strong className="gold-text">{summary?.admin_users ?? 0}</strong>
            </div>
          </section>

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
              <select
                className="input admin-filter-select"
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部状态</option>
                <option value="1">正常</option>
                <option value="0">禁用</option>
              </select>
              <select
                className="input admin-filter-select"
                value={roleFilter}
                onChange={(event) => {
                  setRoleFilter(event.target.value);
                  setPage(1);
                }}
              >
                <option value="">全部角色</option>
                <option value="0">普通用户</option>
                <option value="1">系统管理员</option>
              </select>
              <div className="custom-date-group">
                <span className="filter-label">注册时间</span>
                <input
                  className="input date-input"
                  type="date"
                  value={startDate}
                  onChange={(event) => {
                    setStartDate(event.target.value);
                    setPage(1);
                  }}
                />
                <span className="date-sep">至</span>
                <input
                  className="input date-input"
                  type="date"
                  value={endDate}
                  onChange={(event) => {
                    setEndDate(event.target.value);
                    setPage(1);
                  }}
                />
              </div>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => {
                  setKeywordInput("");
                  setKeyword("");
                  setStatusFilter("");
                  setRoleFilter("");
                  setStartDate("");
                  setEndDate("");
                  setPage(1);
                }}
              >
                重置
              </button>
            </div>
          </section>

          <section className="panel table-panel">
            {loading && !users ? (
              <LoadingBlock />
            ) : items.length === 0 ? (
              <EmptyState title="没有符合条件的注册用户" description="调整筛选条件后再试试。" />
            ) : (
              <>
                <table className="data-table admin-table">
                  <thead>
                    <tr>
                      <th>用户</th>
                      <th>邮箱</th>
                      <th>系统角色</th>
                      <th>状态</th>
                      <th className="num">角色数</th>
                      <th className="num">流水数</th>
                      <th className="num">创建团队</th>
                      <th>最后登录</th>
                      <th>注册时间</th>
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
                                {item.id === currentUser?.id && (
                                  <span className="badge badge-gold">我</span>
                                )}
                              </div>
                              <div className="m-sub">@{item.username}</div>
                            </div>
                          </div>
                        </td>
                        <td>{item.email}</td>
                        <td>
                          <span
                            className={`badge ${
                              item.role === 1 ? "badge-gold" : "badge-system"
                            }`}
                          >
                            {item.role_name}
                          </span>
                        </td>
                        <td>
                          <div className="admin-status-cell">
                            <span
                              className={`badge ${
                                item.status === 1 ? "badge-income" : "badge-expense"
                              }`}
                            >
                              {item.status_name}
                            </span>
                            {item.must_change_password === 1 && item.status === 1 && (
                              <span className="badge badge-muted">待改密</span>
                            )}
                          </div>
                        </td>
                        <td className="num">{item.character_count}</td>
                        <td className="num">{item.transaction_count}</td>
                        <td className="num">{item.created_team_count}</td>
                        <td className="mono">
                          {item.last_login_at ? formatDateTime(item.last_login_at) : "从未登录"}
                        </td>
                        <td className="mono">{formatDateTime(item.created_at)}</td>
                        <td>
                          <div className="row-actions">
                            <button
                              type="button"
                              className="link-action"
                              onClick={() => setSelectedId(item.id)}
                            >
                              查看与配置
                            </button>
                            <button
                              type="button"
                              className="link-action danger"
                              disabled={item.id === currentUser?.id}
                              title={
                                item.id === currentUser?.id
                                  ? "请前往个人资料修改自己的密码"
                                  : ""
                              }
                              onClick={() =>
                                openResetModal({ id: item.id, username: item.username })
                              }
                            >
                              重置密码
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="table-footer">
                  <div className="totals-group">
                    <span>
                      筛选结果共 <strong>{users?.total ?? 0}</strong> 位用户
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

          {matrix && (
            <section className="admin-matrix-section">
              <div className="panel-title-row">
                <h3>角色权限配置一览</h3>
                <span className="muted">系统角色与团队角色的权限范围固定定义</span>
              </div>
              <div className="admin-role-grid">
                {matrix.system_roles.map((role) => (
                  <div key={role.role} className="panel admin-role-card">
                    <div className="admin-role-head">
                      <span
                        className={`badge ${
                          role.role === 1 ? "badge-gold" : "badge-system"
                        }`}
                      >
                        {role.role_name}
                      </span>
                      <span className="muted small">系统角色</span>
                    </div>
                    <p className="admin-role-desc">{role.description}</p>
                    <div className="admin-perm-chips">
                      {role.permissions.map((code) => (
                        <span key={code} className="perm-chip">
                          {permissionName(code)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="admin-role-grid team-role-grid">
                {matrix.team_roles.map((role) => (
                  <div key={role.role} className="panel admin-role-card">
                    <div className="admin-role-head">
                      <span className="badge badge-muted">{role.role_name}</span>
                      <span className="muted small">团队角色</span>
                    </div>
                    <p className="admin-role-desc">{role.description}</p>
                    <div className="admin-perm-chips">
                      {role.permissions.map((code) => (
                        <span key={code} className="perm-chip">
                          {permissionName(code)}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Modal
        open={selectedId !== null}
        title="用户详情与权限配置"
        onClose={closeDrawer}
        variant="drawer"
      >
        {detailLoading || !detail ? (
          <LoadingBlock text="正在读取用户详情…" />
        ) : (
          <div className="admin-detail">
            <div className="admin-detail-head">
              <span className="avatar large">
                {(detail.nickname || detail.username).slice(0, 1).toUpperCase()}
              </span>
              <div>
                <h3>{detail.nickname || detail.username}</h3>
                <div className="muted">@{detail.username}</div>
                <div className="muted small">{detail.email}</div>
                <div className="admin-detail-tags">
                  <span
                    className={`badge ${
                      detail.role === 1 ? "badge-gold" : "badge-system"
                    }`}
                  >
                    {detail.role_name}
                  </span>
                  <span
                    className={`badge ${
                      detail.status === 1 ? "badge-income" : "badge-expense"
                    }`}
                  >
                    {detail.status_name}
                  </span>
                  {detail.must_change_password === 1 && (
                    <span className="badge badge-muted">需修改密码</span>
                  )}
                </div>
              </div>
            </div>

            <div className="admin-detail-stats">
              <div>
                <span>角色数</span>
                <strong>{detail.character_count}</strong>
              </div>
              <div>
                <span>流水条数</span>
                <strong>{detail.transaction_count}</strong>
              </div>
              <div>
                <span>创建团队</span>
                <strong>{detail.created_team_count}</strong>
              </div>
            </div>

            <div className="admin-detail-meta">
              <div>
                <span>注册时间</span>
                <span>{formatDateTime(detail.created_at)}</span>
              </div>
              <div>
                <span>最后登录</span>
                <span>{detail.last_login_at ? formatDateTime(detail.last_login_at) : "从未登录"}</span>
              </div>
              <div>
                <span>锁定截止</span>
                <span>{detail.locked_until ? formatDateTime(detail.locked_until) : "未锁定"}</span>
              </div>
            </div>

            <section className="admin-detail-section">
              <div className="admin-detail-section-head">
                <h4>权限配置</h4>
                <span className="muted small">当前系统角色：{detail.role_name}</span>
              </div>
              <p className="admin-role-desc">{detail.permission_config.description}</p>
              <div className="admin-role-editor">
                <select
                  className="input"
                  value={roleDraft}
                  onChange={(event) => setRoleDraft(Number(event.target.value))}
                >
                  <option value={0}>普通用户</option>
                  <option value={1}>系统管理员</option>
                </select>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={roleDraft === detail.role}
                  onClick={() =>
                    setConfirmAction({ kind: "role", user: detail, role: roleDraft })
                  }
                >
                  保存系统角色
                </button>
              </div>
              <div className="admin-perm-list">
                {matrix?.permissions
                  .filter((item) => detail.permissions.includes(item.code))
                  .map((item) => (
                    <div key={item.code} className="admin-perm-item">
                      <span className="perm-check">✓</span>
                      <div>
                        <div className="admin-perm-name">{item.name}</div>
                        <div className="admin-perm-desc">{item.description}</div>
                      </div>
                    </div>
                  ))}
              </div>
            </section>

            <section className="admin-detail-section">
              <div className="admin-detail-section-head">
                <h4>团队角色</h4>
                <span className="muted small">共 {detail.team_memberships.length} 个团队</span>
              </div>
              {detail.team_memberships.length === 0 ? (
                <div className="chart-empty admin-empty-inline">暂未加入或创建任何团队</div>
              ) : (
                <div className="admin-team-list">
                  {detail.team_memberships.map((membership) => (
                    <div key={membership.team_id} className="admin-team-row">
                      <div>
                        <div className="admin-perm-name">{membership.team_name}</div>
                        <div className="admin-perm-desc">
                          加入时间：{formatDateTime(membership.joined_at)}
                        </div>
                      </div>
                      <div className="admin-team-role">
                        <span className="badge badge-system">{membership.team_role_name}</span>
                        <div className="admin-perm-desc">
                          {membership.permissions.map(permissionName).join("、")}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="admin-detail-section">
              <div className="admin-detail-section-head">
                <h4>账号操作</h4>
              </div>
              <div className="admin-account-actions">
                {detail.status === 1 ? (
                  <button
                    type="button"
                    className="btn btn-danger-outline btn-sm"
                    disabled={isSelf}
                    title={isSelf ? "不能禁用当前登录的管理员账号" : ""}
                    onClick={() => {
                      setDisableTarget(detail);
                      setDisableReason("");
                      setDisableError("");
                    }}
                  >
                    禁用账号
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setConfirmAction({ kind: "enable", user: detail })}
                  >
                    启用账号
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={isSelf}
                  title={isSelf ? "请前往个人资料修改自己的密码" : ""}
                  onClick={() =>
                    openResetModal({ id: detail.id, username: detail.username })
                  }
                >
                  重置密码
                </button>
              </div>
              {isSelf && (
                <div className="admin-self-hint">当前登录的管理员账号不能禁用自己或重置自己的密码。</div>
              )}
            </section>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirmAction !== null && confirmConfig !== null}
        title={confirmConfig?.title ?? ""}
        message={confirmConfig?.message ?? ""}
        confirmLabel={confirmConfig?.confirmLabel}
        danger={confirmConfig?.danger}
        loading={confirmLoading}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => void handleConfirm()}
      />

      <Modal
        open={disableTarget !== null}
        title="禁用账号"
        onClose={() => setDisableTarget(null)}
        width={440}
      >
        {disableTarget && (
          <div className="form-stack">
            <div className="confirm-message" style={{ marginBottom: 0 }}>
              确定禁用账号 <strong>{disableTarget.username}</strong> 吗？禁用后该用户现有会话会立即失效且无法登录。
            </div>
            <label className="field">
              <span>禁用原因（必填）</span>
              <textarea
                className="input textarea"
                value={disableReason}
                maxLength={200}
                onChange={(event) => setDisableReason(event.target.value)}
                placeholder="例如：发布违规内容、账号存在异常行为"
                autoFocus
              />
              <span className="field-hint">{disableReason.length}/200</span>
            </label>
            {disableError && <div className="form-error">{disableError}</div>}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setDisableTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={disableLoading}
                onClick={() => void handleDisable()}
              >
                {disableLoading ? "处理中…" : "确认禁用"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={resetTarget !== null}
        title="重置用户密码"
        width={460}
        onClose={() => setResetTarget(null)}
      >
        {resetTarget && (
          <div className="form-stack">
            <div className="confirm-message" style={{ marginBottom: 0 }}>
              确定重置用户 <strong>{resetTarget.username}</strong> 的密码吗？重置后该用户现有全部会话会立即失效，
              下次登录后将提示先修改密码。
            </div>
            <label className="field">
              <span>新密码（选填）</span>
              <input
                className="input"
                value={resetPasswordInput}
                onChange={(event) => setResetPasswordInput(event.target.value)}
                maxLength={20}
                placeholder="留空则自动生成 12 位随机临时密码"
                autoComplete="new-password"
                autoFocus
              />
              <span className="field-hint">如需指定新密码，须为 8 至 20 位，且同时包含字母和数字</span>
            </label>
            {resetError && <div className="form-error">{resetError}</div>}
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => setResetTarget(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={resetLoading}
                onClick={() => void handleResetPassword()}
              >
                {resetLoading ? "处理中…" : "确认重置"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={tempPassword !== null}
        title="密码已重置"
        width={460}
        onClose={() => setTempPassword(null)}
      >
        {tempPassword && (
          <div className="form-stack">
            <div className="confirm-message" style={{ marginBottom: 0 }}>
              用户 <strong>{tempPassword.username}</strong> 的密码已重置，现有会话已全部撤销。
              请将以下新密码安全告知用户，关闭弹窗后不再显示。
            </div>
            <div className="temp-password-box">
              <code>{tempPassword.password}</code>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(tempPassword.password);
                    showToast("新密码已复制", "success");
                  } catch {
                    showToast("复制失败，请手动选择复制", "error");
                  }
                }}
              >
                复制密码
              </button>
            </div>
            <div className="admin-self-hint">
              用户使用该新密码登录后会被提示先修改密码。请勿通过不安全渠道长期保存此密码。
            </div>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setTempPassword(null)}
              >
                我已记录，关闭
              </button>
            </div>
          </div>
        )}
      </Modal>
    </DesktopShell>
  );
}
