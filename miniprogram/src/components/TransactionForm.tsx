import { useEffect, useMemo, useState } from "react";
import { View, Text, Input, Textarea, Picker, Button } from "@tarojs/components";
import { ApiError, transactionsApi } from "../api";
import { useToast } from "../auth";
import type { Category, Character, RaidInstance, Transaction, TransactionDraft } from "../types";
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

export function TransactionForm({
  categories,
  characters,
  instances,
  initial,
  initialType = 1,
  mode,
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
    draft ? draft.characterId : initial ? initial.character_id ?? "" : defaultCharacter?.id ?? "",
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

  // 从副本选择页返回后回填草稿
  useEffect(() => {
    if (!draft) return;
    setType(draft.type);
    setGold(draft.gold);
    setSilver(draft.silver);
    setCopper(draft.copper);
    setCategoryId(draft.categoryId);
    setCharacterId(draft.characterId);
    setInstanceId(draft.instanceId);
    setOccurredLocal(draft.occurredLocal);
    setNote(draft.note);
    setItemName(draft.itemName ?? "");
  }, [draft]);

  const categoryOptions = useMemo(
    () =>
      categories.filter(
        (item) => item.type === type && (item.enabled === 1 || item.id === initial?.category_id),
      ),
    [categories, type, initial?.category_id],
  );

  useEffect(() => {
    if (mode !== "create" || draft) return;
    const exists = categoryOptions.some((item) => item.id === categoryId);
    if (!exists) {
      setCategoryId(categoryOptions[0]?.id ?? "");
    }
  }, [categoryOptions, categoryId, mode, draft]);

  const handleTypeChange = (nextType: number) => {
    setType(nextType);
    const first = categories.find((item) => item.type === nextType && item.enabled === 1);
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
        const first = categories.find((item) => item.type === type && item.enabled === 1);
        setCategoryId(first?.id ?? "");
        setOccurredLocal(toLocalInputValue(new Date()));
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "保存失败，请稍后重试");
    } finally {
      setSubmitting(false);
    }
  };

  const selectedInstance = instances.find((item) => item.id === instanceId);
  const [datePart, timePartRaw] = occurredLocal.split("T");
  const timePart = timePartRaw || "00:00";
  const today = toLocalInputValue(new Date()).slice(0, 10);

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

  const cleanDigits = (value: string) => value.replace(/[^\d]/g, "");

  return (
    <View className="transaction-form">
      <View className="form-section">
        <View className="form-label-row">
          <Text className="field-label">流水类型</Text>
          <Segmented
            options={[
              { value: 1, label: "收入" },
              { value: 2, label: "支出" },
            ]}
            value={type}
            onChange={handleTypeChange}
          />
        </View>
      </View>

      <View className="form-section">
        <Text className="field-label">金额</Text>
        <View className="money-inputs">
          <View className="money-field gold">
            <Input
              className="input"
              type="number"
              value={gold}
              onInput={(event) => setGold(cleanDigits(event.detail.value))}
              placeholder="0"
            />
            <Text>金</Text>
          </View>
          <View className="money-field silver">
            <Input
              className="input"
              type="number"
              value={silver}
              onInput={(event) => setSilver(cleanDigits(event.detail.value))}
              placeholder="0"
            />
            <Text>银</Text>
          </View>
          <View className="money-field copper">
            <Input
              className="input"
              type="number"
              value={copper}
              onInput={(event) => setCopper(cleanDigits(event.detail.value))}
              placeholder="0"
            />
            <Text>铜</Text>
          </View>
        </View>
        <View className="money-preview">
          <Text>合计：</Text>
          <Text className="t-strong">{formatMoney(totalCopper)}</Text>
        </View>
      </View>

      <View className="form-row-2">
        <View className="field">
          <Text>分类</Text>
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
        </View>
        <View className="field">
          <Text>角色</Text>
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
        </View>
      </View>

      <View className="form-row-2">
        <View className="field">
          <Text>副本</Text>
          <View
            className={`m-select-trigger m-raid-trigger ${selectedInstance ? "" : "is-empty"}`}
            onClick={() => onPickRaid?.(buildDraft())}
          >
            <Text>
              {selectedInstance
                ? `${selectedInstance.name} · ${selectedInstance.type_name}`
                : "点击选择副本"}
            </Text>
            <Text className="m-select-caret">›</Text>
          </View>
        </View>
        <View className="field">
          <Text>发生时间</Text>
          <View className="picker-field">
            <Picker
              mode="date"
              value={datePart}
              start="2004-01-01"
              end={today}
              onChange={(event) => setOccurredLocal(`${event.detail.value}T${timePart}`)}
            >
              <View className="input picker-value">
                <Text>{datePart}</Text>
              </View>
            </Picker>
            <Picker
              mode="time"
              value={timePart}
              onChange={(event) => setOccurredLocal(`${datePart}T${event.detail.value}`)}
            >
              <View className="input picker-value">
                <Text>{timePart}</Text>
              </View>
            </Picker>
          </View>
        </View>
      </View>

      <View className="field">
        <Text>物品名称</Text>
        <Input
          className="input"
          value={itemName}
          maxlength={100}
          onInput={(event) => setItemName(event.detail.value)}
          placeholder="交易、购买或出售的具体物品，可留空"
        />
        <Text className="field-hint">{itemName.length}/100</Text>
      </View>

      <View className="field">
        <Text>备注</Text>
        <Textarea
          className="input textarea"
          value={note}
          maxlength={200}
          onInput={(event) => setNote(event.detail.value)}
          placeholder="记录这笔收支的来由，最多 200 字"
        />
        <Text className="field-hint">{note.length}/200</Text>
      </View>

      {error && <View className="form-error">{error}</View>}

      <View className="form-actions">
        {mode === "edit" ? (
          <Button
            className="btn btn-primary btn-block"
            disabled={submitting}
            onClick={() => void submit(false)}
          >
            {submitting ? "正在保存…" : "保存修改"}
          </Button>
        ) : (
          <>
            <Button
              className="btn btn-ghost"
              disabled={submitting}
              onClick={() => void submit(true)}
            >
              保存并再记一笔
            </Button>
            <Button
              className="btn btn-primary"
              disabled={submitting}
              onClick={() => void submit(false)}
            >
              {submitting ? "正在保存…" : "保存流水"}
            </Button>
          </>
        )}
      </View>
    </View>
  );
}
