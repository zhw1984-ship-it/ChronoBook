import { useCallback, useEffect, useState } from "react";
import { View, Text, Input, Button } from "@tarojs/components";
import { ApiError, categoriesApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import {
  ConfirmDialog,
  Icon,
  LoadingBlock,
  Modal,
  Segmented,
} from "../../components/ui";
import type { Category } from "../../types";

function CategoriesContent() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeTab, setTypeTab] = useState(1);
  const [modal, setModal] = useState<
    { mode: "create" } | { mode: "edit"; category: Category } | null
  >(null);
  const [name, setName] = useState("");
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
  const visible = categories.filter((item) => item.type === typeTab);

  const handleSave = async () => {
    if (saving) return;
    setError("");
    if (!name.trim()) {
      setError("请输入分类名称");
      return;
    }
    setSaving(true);
    try {
      if (modal?.mode === "edit") {
        await categoriesApi.update(modal.category.id, { name: name.trim() });
        showToast("分类已更新", "success");
      } else {
        await categoriesApi.create({ type: Number(typeTab), name: name.trim() });
        showToast("分类已创建", "success");
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (category: Category) => {
    try {
      await categoriesApi.update(category.id, { enabled: category.enabled ? 0 : 1 });
      showToast(category.enabled ? "已停用" : "已启用", "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "操作失败", "error");
    }
  };

  const askDelete = (category: Category) => {
    if (category.transaction_count > 0) {
      showToast(`已被 ${category.transaction_count} 条流水引用，只能停用`, "error");
      return;
    }
    setDeleteTarget(category);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await categoriesApi.remove(deleteTarget.id);
      showToast("分类已删除", "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <MobileShell showNav={false}>
      <View className="m-section-head">
        <View>
          <Text className="t-h2">分类管理</Text>
          <View className="m-sub">自定义分类 {customCount} / 50</View>
        </View>
        <Button
          className="btn btn-primary btn-sm"
          disabled={customCount >= 50}
          onClick={() => {
            setError("");
            setName("");
            setModal({ mode: "create" });
          }}
        >
          <Icon name="plus" size={14} />
          新增
        </Button>
      </View>
      <Segmented
        className="m-full-seg"
        options={[
          { value: 1, label: "收入分类" },
          { value: 2, label: "支出分类" },
        ]}
        value={typeTab}
        onChange={(value) => setTypeTab(Number(value))}
      />
      {loading ? (
        <View className="panel">
          <LoadingBlock />
        </View>
      ) : (
        <View className="m-cat-list">
          {visible.map((category) => (
            <View
              key={category.id}
              className={`panel m-cat-row ${category.enabled === 0 ? "disabled" : ""}`}
            >
              <View className="m-cat-main">
                <View className={`category-dot ${category.type === 1 ? "income" : "expense"}`} />
                <Text>{category.name}</Text>
                {category.is_system && <Text className="badge badge-system">系统</Text>}
                {category.enabled === 0 && <Text className="badge badge-muted">停用</Text>}
              </View>
              <View className="m-cat-side">
                <Text className="m-sub">{category.transaction_count} 条</Text>
                {!category.is_system && (
                  <View className="row-actions">
                    <Text
                      className="link-action"
                      onClick={() => {
                        setError("");
                        setName(category.name);
                        setModal({ mode: "edit", category });
                      }}
                    >
                      编辑
                    </Text>
                    <Text className="link-action" onClick={() => void handleToggle(category)}>
                      {category.enabled === 1 ? "停用" : "启用"}
                    </Text>
                    <Text className="link-action danger" onClick={() => askDelete(category)}>
                      删除
                    </Text>
                  </View>
                )}
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑分类" : "新增自定义分类"}
        onClose={() => setModal(null)}
        width={330}
      >
        <View className="form-stack">
          <View className="field">
            <Text>分类名称</Text>
            <Input
              className="input"
              value={name}
              onInput={(event) => setName(event.detail.value)}
              maxlength={10}
              placeholder="1 至 10 个字符"
            />
          </View>
          {error && <View className="form-error">{error}</View>}
          <View className="modal-actions">
            <Button className="btn btn-ghost" onClick={() => setModal(null)}>
              取消
            </Button>
            <Button
              className="btn btn-primary"
              disabled={saving}
              onClick={() => void handleSave()}
            >
              {saving ? "保存中…" : "保存"}
            </Button>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除分类"
        width={330}
        message={`确定删除分类「${deleteTarget?.name ?? ""}」吗？`}
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </MobileShell>
  );
}

export default function CategoriesPage() {
  return (
    <RequireAuth>
      <CategoriesContent />
    </RequireAuth>
  );
}
