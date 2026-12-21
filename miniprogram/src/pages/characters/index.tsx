import { useCallback, useEffect, useState } from "react";
import { View, Text, Input, Textarea, Button } from "@tarojs/components";
import { ApiError, charactersApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { ClassEmblem } from "../../components/ClassEmblem";
import { MobileShell } from "../../components/Shell";
import {
  ConfirmDialog,
  EmptyState,
  Icon,
  LoadingBlock,
  MobileSelect,
  Modal,
} from "../../components/ui";
import type { Character } from "../../types";
import { FACTIONS, GAME_CLASSES, factionLabel } from "../../utils";

function CharactersContent() {
  const { showToast } = useToast();
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<
    { mode: "create" } | { mode: "edit"; character: Character } | null
  >(null);
  const [form, setForm] = useState({
    name: "",
    server: "时光服",
    faction: 2,
    class_name: "法师",
    spec: "",
    note: "",
  });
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
    setForm({ name: "", server: "时光服", faction: 2, class_name: "法师", spec: "", note: "" });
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

  const handleSave = async () => {
    if (saving) return;
    setError("");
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
      setError(err instanceof ApiError ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  };

  const handleSetDefault = async (character: Character) => {
    try {
      await charactersApi.setDefault(character.id);
      showToast("已设为默认角色", "success");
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
    <MobileShell>
      <View className="m-section-head">
        <View>
          <Text className="t-h2">我的冒险角色</Text>
          <View className="m-sub">已创建 {characters.length} / 30</View>
        </View>
        <Button className="btn btn-primary btn-sm" onClick={openCreate}>
          <Icon name="plus" size={14} />
          新增
        </Button>
      </View>

      {loading ? (
        <View className="panel">
          <LoadingBlock />
        </View>
      ) : characters.length === 0 ? (
        <View className="panel">
          <EmptyState
            title="还没有角色"
            description="创建角色后可自动关联记账并统计盈亏。"
            action={
              <Button className="btn btn-primary btn-sm" onClick={openCreate}>
                创建角色
              </Button>
            }
          />
        </View>
      ) : (
        <View className="m-char-list">
          {characters.map((character) => (
            <View key={character.id} className="panel m-char-card">
              <View className="m-char-head">
                <ClassEmblem className={character.class_name} small />
                <View className="m-char-info">
                  <View className="m-char-title-row">
                    <Text className="t-strong">{character.name}</Text>
                    {character.is_default === 1 && <Text className="badge badge-gold">默认</Text>}
                  </View>
                  <View className="m-sub">
                    {character.class_name}
                    {character.spec ? ` · ${character.spec}` : ""} · {factionLabel(character.faction)}
                  </View>
                  <View className="m-sub">
                    {character.server} · {character.transaction_count} 条流水
                  </View>
                </View>
              </View>
              {character.note && <View className="m-char-note">{character.note}</View>}
              <View className="m-card-actions">
                {character.is_default === 1 ? (
                  <Text className="m-sub">当前默认角色</Text>
                ) : (
                  <Text className="link-action" onClick={() => void handleSetDefault(character)}>
                    设为默认
                  </Text>
                )}
                <View className="row-actions">
                  <Text className="link-action" onClick={() => openEdit(character)}>
                    编辑
                  </Text>
                  <Text className="link-action danger" onClick={() => setDeleteTarget(character)}>
                    删除
                  </Text>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      <Modal
        open={modal !== null}
        title={modal?.mode === "edit" ? "编辑角色" : "新增角色"}
        onClose={() => setModal(null)}
        width={342}
      >
        <View className="form-stack">
          <View className="field">
            <Text>角色名</Text>
            <Input
              className="input"
              value={form.name}
              onInput={(event) => setForm({ ...form, name: event.detail.value })}
              placeholder="2 至 20 位中文、字母或数字"
              maxlength={20}
            />
          </View>
          <View className="field">
            <Text>服务器</Text>
            <Input
              className="input"
              value={form.server}
              onInput={(event) => setForm({ ...form, server: event.detail.value })}
              maxlength={32}
            />
          </View>
          <View className="form-row-2">
            <View className="field">
              <Text>阵营</Text>
              <MobileSelect<number>
                value={form.faction}
                onChange={(value) => setForm({ ...form, faction: value })}
                options={Object.entries(FACTIONS).map(([value, label]) => ({
                  value: Number(value),
                  label,
                }))}
              />
            </View>
            <View className="field">
              <Text>职业</Text>
              <MobileSelect<string>
                value={form.class_name}
                onChange={(value) => setForm({ ...form, class_name: value })}
                options={GAME_CLASSES.map((item) => ({ value: item, label: item }))}
              />
            </View>
          </View>
          <View className="field">
            <Text>专精（选填）</Text>
            <Input
              className="input"
              value={form.spec}
              onInput={(event) => setForm({ ...form, spec: event.detail.value })}
              maxlength={20}
            />
          </View>
          <View className="field">
            <Text>备注（选填）</Text>
            <Textarea
              className="input textarea"
              value={form.note}
              onInput={(event) => setForm({ ...form, note: event.detail.value })}
              maxlength={100}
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
              {saving ? "保存中…" : "保存角色"}
            </Button>
          </View>
        </View>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        title="删除角色"
        width={330}
        message={
          <>
            确定删除角色 <Text className="t-strong">{deleteTarget?.name}</Text> 吗？
            {deleteTarget && deleteTarget.transaction_count > 0
              ? `该角色关联 ${deleteTarget.transaction_count} 条流水，历史流水仍会保留。`
              : "删除后不可用于新记账。"}
          </>
        }
        confirmLabel="确认删除"
        danger
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </MobileShell>
  );
}

export default function CharactersPage() {
  return (
    <RequireAuth>
      <CharactersContent />
    </RequireAuth>
  );
}
