import { useEffect, useState } from "react";
import { View, Text, Button } from "@tarojs/components";
import Taro, { useDidShow, useRouter } from "@tarojs/taro";
import {
  ApiError,
  categoriesApi,
  charactersApi,
  raidInstancesApi,
  transactionsApi,
} from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { TransactionForm } from "../../components/TransactionForm";
import { ConfirmDialog, EmptyState, Icon, LoadingBlock } from "../../components/ui";
import { consumePickedTxDraft, setRaidPickerState } from "../../store";
import type { Category, Character, RaidInstance, Transaction, TransactionDraft } from "../../types";
import { formatMoney } from "../../utils";

function EditContent() {
  const router = useRouter();
  const id = router.params.id ?? "";
  const { showToast } = useToast();
  const [transaction, setTransaction] = useState<Transaction | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [draft, setDraft] = useState<TransactionDraft | null>(null);

  useEffect(() => {
    const numericId = Number(id);
    if (!numericId) {
      setError("流水不存在");
      setLoading(false);
      return;
    }
    Promise.all([
      transactionsApi.get(numericId),
      categoriesApi.list(),
      charactersApi.list(),
      raidInstancesApi.list(),
    ])
      .then(([tx, categoryData, characterData, instanceData]) => {
        setTransaction(tx);
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        setError(err instanceof ApiError ? err.message : "流水加载失败");
      })
      .finally(() => setLoading(false));
  }, [id]);

  useDidShow(() => {
    const picked = consumePickedTxDraft();
    if (picked) {
      setDraft({ ...picked });
    }
  });

  const handleDelete = async () => {
    if (!transaction) return;
    setDeleting(true);
    try {
      await transactionsApi.remove(transaction.id);
      showToast("流水已删除", "success");
      void Taro.reLaunch({ url: "/pages/home/index" });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "删除失败", "error");
    } finally {
      setDeleting(false);
    }
  };

  const toggleHidden = async () => {
    if (!transaction) return;
    try {
      const updated = await transactionsApi.setHidden(
        transaction.id,
        transaction.hidden === 1 ? 0 : 1,
      );
      showToast(updated.hidden === 1 ? "已隐藏该流水" : "已取消隐藏", "success");
      void Taro.reLaunch({ url: "/pages/home/index" });
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : "操作失败", "error");
    }
  };

  return (
    <MobileShell showNav={false}>
      {loading ? (
        <View className="panel">
          <LoadingBlock />
        </View>
      ) : error || !transaction ? (
        <View className="panel">
          <EmptyState
            title={error || "流水不存在"}
            action={
              <Button
                className="btn btn-primary btn-sm"
                onClick={() => void Taro.reLaunch({ url: "/pages/home/index" })}
              >
                返回账本
              </Button>
            }
          />
        </View>
      ) : transaction.source === 4 ? (
        <View className="panel m-form-panel">
          <EmptyState
            title="团队结算流水"
            description="该流水由团队结算自动同步，仅支持隐藏或取消隐藏，不可编辑金额、分类与时间。"
            action={
              <Button
                className="btn btn-primary btn-sm"
                onClick={() => void toggleHidden()}
              >
                {transaction.hidden === 1 ? "取消隐藏" : "隐藏该流水"}
              </Button>
            }
          />
        </View>
      ) : (
        <>
          <Text className="m-edit-lock-note">仅可修改当前已记录的这条流水，保存后只更新本条数据，不会新增记录。</Text>
          <View className="panel m-form-panel">
            <TransactionForm
              categories={categories}
              characters={characters}
              instances={instances}
              initial={transaction}
              mode="edit"
              draft={draft}
              onPickRaid={(nextDraft) => {
                setDraft({ ...nextDraft });
                setRaidPickerState({ mode: "tx", txDraft: nextDraft });
                void Taro.navigateTo({ url: "/pages/raids/index" });
              }}
              onSaved={() => void Taro.reLaunch({ url: "/pages/home/index" })}
            />
          </View>
          <Button
            className="btn btn-danger-outline btn-block m-delete-btn"
            onClick={() => setConfirmDelete(true)}
          >
            <Icon name="trash" size={15} />
            删除这条流水
          </Button>
          <ConfirmDialog
            open={confirmDelete}
            title="删除流水"
            message={`确定删除「${transaction.category_name} ${formatMoney(transaction.amount_copper)}」吗？`}
            confirmLabel="确认删除"
            danger
            width={330}
            loading={deleting}
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => void handleDelete()}
          />
        </>
      )}
    </MobileShell>
  );
}

export default function EditPage() {
  return (
    <RequireAuth>
      <EditContent />
    </RequireAuth>
  );
}
