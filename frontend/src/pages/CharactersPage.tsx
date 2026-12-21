import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiError, charactersApi } from "../api";
import { useToast } from "../auth";
import { ClassEmblem } from "../components/ClassEmblem";
import { DesktopShell } from "../components/Shell";
import { ConfirmDialog, EmptyState, Icon, LoadingBlock, Modal } from "../components/ui";
import type { Character } from "../types";
import { CLASS_COLORS, FACTIONS, GAME_CLASSES, factionLabel } from "../utils";

interface CharacterFormState {
  name: string;
  server: string;
  faction: number;
  class_name: string;
  spec: string;
  note: string;
}

const EMPTY_FORM: CharacterFormState = {
  name: "",
  server: "时光服",
  faction: 2,
  class_name: "法师",
  spec: "",
  note: "",
};

export function CharactersPage() {
  const { showToast } = useToast();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<{ mode: "create" } | { mode: "edit"; character: Character } | null>(
    null,
  );
  const [form, setForm] = useState<CharacterFormState>(EMPTY_FORM);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Character | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setCharacters(await charactersApi.list());
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "角色加载失败", "error");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setError("");
    setForm(EMPTY_FORM);
    setModal({ mode: "create" });
  };

  const openEdit = (character: Character) => {
    setError("");
    setForm({
      name: character.name,
      server: character.server,
      faction: character.faction,
      class_name: character.class_name,
      spec: character.spec ?? "",
      note: character.note ?? "",
    });
    setModal({ mode: "edit", character });
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.name.trim()) {
      setError("请输入角色名");
      return;
    }
    if (!form.server.trim()) {
      setError("请输入服务器");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        server: form.server.trim(),
        faction: form.faction,
        class_name: form.class_name,
        spec: form.spec.trim() ? form.spec.trim() : null,
        note: form.note.trim() ? form.note.trim() : null,
      };
      if (modal?.mode === "edit") {
        await charactersApi.update(modal.character.id, payload);
        showToast("角色已更新", "success");
      } else {
        await charactersApi.create(payload);
        showToast("角色已创建", "success");
      }
      setModal(null);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (character: Character) => {
    try {
      await charactersApi.setDefault(character.id);
      showToast(`已将 ${character.name} 设为默认角色`, "success");
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "设置失败", "error");
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const result = await charactersApi.remove(deleteTarget.id);
      showToast(result.message, "success");
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">CHARACTERS · 角色管理</div>
          <h1>我的冒险角色</h1>
          <p>绑定游戏角色，按角色查看每一场团的投入与收获。</p>
        </div>
        <div className="heading-actions">
          <span className="count-pill">已创建 {characters.length} / 30</span>
          <button type="button" className="btn btn-primary" onClick={openCreate}>
            <Icon name="plus" size={16} />
            新增角色
          </button>
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : characters.length === 0 ? (
        <div className="panel">
          <EmptyState
            title="还没有角色"
            description="创建你的第一个角色，之后记一笔时就能自动关联默认角色。"
            action={
              <button type="button" className="btn btn-primary" onClick={openCreate}>
                创建第一个角色
              </button>
            }
          />
        </div>
      ) : (
        <div className="character-grid">
          {characters.map((character) => (
            <div key={character.id} className="panel character-card">
              <div
                className="character-banner"
                style={{
                  background: `linear-gradient(135deg, ${
                    CLASS_COLORS[character.class_name] ?? "#d9b45b"
                  }33, transparent 65%)`,
                }}
              >
                <ClassEmblem className={character.class_name} />
                <div className="character-title">
                  <div className="character-name-line">
                    <h3>{character.name}</h3>
                    {character.is_default === 1 && <span className="badge badge-gold">默认</span>}
                  </div>
                  <div className="character-meta">
                    {character.class_name}
                    {character.spec ? ` · ${character.spec}` : ""} · {factionLabel(character.faction)}
                  </div>
                </div>
              </div>
              <div className="character-body">
                <div className="character-info-row">
                  <span className="muted">服务器</span>
                  <span>{character.server}</span>
                </div>
                <div className="character-info-row">
                  <span className="muted">关联流水</span>
                  <span>{character.transaction_count} 条</span>
                </div>
                <div className="character-note">{character.note || "暂无备注"}</div>
              </div>
              <div className="character-actions">
                {character.is_default === 1 ? (
                  <span className="default-indicator">当前默认角色</span>
                ) : (
                  <button
                    type="button"
                    className="link-action"
                    onClick={() => void handleSetDefault(character)}
                  >
                    设为默认
                  </button>
                )}
                <div className="row-actions">
                  <button type="button" className="link-action" onClick={() => openEdit(character)}>
                    编辑
                  </button>
                  <button
                    type="button"
                    className="link-action danger"
                    onClick={() => setDeleteTarget(character)}
                  >
                    删除
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑角色" : "新增角色"}
        onClose={() => setModal(null)}
        width={540}
      >
        <form className="form-stack" onSubmit={handleSave}>
          <div className="form-row-2">
            <label className="field">
              <span>角色名</span>
              <input
                className="input"
                value={form.name}
                onChange={(event) => setForm({ ...form, name: event.target.value })}
                placeholder="2 至 20 位中文、字母或数字"
                maxLength={20}
                autoFocus
              />
            </label>
            <label className="field">
              <span>服务器</span>
              <input
                className="input"
                value={form.server}
                onChange={(event) => setForm({ ...form, server: event.target.value })}
                placeholder="例如：时光服"
                maxLength={32}
              />
            </label>
          </div>
          <div className="form-row-2">
            <label className="field">
              <span>阵营</span>
              <select
                className="input"
                value={form.faction}
                onChange={(event) => setForm({ ...form, faction: Number(event.target.value) })}
              >
                {Object.entries(FACTIONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span>职业</span>
              <select
                className="input"
                value={form.class_name}
                onChange={(event) => setForm({ ...form, class_name: event.target.value })}
              >
                {GAME_CLASSES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="field">
            <span>专精（选填）</span>
            <input
              className="input"
              value={form.spec}
              onChange={(event) => setForm({ ...form, spec: event.target.value })}
              placeholder="例如：奥术、防护、恢复"
              maxLength={20}
            />
          </label>
          <label className="field">
            <span>备注（选填）</span>
            <textarea
              className="input textarea"
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              placeholder="例如：主号、固定团治疗"
              maxLength={100}
            />
          </label>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={() => setModal(null)}>
              取消
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "正在保存…" : "保存角色"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除角色"
        message={
          <>
            确定删除角色 <strong>{deleteTarget?.name}</strong> 吗？
            {deleteTarget && deleteTarget.transaction_count > 0 ? (
              <>
                该角色已关联 <strong>{deleteTarget.transaction_count}</strong>{" "}
                条流水，删除后历史流水仍会保留原角色名并计入统计。
              </>
            ) : (
              "删除后该角色不可再用于新记账。"
            )}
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
