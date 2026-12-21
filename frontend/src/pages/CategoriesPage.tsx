import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, categoriesApi } from "../api";
import { useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { ConfirmDialog, EmptyState, Icon, LoadingBlock, Modal, Segmented } from "../components/ui";
import type { Category } from "../types";

export function CategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<
    { mode: "create" } | { mode: "edit"; category: Category } | null
  >(null);
  const [formType, setFormType] = useState(1);
  const [formName, setFormName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCategories(await categoriesApi.list());
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "分类加载失败", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const customCount = categories.filter((item) => !item.is_system).length;

  const openCreate = (type: number) => {
    setFormType(type);
    setFormName("");
    setError("");
    setModal({ mode: "create" });
  };

  const openEdit = (category: Category) => {
    setFormType(category.type);
    setFormName(category.name);
    setError("");
    setModal({ mode: "edit", category });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!formName.trim()) {
      setError("请输入分类名称");
      return;
    }
    setSaving(true);
    try {
      if (modal?.mode === "edit") {
        await categoriesApi.update(modal.category.id, { name: formName.trim() });
        showToast("分类已更新", "success");
      } else {
        await categoriesApi.create({ type: formType, name: formName.trim() });
        showToast("自定义分类已创建", "success");
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (category: Category) => {
    try {
      await categoriesApi.update(category.id, { enabled: category.enabled ? 0 : 1 });
      showToast(category.enabled ? "分类已停用" : "分类已启用", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "操作失败", "error");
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
      const result = await categoriesApi.remove(deleteTarget.id);
      showToast(result.message, "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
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
            disabled={customCount >= 50}
          >
            <Icon name="plus" size={14} />
            新增
          </button>
        </div>
        {items.length === 0 ? (
          <EmptyState title="暂无分类" />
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
                  {category.is_system && <span className="badge badge-system">系统</span>}
                  {category.enabled === 0 && <span className="badge badge-muted">已停用</span>}
                </div>
                <div className="category-side">
                  <span className="muted category-count">{category.transaction_count} 条流水</span>
                  {!category.is_system && (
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
                  )}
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
          <div className="page-eyebrow">CATEGORIES · 收支分类</div>
          <h1>收支分类管理</h1>
          <p>系统分类由管理员统一维护，所有用户均可使用；你也可以添加自己的打团收支分类。</p>
        </div>
        <div className="heading-actions">
          <span className="count-pill">自定义分类 {customCount} / 50</span>
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : (
        <div className="category-grid">
          {renderColumn(1, "收入分类", "打团工资、补贴与卖材料等进账")}
          {renderColumn(2, "支出分类", "拍装备、药水合剂与修理等花费")}
        </div>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑自定义分类" : "新增自定义分类"}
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
          {error && <div className="form-error">{error}</div>}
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
        title="删除自定义分类"
        message={
          <>
            确定删除分类 <strong>{deleteTarget?.name}</strong> 吗？删除后无法恢复。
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
