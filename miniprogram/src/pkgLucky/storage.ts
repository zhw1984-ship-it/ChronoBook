import Taro from "@tarojs/taro";
import type { Character } from "../types";
import type { LuckyDrawResult } from "./luckyDraw";

export const LUCKY_CHARACTER_KEY = "cb_lucky_character";
export const LUCKY_RESULT_KEY = "cb_lucky_result";

export interface LuckyStoredResult {
  character: Character;
  result: LuckyDrawResult;
}

export function readStoredCharacter(): Character | null {
  try {
    const value = Taro.getStorageSync(LUCKY_CHARACTER_KEY);
    if (!value) return null;
    if (typeof value === "string") return JSON.parse(value) as Character;
    return value as Character;
  } catch {
    return null;
  }
}

export function writeStoredCharacter(character: Character): void {
  Taro.setStorageSync(LUCKY_CHARACTER_KEY, character);
}

export function readStoredResult(): LuckyStoredResult | null {
  try {
    const value = Taro.getStorageSync(LUCKY_RESULT_KEY);
    if (!value) return null;
    if (typeof value === "string") return JSON.parse(value) as LuckyStoredResult;
    return value as LuckyStoredResult;
  } catch {
    return null;
  }
}

export function writeStoredResult(payload: LuckyStoredResult): void {
  Taro.setStorageSync(LUCKY_RESULT_KEY, payload);
}

export function clearStoredResult(): void {
  try {
    Taro.removeStorageSync(LUCKY_RESULT_KEY);
  } catch {
    // 忽略清理失败
  }
}
