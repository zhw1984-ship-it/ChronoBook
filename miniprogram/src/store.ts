import type { BatchDraft, StatsFilterDraft, TransactionDraft } from "./types";

export interface RaidPickerState {
  mode: "tx" | "stats" | "batch";
  txDraft?: TransactionDraft;
  batchDraft?: BatchDraft;
  statsDraft?: StatsFilterDraft;
}

let pickerState: RaidPickerState | null = null;
let pickedTxDraft: TransactionDraft | null = null;
let pickedBatchDraft: BatchDraft | null = null;
let pickedStatsDraft: StatsFilterDraft | null = null;

export function setRaidPickerState(state: RaidPickerState): void {
  pickerState = state;
}

export function getRaidPickerState(): RaidPickerState | null {
  return pickerState;
}

export function clearRaidPickerState(): void {
  pickerState = null;
}

export function setPickedTxDraft(draft: TransactionDraft): void {
  pickedTxDraft = draft;
}

export function consumePickedTxDraft(): TransactionDraft | null {
  const draft = pickedTxDraft;
  pickedTxDraft = null;
  return draft;
}

export function setPickedBatchDraft(draft: BatchDraft): void {
  pickedBatchDraft = draft;
}

export function consumePickedBatchDraft(): BatchDraft | null {
  const draft = pickedBatchDraft;
  pickedBatchDraft = null;
  return draft;
}

export function setPickedStatsDraft(draft: StatsFilterDraft): void {
  pickedStatsDraft = draft;
}

export function consumePickedStatsDraft(): StatsFilterDraft | null {
  const draft = pickedStatsDraft;
  pickedStatsDraft = null;
  return draft;
}

// 页面间一次性提示
let pendingToast: { message: string; kind?: "success" | "error" | "info" } | null = null;

export function setPendingToast(message: string, kind: "success" | "error" | "info" = "info"): void {
  pendingToast = { message, kind };
}

export function consumePendingToast(): { message: string; kind?: "success" | "error" | "info" } | null {
  const toast = pendingToast;
  pendingToast = null;
  return toast;
}
