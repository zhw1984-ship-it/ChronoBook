import { useEffect, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro, { useRouter } from "@tarojs/taro";
import { ApiError, categoriesApi, charactersApi, raidInstancesApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { BatchTransactionForm } from "../../components/BatchTransactionForm";
import { MobileShell } from "../../components/Shell";
import { LoadingBlock } from "../../components/ui";
import type {
  BatchLockedContext,
  Category,
  Character,
  RaidInstance,
} from "../../types";

function LedgerAddContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const instanceParam = router.params.id ?? "none";
  const instanceId = instanceParam === "none" ? null : Number(instanceParam);
  const characterParam = router.params.character_id ?? "";
  const characterId = characterParam === "" ? null : Number(characterParam);
  const valid =
    (instanceParam === "none" || Number.isFinite(instanceId)) &&
    (characterParam === "" || Number.isFinite(characterId));
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!valid) {
      setLoading(false);
      return;
    }
    Promise.all([categoriesApi.list(), charactersApi.list(), raidInstancesApi.list()])
      .then(([categoryData, characterData, instanceData]) => {
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "表单数据加载失败", "error");
      })
      .finally(() => setLoading(false));
  }, [valid, showToast]);

  const lockedContext: BatchLockedContext | null = valid
    ? {
        instanceId,
        instanceName:
          instanceId === null
            ? "日常收支"
            : instances.find((item) => item.id === instanceId)?.name ?? "副本",
        characterId,
        characterName:
          characterId === null
            ? null
            : characters.find((item) => item.id === characterId)?.name ?? null,
      }
    : null;

  return (
    <MobileShell showNav={false}>
      {!valid ? (
        <View className="form-error">流水参数无效</View>
      ) : loading ? (
        <View className="panel">
          <LoadingBlock />
        </View>
      ) : lockedContext ? (
        <View className="batch-mobile-page">
          <BatchTransactionForm
            categories={categories}
            characters={characters}
            instances={instances}
            lockedContext={lockedContext}
            onSaved={() => {
              void Taro.navigateBack();
            }}
            onCancel={() => {
              void Taro.navigateBack();
            }}
          />
        </View>
      ) : (
        <Text />
      )}
    </MobileShell>
  );
}

export default function LedgerAddPage() {
  return (
    <RequireAuth>
      <LedgerAddContent />
    </RequireAuth>
  );
}
