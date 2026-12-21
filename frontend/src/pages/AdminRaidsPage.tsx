import { useEffect, useState, type FormEvent } from "react";
import { adminApi, ApiError } from "../api";
import { useToast } from "../auth";
import { DesktopShell } from "../components/Shell";
import { ConfirmDialog, EmptyState, Icon, LoadingBlock, Modal } from "../components/ui";
import type { RaidInstance } from "../types";
import { apiAssetUrl } from "../utils";

const EXPANSIONS = ["经典旧世", "燃烧的远征", "巫妖王之怒"] as const;
const IMAGE_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const FILTERS = [
  { key: "all", label: "全部副本" },
  { key: "current", label: "当前阶段" },
  ...EXPANSIONS.map((item) => ({ key: item, label: item })),
] as const;

type FilterKey = (typeof FILTERS)[number]["key"];

interface RaidFormState {
  mode: "create" | "edit";
  id?: number;
  name: string;
  expansion: string;
  type: number;
  sort_order: string;
  enabled: number;
  is_current: number;
}

export function AdminRaidsPage() {
  const { showToast } = useToast();
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [uploadingId, setUploadingId] = useState<number | null>(null);
  const [imageDeleteTarget, setImageDeleteTarget] = useState<RaidInstance | null>(null);
  const [deletingImage, setDeletingImage] = useState(false);
  const [form, setForm] = useState<RaidFormState | null>(null);
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    setLoadError("");
    try {
      setInstances(await adminApi.raidInstances());
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) {
        setLoadError("需要管理员权限才能访问管理后台");
      } else {
        setLoadError(error instanceof ApiError ? error.message : "副本列表加载失败");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const replaceInstance = (updated: RaidInstance) => {
    setInstances((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
  };

  const openCreate = () => {
    setFormError("");
    setForm({
      mode: "create",
      name: "",
      expansion: "巫妖王之怒",
      type: 1,
      sort_order: "0",
      enabled: 1,
      is_current: 0,
    });
  };

  const openEdit = (instance: RaidInstance) => {
    setFormError("");
    setForm({
      mode: "edit",
      id: instance.id,
      name: instance.name,
      expansion: instance.expansion ?? "经典旧世",
      type: instance.type,
      sort_order: String(instance.sort_order),
      enabled: instance.enabled,
      is_current: instance.is_current,
    });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!form) return;
    const name = form.name.trim();
    if (!name) {
      setFormError("请填写副本名称");
      return;
    }
    setFormError("");
    setSaving(true);
    const payload = {
      name,
      expansion: form.expansion,
      type: form.type,
      sort_order: Number(form.sort_order) || 0,
      enabled: form.enabled,
      is_current: form.is_current,
    };
    try {
      if (form.mode === "edit" && form.id) {
        const updated = await adminApi.updateRaidInstance(form.id, payload);
        replaceInstance(updated);
        showToast("副本信息已更新", "success");
      } else {
        const created = await adminApi.createRaidInstance(payload);
        setInstances((prev) => [...prev, created]);
        showToast("副本已新增", "success");
      }
      setForm(null);
    } catch (error) {
      setFormError(error instanceof ApiError ? error.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleCurrent = async (instance: RaidInstance) => {
    try {
      const updated = await adminApi.updateRaidInstance(instance.id, {
        is_current: instance.is_current === 1 ? 0 : 1,
      });
      replaceInstance(updated);
      showToast(
        updated.is_current === 1 ? "已设为当前阶段副本" : "已取消当前阶段标记",
        "success",
      );
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "操作失败，请稍后重试", "error");
    }
  };

  const handleUpload = async (instance: RaidInstance, file: File) => {
    if (!IMAGE_TYPES.includes(file.type)) {
      showToast("仅支持 JPG、PNG、WebP 格式的图片", "error");
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      showToast("图片大小不能超过 2MB", "error");
      return;
    }
    setUploadingId(instance.id);
    try {
      const updated = await adminApi.uploadRaidImage(instance.id, file);
      replaceInstance(updated);
      showToast("副本贴图已更新", "success");
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "上传失败，请稍后重试", "error");
    } finally {
      setUploadingId(null);
    }
  };

  const handleDeleteImage = async () => {
    if (!imageDeleteTarget) return;
    setDeletingImage(true);
    try {
      const updated = await adminApi.deleteRaidImage(imageDeleteTarget.id);
      replaceInstance(updated);
      setImageDeleteTarget(null);
      showToast("副本贴图已删除", "success");
    } catch (error) {
      showToast(error instanceof ApiError ? error.message : "删除失败，请稍后重试", "error");
    } finally {
      setDeletingImage(false);
    }
  };

  const visible =
    filter === "all"
      ? instances
      : filter === "current"
        ? instances.filter((item) => item.is_current === 1)
        : instances.filter((item) => item.expansion === filter);

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">ADMIN · 副本与贴图</div>
          <h1>副本字典与当前阶段维护</h1>
          <p>维护移动端选副本页展示的当前阶段副本，以及每个副本的展示贴图。</p>
        </div>
        <div className="heading-actions">
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={15} />
            新增副本
          </button>
        </div>
      </div>

      <div className="notice-banner admin-raid-tip">
        <span>
          贴图规格：建议尺寸 <strong>640 × 360 px（16:9）</strong>，支持 JPG / PNG / WebP，单张不超过{" "}
          <strong>2MB</strong>；未上传贴图时会显示默认占位图。
        </span>
      </div>

      <div className="filter-panel admin-raid-filter">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`preset-chip ${filter === item.key ? "active" : ""}`}
            onClick={() => setFilter(item.key)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loadError && <div className="form-error">{loadError}</div>}

      {loading ? (
        <div className="panel">
          <LoadingBlock text="正在加载副本列表…" />
        </div>
      ) : visible.length === 0 ? (
        <div className="panel">
          <EmptyState
            title="暂无副本"
            description={
              filter === "current" ? "还没有副本被标记为当前阶段。" : "可以点击右上角新增副本。"
            }
          />
        </div>
      ) : (
        <div className="admin-raid-list">
          {visible.map((instance) => (
            <div
              key={instance.id}
              className={`panel admin-raid-row ${instance.enabled === 0 ? "is-disabled" : ""}`}
            >
              <div className="admin-raid-thumb-wrap">
                {instance.image_url ? (
                  <img
                    className="admin-raid-thumb"
                    src={apiAssetUrl(instance.image_url)}
                    alt={instance.name}
                  />
                ) : (
                  <span className="admin-raid-thumb admin-raid-thumb-empty">
                    <Icon name="book" size={22} />
                    未上传贴图
                  </span>
                )}
              </div>
              <div className="admin-raid-info">
                <div className="admin-raid-name-line">
                  <strong>{instance.name}</strong>
                  {instance.is_current === 1 && (
                    <span className="badge badge-gold">当前阶段</span>
                  )}
                  {instance.enabled === 0 && <span className="badge badge-muted">已停用</span>}
                </div>
                <div className="admin-raid-meta">
                  {instance.expansion ?? "未设置版本"} · {instance.type_name} · 排序{" "}
                  {instance.sort_order}
                </div>
              </div>
              <div className="admin-raid-actions">
                <button
                  type="button"
                  className={`btn btn-sm ${instance.is_current === 1 ? "btn-ghost" : "btn-primary"}`}
                  onClick={() => void handleToggleCurrent(instance)}
                >
                  {instance.is_current === 1 ? "取消当前阶段" : "设为当前阶段"}
                </button>
                <label
                  className={`btn btn-sm btn-ghost admin-upload-btn ${
                    uploadingId === instance.id ? "is-loading" : ""
                  }`}
                >
                  {uploadingId === instance.id
                    ? "上传中…"
                    : instance.image_url
                      ? "更换贴图"
                      : "上传贴图"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    disabled={uploadingId === instance.id}
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = "";
                      if (file) void handleUpload(instance, file);
                    }}
                  />
                </label>
                {instance.image_url && (
                  <button
                    type="button"
                    className="btn btn-sm btn-danger-outline"
                    disabled={uploadingId === instance.id}
                    onClick={() => setImageDeleteTarget(instance)}
                  >
                    删除贴图
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => openEdit(instance)}
                >
                  编辑
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={form !== null}
        title={form?.mode === "edit" ? "编辑副本" : "新增副本"}
        onClose={() => setForm(null)}
        width={520}
      >
        {form && (
          <form className="form-stack" onSubmit={handleSave}>
            <label className="field">
              <span>副本名称</span>
              <input
                className="input"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="例如：冰冠堡垒"
                maxLength={64}
              />
            </label>
            <div className="form-row-2">
              <label className="field">
                <span>所属版本</span>
                <select
                  className="input"
                  value={form.expansion}
                  onChange={(event) => setForm({ ...form, expansion: event.target.value })}
                >
                  {EXPANSIONS.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>副本类型</span>
                <select
                  className="input"
                  value={form.type}
                  onChange={(event) => setForm({ ...form, type: Number(event.target.value) })}
                >
                  <option value={1}>团本</option>
                  <option value={2}>五人本</option>
                  <option value={3}>其他</option>
                </select>
              </label>
            </div>
            <div className="form-row-2">
              <label className="field">
                <span>排序号（越小越靠前）</span>
                <input
                  className="input"
                  inputMode="numeric"
                  value={form.sort_order}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      sort_order: event.target.value.replace(/[^\d-]/g, ""),
                    })
                  }
                />
              </label>
              <div className="field">
                <span>状态设置</span>
                <div className="admin-raid-check-row">
                  <label className="checkbox-row compact">
                    <input
                      type="checkbox"
                      checked={form.is_current === 1}
                      onChange={(event) =>
                        setForm({ ...form, is_current: event.target.checked ? 1 : 0 })
                      }
                    />
                    当前阶段
                  </label>
                  <label className="checkbox-row compact">
                    <input
                      type="checkbox"
                      checked={form.enabled === 1}
                      onChange={(event) =>
                        setForm({ ...form, enabled: event.target.checked ? 1 : 0 })
                      }
                    />
                    启用
                  </label>
                </div>
              </div>
            </div>
            {formError && <div className="form-error">{formError}</div>}
            <div className="modal-actions">
              <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
                取消
              </button>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "保存中…" : "保存"}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={imageDeleteTarget !== null}
        title="删除副本贴图"
        message={
          <>
            确定删除副本 <strong>{imageDeleteTarget?.name}</strong> 的贴图吗？删除后移动端会显示默认占位图。
          </>
        }
        confirmLabel="确认删除"
        danger
        width={420}
        loading={deletingImage}
        onCancel={() => setImageDeleteTarget(null)}
        onConfirm={() => void handleDeleteImage()}
      />
    </DesktopShell>
  );
}
