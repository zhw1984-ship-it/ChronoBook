import { useEffect, useState } from "react";
import { View } from "@tarojs/components";
import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import { ApiError, categoriesApi, charactersApi, raidInstancesApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { BatchTransactionForm } from "../../components/BatchTransactionForm";
import { MobileShell } from "../../components/Shell";
import { LoadingBlock } from "../../components/ui";
import { consumePickedBatchDraft, setRaidPickerState } from "../../store";
import type { BatchDraft, Category, Character, RaidInstance } from "../../types";

function NewContent() {
  const router = useRouter();
  const mode: "raid" | "daily" = router.params.mode === "daily" ? "daily" : "raid";
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [draft, setDraft] = useState<BatchDraft | null>(null);

  useDidShow(() => {
    const picked = consumePickedBatchDraft();
    if (picked) {
      setDraft({ ...picked });
    }
  });

  useEffect(() => {
    void Taro.setNavigationBarTitle({
      title: mode === "daily" ? "记一笔 · 日常收支" : "记一笔 · 打团收支",
    });
  }, [mode]);

  useEffect(() => {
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
  }, [showToast]);

  return (
    <MobileShell showNav={false}>
      {loading ? (
        <View className="panel">
          <LoadingBlock />
        </View>
      ) : (
        <View className="batch-mobile-page">
          <BatchTransactionForm
            categories={categories}
            characters={characters}
            instances={instances}
            fixedMode={mode}
            draft={draft}
            onPickRaid={(nextDraft) => {
              setDraft({ ...nextDraft });
              setRaidPickerState({ mode: "batch", batchDraft: nextDraft });
              void Taro.navigateTo({ url: "/pages/raids/index" });
            }}
            onSaved={() => {
              void Taro.reLaunch({ url: "/pages/home/index" });
            }}
            onCancel={() => {
              void Taro.navigateBack({
                fail: () => {
                  void Taro.reLaunch({ url: "/pages/new-mode/index" });
                },
              });
            }}
          />
        </View>
      )}
    </MobileShell>
  );
}

export default function NewPage() {
  return (
    <RequireAuth>
      <NewContent />
    </RequireAuth>
  );
}
