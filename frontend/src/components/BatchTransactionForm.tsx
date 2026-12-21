import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ApiError, transactionsApi } from "../api";
import { useToast } from "../auth";
import type {
  BatchDraft,
  BatchLockedContext,
  Category,
  Character,
  RaidInstance,
} from "../types";
import {
  combineCopper,
  formatMoney,
  localInputToIso,
  toLocalInputValue,
} from "../utils";
import { MobileSelect } from "./ui";

type LedgerType = 1 | 2;

interface EntryRow {
  key: number;
  categoryId: number | "";
  gold: string;
}

interface BatchItem {
  type: number;
  amount_copper: number;
  category_id: number;
  character_id: number | null;
  raid_instance_id: number | null;
  occurred_at: string;
  note: string | null;
}

let rowSeed = 0;

function createEmptyRow(): EntryRow {
  rowSeed += 1;
  return { key: rowSeed, categoryId: "", gold: "" };
}

function rowsFromDraft(draft: BatchDraft): Record<LedgerType, EntryRow[]> {
  const mapRows = (list: BatchDraft["rows"][1]): EntryRow[] => {
    const source: BatchDraft["rows"][1] = list.length
      ? list
      : [{ categoryId: "", gold: "" }];
    return source.map((row) => ({
      ...createEmptyRow(),
      categoryId: row.categoryId,
      gold: row.gold,
    }));
  };
  return { 1: mapRows(draft.rows[1]), 2: mapRows(draft.rows[2]) };
}

function toNumber(value: string): number {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return 0;
  return Math.trunc(parsed);
}

function rowToCopper(row: EntryRow): number {
  return combineCopper(toNumber(row.gold), 0, 0);
}

function typeLabel(type: LedgerType): string {
  return type === 1 ? "收入" : "支出";
}

export function BatchTransactionForm({
  categories,
  characters,
  instances,
  mobile = false,
  draft = null,
  lockedContext = null,
  fixedMode = null,
  onSaved,
  onCancel,
  onPickRaid,
}: {
  categories: Category[];
  characters: Character[];
  instances: RaidInstance[];
  mobile?: boolean;
  draft?: BatchDraft | null;
  lockedContext?: BatchLockedContext | null;
  fixedMode?: "raid" | "daily" | null;
  onSaved: (count: number) => void;
  onCancel?: () => void;
  onPickRaid?: (draft: BatchDraft) => void;
}) {
  const { showToast } = useToast();
  const nowLocal = toLocalInputValue(new Date());
  const defaultCharacter =
    characters.find((item) => item.is_default === 1) ?? characters[0] ?? null;
  const [characterId, setCharacterId] = useState<number | "">(
    lockedContext
      ? lockedContext.characterId ?? ""
      : draft
        ? draft.characterId
        : defaultCharacter?.id ?? "",
  );
  const [instanceId, setInstanceId] = useState<number | "">(
    lockedContext ? lockedContext.instanceId ?? "" : draft ? draft.instanceId : "",
  );
  const [occurredLocal, setOccurredLocal] = useState(
    lockedContext ? nowLocal : draft ? draft.occurredLocal : nowLocal,
  );
  const [note, setNote] = useState(draft ? draft.note : "");
  const [dailyMode, setDailyMode] = useState(
    lockedContext
      ? lockedContext.instanceId === null
      : fixedMode
        ? fixedMode === "daily"
        : draft
          ? Boolean(draft.daily)
          : false,
  );
  const [rows, setRows] = useState<Record<LedgerType, EntryRow[]>>(() =>
    draft
      ? rowsFromDraft(draft)
      : {
          1: [createEmptyRow()],
          2: [createEmptyRow()],
        },
  );
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!draft || lockedContext) return;
    setCharacterId(draft.characterId);
    setInstanceId(draft.instanceId);
    setDailyMode(fixedMode ? fixedMode === "daily" : Boolean(draft.daily));
    setOccurredLocal(draft.occurredLocal);
    setNote(draft.note);
    setRows(rowsFromDraft(draft));
  }, [draft, lockedContext, fixedMode]);

  useEffect(() => {
    if (lockedContext) return;
    setCharacterId((prev) => {
      if (prev === "" || characters.some((item) => item.id === prev)) return prev;
      const fallback = characters.find((item) => item.is_default === 1) ?? characters[0];
      return fallback?.id ?? "";
    });
  }, [characters, lockedContext]);

  const summaryByType = useMemo(() => {
    const compute = (type: LedgerType) =>
      rows[type].reduce(
        (acc, row) => {
          if (rowToCopper(row) > 0) {
            acc.count += 1;
            acc.total += rowToCopper(row);
          }
          return acc;
        },
        { count: 0, total: 0 },
      );
    return { 1: compute(1), 2: compute(2) };
  }, [rows]);

  const updateRow = (type: LedgerType, key: number, patch: Partial<EntryRow>) => {
    setRows((prev) => ({
      ...prev,
      [type]: prev[type].map((row) => (row.key === key ? { ...row, ...patch } : row)),
    }));
  };

  const updateGold = (type: LedgerType, key: number, value: string) => {
    updateRow(type, key, { gold: value.replace(/[^\d]/g, "") });
  };

  const addRow = (type: LedgerType) => {
    setRows((prev) => ({ ...prev, [type]: [...prev[type], createEmptyRow()] }));
  };

  const removeRow = (type: LedgerType, key: number) => {
    setRows((prev) => {
      if (prev[type].length <= 1) return prev;
      return { ...prev, [type]: prev[type].filter((row) => row.key !== key) };
    });
  };

  const collectItems = (): { items: BatchItem[]; error: string } => {
    if (!occurredLocal) return { items: [], error: "请选择日期" };
    if (!lockedContext && !dailyMode && instanceId === "") {
      return { items: [], error: "请选择副本，或点击「日常」" };
    }
    const items: BatchItem[] = [];
    for (const type of [1, 2] as LedgerType[]) {
      const label = typeLabel(type);
      rows[type].forEach((row, index) => {
        if (!row.gold) return;
        const gold = toNumber(row.gold);
        if (gold <= 0) return;
        if (gold > 9_999_999) {
          throw new Error(`${label}第 ${index + 1} 行金币不能超过 9,999,999`);
        }
        if (row.categoryId === "") {
          throw new Error(`请选择${label}第 ${index + 1} 行的分类`);
        }
        items.push({
          type,
          amount_copper: combineCopper(gold, 0, 0),
          category_id: Number(row.categoryId),
          character_id: characterId === "" ? null : Number(characterId),
          raid_instance_id:
            lockedContext || dailyMode || instanceId === "" ? null : Number(instanceId),
          occurred_at: lockedContext ? new Date().toISOString() : localInputToIso(occurredLocal),
          note: note.trim() ? note.trim() : null,
        });
      });
    }
    if (items.length === 0) {
      return { items: [], error: "请至少为收入或支出填写一行金额" };
    }
    return { items, error: "" };
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    setError("");
    let items: BatchItem[];
    try {
      const result = collectItems();
      if (result.error) {
        setError(result.error);
        return;
      }
      items = result.items;
    } catch (err) {
      setError(err instanceof Error ? err.message : "请检查填写的金额");
      return;
    }
    setSubmitting(true);
    try {
      const result = await transactionsApi.createBatch({ items });
      showToast(`已保存 ${result.count} 条流水`, "success");
      onSaved(result.count);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const renderEntryRow = (type: LedgerType, row: EntryRow, index: number) => {
    const typeCategories = categories.filter(
      (item) => item.type === type && item.enabled === 1,
    );
    const selectOptions =
      typeCategories.length === 0
        ? [{ value: "" as number | "", label: "暂无可用分类" }]
        : typeCategories.map((item) => ({
            value: item.id as number | "",
            label: `${item.name}${item.is_system ? "（系统）" : ""}`,
          }));
    const canRemove = rows[type].length > 1;
    return (
      <div
        key={row.key}
        className={`batch-entry-row ${rowToCopper(row) > 0 ? "has-value" : ""}`}
      >
        <span className="batch-row-index">{index + 1}</span>
        <div className="batch-entry-category">
          {mobile ? (
            <MobileSelect<number | "">
              value={row.categoryId}
              onChange={(value) => updateRow(type, row.key, { categoryId: value })}
              placeholder={typeCategories.length === 0 ? "暂无可用分类" : "请选择分类"}
              options={selectOptions}
            />
          ) : (
            <select
              className="input"
              value={row.categoryId}
              onChange={(event) =>
                updateRow(type, row.key, {
                  categoryId: event.target.value ? Number(event.target.value) : "",
                })
              }
            >
              <option value="">{typeCategories.length === 0 ? "暂无可用分类" : "请选择分类"}</option>
              {typeCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                  {category.is_system ? "（系统）" : ""}
                </option>
              ))}
            </select>
          )}
        </div>
        <label className="batch-money-field gold">
          <input
            className="input"
            inputMode="numeric"
            value={row.gold}
            onChange={(event) => updateGold(type, row.key, event.target.value)}
            placeholder="0"
            aria-label={`${typeLabel(type)}第 ${index + 1} 行金币`}
          />
          <span>金</span>
        </label>
        <button
          type="button"
          className="batch-row-remove"
          onClick={() => removeRow(type, row.key)}
          disabled={!canRemove}
          aria-label="删除这一行"
          title="删除这一行"
        >
          ×
        </button>
      </div>
    );
  };

  const renderTypePanel = (type: LedgerType) => {
    const summary = summaryByType[type];
    const label = typeLabel(type);
    return (
      <section key={type} className={`batch-type-panel ${type === 1 ? "income" : "expense"}`}>
        <header className="batch-type-head">
          <span className={`batch-type-badge ${type === 1 ? "income" : "expense"}`}>{label}</span>
          <span className="batch-type-meta">
            已填 {summary.count} 笔 · 合计 {formatMoney(summary.total)}
          </span>
        </header>
        <div className="batch-entry-list">
          {rows[type].map((row, index) => renderEntryRow(type, row, index))}
        </div>
        <button
          type="button"
          className="btn btn-ghost btn-sm batch-add-row"
          onClick={() => addRow(type)}
        >
          ＋ 添加一笔{label}
        </button>
      </section>
    );
  };

  const totalFilled = summaryByType[1].count + summaryByType[2].count;
  const selectedInstance = instances.find((item) => item.id === instanceId);

  const buildDraft = (): BatchDraft => ({
    characterId,
    instanceId,
    daily: dailyMode,
    occurredLocal,
    note,
    rows: {
      1: rows[1].map(({ categoryId, gold }) => ({ categoryId, gold })),
      2: rows[2].map(({ categoryId, gold }) => ({ categoryId, gold })),
    },
  });

  const today = toLocalInputValue(new Date()).slice(0, 10);

  return (
    <form className="batch-form" onSubmit={handleSubmit}>
      <section className="batch-top-panel">
        <div className="batch-meta-grid">
          <div className="field">
            <span>副本</span>
            {lockedContext ? (
              mobile ? (
                <button type="button" className="input batch-locked-field" disabled>
                  <span>{lockedContext.instanceName}</span>
                </button>
              ) : (
                <input
                  className="input batch-locked-field"
                  value={lockedContext.instanceName}
                  disabled
                />
              )
            ) : (
              <>
                {fixedMode ? (
                  fixedMode === "daily" ? (
                    <div className="batch-daily-hint">日常收支无需选择副本，可直接录入</div>
                  ) : mobile ? (
                    <button
                      type="button"
                      className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
                      onClick={() => onPickRaid?.({ ...buildDraft(), daily: false })}
                    >
                      <span>
                        {selectedInstance
                          ? `${selectedInstance.name} · ${selectedInstance.type_name}`
                          : "点击选择副本"}
                      </span>
                      <span className="m-select-caret">›</span>
                    </button>
                  ) : (
                    <select
                      className="input"
                      value={instanceId}
                      onChange={(event) =>
                        setInstanceId(event.target.value ? Number(event.target.value) : "")
                      }
                    >
                      <option value="">点击选择副本</option>
                      {instances.map((instance) => (
                        <option key={instance.id} value={instance.id}>
                          {instance.name} · {instance.type_name}
                        </option>
                      ))}
                    </select>
                  )
                ) : (
                  <>
                    <div className="batch-mode-toggle">
                      <button
                        type="button"
                        className={`batch-mode-btn ${dailyMode ? "" : "active"}`}
                        onClick={() => {
                          setDailyMode(false);
                          onPickRaid?.({ ...buildDraft(), daily: false });
                        }}
                      >
                        副本
                      </button>
                      <button
                        type="button"
                        className={`batch-mode-btn ${dailyMode ? "active" : ""}`}
                        onClick={() => {
                          setDailyMode(true);
                          setInstanceId("");
                        }}
                      >
                        日常
                      </button>
                    </div>
                    {dailyMode ? (
                      <div className="batch-daily-hint">日常收支无需选择副本，可直接录入</div>
                    ) : mobile ? (
                      <button
                        type="button"
                        className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
                        onClick={() => onPickRaid?.({ ...buildDraft(), daily: false })}
                      >
                        <span>
                          {selectedInstance
                            ? `${selectedInstance.name} · ${selectedInstance.type_name}`
                            : "点击选择副本"}
                        </span>
                        <span className="m-select-caret">›</span>
                      </button>
                    ) : (
                      <select
                        className="input"
                        value={instanceId}
                        onChange={(event) =>
                          setInstanceId(event.target.value ? Number(event.target.value) : "")
                        }
                      >
                        <option value="">点击选择副本</option>
                        {instances.map((instance) => (
                          <option key={instance.id} value={instance.id}>
                            {instance.name} · {instance.type_name}
                          </option>
                        ))}
                      </select>
                    )}
                  </>
                )}
              </>
            )}
          </div>
          {mobile ? (
            <div className="field">
              <span>角色</span>
              {lockedContext ? (
                <button type="button" className="input batch-locked-field" disabled>
                  <span>
                    {lockedContext.characterId === null
                      ? "未指定角色"
                      : lockedContext.characterName ?? "未知角色"}
                  </span>
                </button>
              ) : (
                <MobileSelect<number | "">
                  value={characterId}
                  onChange={(value) => setCharacterId(value)}
                  placeholder="不指定角色"
                  options={[
                    { value: "", label: "不指定角色" },
                    ...characters.map((character) => ({
                      value: character.id as number | "",
                      label: `${character.name} · ${character.server}${
                        character.is_default ? "（默认）" : ""
                      }`,
                    })),
                  ]}
                />
              )}
            </div>
          ) : (
            <label className="field">
              <span>角色</span>
              {lockedContext ? (
                <input
                  className="input batch-locked-field"
                  value={
                    lockedContext.characterId === null
                      ? "未指定角色"
                      : lockedContext.characterName ?? "未知角色"
                  }
                  disabled
                />
              ) : (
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
              )}
            </label>
          )}
          <div className="field">
            <span>日期</span>
            {lockedContext ? (
              <input
                className="input batch-date-input batch-locked-field"
                type="date"
                value={occurredLocal.split("T")[0] || today}
                disabled
              />
            ) : (
              <input
                className="input batch-date-input"
                type="date"
                min="2004-01-01"
                max={today}
                value={occurredLocal.split("T")[0] || ""}
                onChange={(event) => {
                  const timePart = occurredLocal.split("T")[1] || "00:00";
                  setOccurredLocal(
                    event.target.value ? `${event.target.value}T${timePart}` : "",
                  );
                }}
              />
            )}
          </div>
        </div>
        <label className="field">
          <span>{mobile ? "备注（选填）" : "备注（选填，将应用到本次全部流水）"}</span>
          {mobile ? (
            <input
              className="input"
              value={note}
              maxLength={200}
              onChange={(event) => setNote(event.target.value)}
              placeholder="记录这笔收支的来由"
            />
          ) : (
            <>
              <textarea
                className="input textarea"
                value={note}
                maxLength={200}
                onChange={(event) => setNote(event.target.value)}
                placeholder="记录这笔收支的来由，最多 200 字"
              />
              <span className="field-hint">{note.length}/200</span>
            </>
          )}
        </label>
      </section>

      <div className="batch-panels">
        {renderTypePanel(1)}
        {renderTypePanel(2)}
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="batch-summary">
        <span>
          本次将保存 <strong>{totalFilled}</strong> 条流水（收入 {summaryByType[1].count} 条
          / 支出 {summaryByType[2].count} 条）
        </span>
      </div>

      <div className="form-actions">
        {onCancel && (
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={submitting}>
            取消
          </button>
        )}
        <button type="submit" className="btn btn-primary" disabled={submitting}>
          {submitting ? "正在保存…" : `保存全部（${totalFilled} 条）`}
        </button>
      </div>

    </form>
  );
}
