import { useCallback, useEffect, useState, type FormEvent } from "react";
import { adminApi, ApiError } from "../api";
import { useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { ConfirmDialog, EmptyState, Icon, LoadingBlock, Modal, Segmented } from "../components/ui";
import type { Category } from "../types";

export function AdminCategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [modal, setModal] = useState<
    { mode: "create"; type: number } | { mode: "edit"; category: Category } | null
  >(null);
  const [formType, setFormType] = useState(1);
  const [formName, setFormName] = useState("");
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      setCategories(await adminApi.categories());
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setLoadError("需要管理员权限才能访问管理后台");
      } else {
        setLoadError(error instanceof ApiError ? error.message : "系统分类加载失败");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = (type: number) => {
    setFormType(type);
    setFormName("");
    setFormError("");
    setModal({ mode: "create", type });
  };

  const openEdit = (category: Category) => {
    setFormType(category.type);
    setFormName(category.name);
    setFormError("");
    setModal({ mode: "edit", category });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setFormError("");
    const name = formName.trim();
    if (!name) {
      setFormError("请输入分类名称");
      return;
    }
    setSaving(true);
    try {
      if (modal?.mode === "edit") {
        await adminApi.updateCategory(modal.category.id, { name });
        showToast("系统分类已更新", "success");
      } else {
        await adminApi.createCategory({ type: formType, name });
        showToast("系统分类已新增，所有用户均可使用", "success");
      }
      setModal(null);
      await load();
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (category: Category) => {
    try {
      await adminApi.updateCategory(category.id, { enabled: category.enabled ? 0 : 1 });
      showToast(category.enabled ? "系统分类已停用" : "系统分类已启用", "success");
      await load();
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "操作失败，请稍后重试", "error");
    }
  };

  const askDelete = (category: Category) => {
    if (category.transaction_count > 0) {
      showToast(
        `该分类已被 ${category.transaction_count} 条流水引用，不能删除，只能停用`,
        "error",
      );
      return;
    }
    setDeleteTarget(category);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await adminApi.deleteCategory(deleteTarget.id);
      showToast(result.message, "success");
      setDeleteTarget(null);
      await load();
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "删除失败，请稍后重试", "error");
    } finally {
      setDeleting(false);
    }
  };

  const renderColumn = (type: number, title: string, subtitle: string) => {
    const items = categories.filter((item) => item.type === type);
    return (
      <section className="panel category-column">
        <div className="category-column-head">
          <div>
            <h3>{title}</h3>
            <p>{subtitle}</p>
          </div>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => openCreate(type)}
          >
            <Icon name="plus" size={14} />
            新增
          </button>
        </div>
        {items.length === 0 ? (
          <EmptyState title="暂无系统分类" />
        ) : (
          <div className="category-list">
            {items.map((category) => (
              <div
                key={category.id}
                className={`category-row ${category.enabled === 0 ? "disabled" : ""}`}
              >
                <div className="category-main">
                  <span className={`category-dot ${type === 1 ? "income" : "expense"}`} />
                  <span className="category-name">{category.name}</span>
                  <span className="badge badge-system">系统</span>
                  {category.enabled === 0 && <span className="badge badge-muted">已停用</span>}
                </div>
                <div className="category-side">
                  <span className="muted category-count">{category.transaction_count} 条流水</span>
                  <div className="row-actions">
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => openEdit(category)}
                    >
                      编辑
                    </button>
                    <button
                      type="button"
                      className="link-action"
                      onClick={() => void handleToggle(category)}
                    >
                      {category.enabled === 1 ? "停用" : "启用"}
                    </button>
                    <button
                      type="button"
                      className="link-action danger"
                      onClick={() => askDelete(category)}
                    >
                      删除
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    );
  };

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADMIN · 系统分类</div>
          <h1>系统收支分类维护</h1>
          <p>管理员维护的系统级分类，所有注册用户均可直接使用。</p>
        </div>
      </div>

      {loadError && <div className="form-error">{loadError}</div>}

      {loading ? (
        <div className="panel">
          <LoadingBlock text="正在加载系统分类…" />
        </div>
      ) : (
        <div className="category-grid">
          {renderColumn(1, "收入分类", "所有用户可见的系统收入分类")}
          {renderColumn(2, "支出分类", "所有用户可见的系统支出分类")}
        </div>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑系统分类" : "新增系统分类"}
        onClose={() => setModal(null)}
        width={440}
      >
        <form className="form-stack" onSubmit={handleSave}>
          {modal?.mode === "create" && (
            <div className="field">
              <span>分类类型</span>
              <Segmented
                options={[
                  { value: 1, label: "收入分类" },
                  { value: 2, label: "支出分类" },
                ]}
                value={formType}
                onChange={setFormType}
              />
            </div>
          )}
          <label className="field">
            <span>分类名称</span>
            <input
              className="input"
              value={formName}
              onChange={(event) => setFormName(event.target.value)}
              placeholder="1 至 10 个字符，同类型下不可重名"
              maxLength={10}
              autoFocus
            />
            <span className="field-hint">{formName.length}/10</span>
          </label>
          <div className="notice-banner">
            <span>系统分类保存后会对所有用户生效；如已有用户流水引用，则只能停用不能删除。</span>
          </div>
          {formError && <div className="form-error">{formError}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "正在保存…" : "保存分类"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除系统分类"
        message={
          <>
            确定删除系统分类 <strong>{deleteTarget?.name}</strong> 吗？删除后所有用户都将无法再使用。
          </>
        }
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </DesktopShell>
  );
}
