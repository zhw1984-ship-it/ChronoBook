import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiError, transactionsApi } from "../api";
import { useToast } from "../auth";
import type { Category, Character, RaidInstance, Transaction } from "../types";
import {
  MAX_AMOUNT_COPPER,
  combineCopper,
  formatMoney,
  localInputFromUtc,
  localInputToIso,
  splitCopper,
  toLocalInputValue,
} from "../utils";
import { MobileSelect, Segmented } from "./ui";

export interface TransactionDraft {
  type: number;
  gold: string;
  silver: string;
  copper: string;
  categoryId: number | "";
  characterId: number | "";
  instanceId: number | "";
  occurredLocal: string;
  note: string;
  itemName?: string;
}

export function TransactionForm({
  categories,
  characters,
  instances,
  initial,
  initialType = 1,
  mode,
  mobile = false,
  draft = null,
  onSaved,
  onPickRaid,
}: {
  categories: Category[];
  characters: Character[];
  instances: RaidInstance[];
  initial?: Transaction | null;
  initialType?: number;
  mode: "create" | "edit";
  mobile?: boolean;
  draft?: TransactionDraft | null;
  onSaved: (transaction: Transaction, options?: { keepOpen?: boolean }) => void;
  onPickRaid?: (draft: TransactionDraft) => void;
}) {
  const { showToast } = useToast();
  const startType = draft ? draft.type : initial?.type ?? initialType;
  const initialParts = initial ? splitCopper(initial.amount_copper) : { gold: 0, silver: 0, copper: 0 };
  const defaultCharacter = characters.find((item) => item.is_default === 1);
  const [type, setType] = useState<number>(startType);
  const [gold, setGold] = useState<string>(draft ? draft.gold : initial ? String(initialParts.gold) : "");
  const [silver, setSilver] = useState<string>(
    draft ? draft.silver : initial ? String(initialParts.silver) : "",
  );
  const [copper, setCopper] = useState<string>(
    draft ? draft.copper : initial ? String(initialParts.copper) : "",
  );
  const [categoryId, setCategoryId] = useState<number | "">(
    draft
      ? draft.categoryId
      : initial?.category_id ??
          categories.find((item) => item.type === startType && item.enabled === 1)?.id ??
          "",
  );
  const [characterId, setCharacterId] = useState<number | "">(
    draft
      ? draft.characterId
      : initial
        ? initial.character_id ?? ""
        : defaultCharacter?.id ?? "",
  );
  const [instanceId, setInstanceId] = useState<number | "">(
    draft ? draft.instanceId : initial?.raid_instance_id ?? "",
  );
  const [occurredLocal, setOccurredLocal] = useState<string>(
    draft
      ? draft.occurredLocal
      : initial
        ? localInputFromUtc(initial.occurred_at)
        : toLocalInputValue(new Date()),
  );
  const [note, setNote] = useState<string>(draft ? draft.note : initial?.note ?? "");
  const [itemName, setItemName] = useState<string>(
    draft ? draft.itemName ?? "" : initial?.item_name ?? "",
  );
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const categoryOptions = useMemo(
    () =>
      categories.filter(
        (item) =>
          item.type === type && (item.enabled === 1 || item.id === initial?.category_id),
      ),
    [categories, type, initial?.category_id],
  );

  useEffect(() => {
    if (mode !== "create") return;
    const exists = categoryOptions.some((item) => item.id === categoryId);
    if (!exists) {
      setCategoryId(categoryOptions[0]?.id ?? "");
    }
  }, [categoryOptions, categoryId, mode]);

  const handleTypeChange = (nextType: number) => {
    setType(nextType);
    const first = categories.find(
      (item) => item.type === nextType && item.enabled === 1,
    );
    setCategoryId(first?.id ?? "");
  };

  const toNumber = (value: string) => {
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed < 0) return 0;
    return Math.trunc(parsed);
  };

  const totalCopper = combineCopper(toNumber(gold), toNumber(silver), toNumber(copper));

  const validate = (): string => {
    if (toNumber(gold) > 9_999_999) return "金币部分不能超过 9,999,999";
    if (toNumber(silver) > 99 || toNumber(copper) > 99) return "银币与铜币部分须在 0 至 99 之间";
    if (totalCopper <= 0) return "请输入大于 0 的金额";
    if (totalCopper > MAX_AMOUNT_COPPER) return "金额不得超过 9999999 金 99 银 99 铜";
    if (!categoryId) return "请选择分类";
    if (!occurredLocal) return "请选择发生时间";
    return "";
  };

  const submit = async (keepOpen = false) => {
    if (submitting) return;
    setError("");
    if (mode === "edit" && !initial) {
      setError("未找到待修改的流水，无法保存");
      return;
    }
    const validation = validate();
    if (validation) {
      setError(validation);
      return;
    }
    setSubmitting(true);
    const payload = {
      type,
      amount_copper: totalCopper,
      category_id: Number(categoryId),
      character_id: characterId === "" ? null : Number(characterId),
      raid_instance_id: instanceId === "" ? null : Number(instanceId),
      occurred_at: localInputToIso(occurredLocal),
      note: note.trim() ? note.trim() : null,
      item_name: itemName.trim() ? itemName.trim() : null,
    };
    try {
      if (mode === "edit") {
        if (!initial) return;
        const result = await transactionsApi.update(initial.id, {
          ...payload,
          expected_updated_at: initial.updated_at,
        });
        showToast("流水已更新", "success");
        onSaved(result);
        return;
      }
      const result = await transactionsApi.create(payload);
      showToast(keepOpen ? "已保存，继续记下一笔" : "已记入账本", "success");
      onSaved(result, { keepOpen });
      if (keepOpen) {
        setGold("");
        setSilver("");
        setCopper("");
        setNote("");
        setItemName("");
        const first = categories.find(
          (item) => item.type === type && item.enabled === 1,
        );
        setCategoryId(first?.id ?? "");
        setOccurredLocal(toLocalInputValue(new Date()));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submit(false);
  };

  const selectedInstance = instances.find((item) => item.id === instanceId);

  const buildDraft = (): TransactionDraft => ({
    type,
    gold,
    silver,
    copper,
    categoryId,
    characterId,
    instanceId,
    occurredLocal,
    note,
    itemName,
  });

  return (
    <form className="transaction-form" onSubmit={handleSubmit}>
      <div className="form-section">
        <div className="form-label-row">
          <span className="field-label">流水类型</span>
          <Segmented
            options={[
              { value: 1, label: "收入" },
              { value: 2, label: "支出" },
            ]}
            value={type}
            onChange={handleTypeChange}
          />
        </div>
      </div>

      <div className="form-section">
        <span className="field-label">金额</span>
        <div className="money-inputs">
          <label className="money-field gold">
            <input
              className="input"
              inputMode="numeric"
              value={gold}
              onChange={(event) => setGold(event.target.value.replace(/[^\d]/g, ""))}
              placeholder="0"
            />
            <span>金</span>
          </label>
          <label className="money-field silver">
            <input
              className="input"
              inputMode="numeric"
              value={silver}
              onChange={(event) => setSilver(event.target.value.replace(/[^\d]/g, ""))}
              placeholder="0"
            />
            <span>银</span>
          </label>
          <label className="money-field copper">
            <input
              className="input"
              inputMode="numeric"
              value={copper}
              onChange={(event) => setCopper(event.target.value.replace(/[^\d]/g, ""))}
              placeholder="0"
            />
            <span>铜</span>
          </label>
        </div>
        <div className="money-preview">
          合计：<strong>{formatMoney(totalCopper)}</strong>
        </div>
      </div>

      <div className="form-row-2">
        {mobile ? (
          <div className="field">
            <span>分类</span>
            <MobileSelect<number | "">
              value={categoryId}
              onChange={(value) => setCategoryId(value)}
              placeholder="请选择分类"
              options={
                categoryOptions.length === 0
                  ? [{ value: "", label: "暂无可用分类" }]
                  : categoryOptions.map((category) => ({
                      value: category.id as number | "",
                      label: `${category.name}${category.is_system ? "（系统）" : ""}`,
                    }))
              }
            />
          </div>
        ) : (
          <label className="field">
            <span>分类</span>
            <select
              className="input"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value ? Number(event.target.value) : "")}
            >
              {categoryOptions.length === 0 && <option value="">暂无可用分类</option>}
              {categoryOptions.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.is_system ? "（系统）" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
        {mobile ? (
          <div className="field">
            <span>角色</span>
            <MobileSelect<number | "">
              value={characterId}
              onChange={(value) => setCharacterId(value)}
              placeholder="不指定角色"
              options={[
                { value: "", label: "不指定角色" },
                ...characters.map((character) => ({
                  value: character.id as number | "",
                  label: `${character.name} · ${character.server}${character.is_default ? "（默认）" : ""}`,
                })),
              ]}
            />
          </div>
        ) : (
          <label className="field">
            <span>角色</span>
            <select
              className="input"
              value={characterId}
              onChange={(event) =>
                setCharacterId(event.target.value ? Number(event.target.value) : "")
              }
            >
              <option value="">不指定角色</option>
              {characters.map((character) => (
                <option key={character.id} value={character.id}>
                  {character.name} · {character.server}
                  {character.is_default ? "（默认）" : ""}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <div className="form-row-2">
        {mobile ? (
          <div className="field">
            <span>副本</span>
            <button
              type="button"
              className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
              onClick={() => onPickRaid?.(buildDraft())}
            >
              <span>
                {selectedInstance
                  ? `${selectedInstance.name} · ${selectedInstance.type_name}`
                  : "点击选择副本"}
              </span>
              <span className="m-select-caret">›</span>
            </button>
          </div>
        ) : (
          <label className="field">
            <span>副本</span>
            <select
              className="input"
              value={instanceId}
              onChange={(event) =>
                setInstanceId(event.target.value ? Number(event.target.value) : "")
              }
            >
              <option value="">不关联副本</option>
              {instances.map((instance) => (
                <option key={instance.id} value={instance.id}>
                  {instance.name} · {instance.type_name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="field">
          <span>发生时间</span>
          <input
            className="input"
            type="datetime-local"
            value={occurredLocal}
            onChange={(event) => setOccurredLocal(event.target.value)}
          />
        </label>
      </div>

      <label className="field">
        <span>物品名称</span>
        <input
          className="input"
          type="text"
          value={itemName}
          maxLength={100}
          onChange={(event) => setItemName(event.target.value)}
          placeholder="交易、购买或出售的具体物品，可留空"
        />
        <span className="field-hint">{itemName.length}/100</span>
      </label>

      <label className="field">
        <span>备注</span>
        <textarea
          className="input textarea"
          value={note}
          maxLength={200}
          onChange={(event) => setNote(event.target.value)}
          placeholder="记录这笔收支的来由，最多 200 字"
        />
        <span className="field-hint">{note.length}/200</span>
      </label>

      {error && <div className="form-error">{error}</div>}

      <div className="form-actions">
        {mode === "edit" ? (
          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting ? "正在保存…" : "保存修改"}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="btn btn-ghost"
              disabled={submitting}
              onClick={() => void submit(true)}
            >
              保存并再记一笔
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? "正在保存…" : "保存流水"}
            </button>
          </>
        )}
      </div>
    </form>
  );
}
