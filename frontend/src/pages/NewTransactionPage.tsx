import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ApiError, categoriesApi, charactersApi, raidInstancesApi } from "../api";
import { useToast } from "../auth";
import { BatchTransactionForm } from "../components/BatchTransactionForm";
import { DesktopShell } from "../components/Shell";
import { LoadingBlock } from "../components/ui";
import type { Category, Character, RaidInstance } from "../types";

export function NewTransactionPage() {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<Category[]>([]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([categoriesApi.list(), charactersApi.list(), raidInstancesApi.list()])
      .then(([categoryData, characterData, instanceData]) => {
        setCategories(categoryData);
        setCharacters(characterData);
        setInstances(instanceData);
      })
      .catch((err) => {
        showToast(err instanceof ApiError ? err.message : "记账数据加载失败", "error");
      })
      .finally(() => setLoading(false));
  }, [showToast]);

  return (
    <DesktopShell>
      <div className="page-heading">
        <div>
          <div className="page-eyebrow">LEDGER · 批量记账</div>
          <h1>记一笔</h1>
          <p>先选择副本与角色（默认角色已自动选中，可随时更换），再分别添加每一笔收入与支出。</p>
        </div>
        <div className="heading-actions">
          <Link to="/" className="btn btn-ghost">
            返回账本
          </Link>
        </div>
      </div>

      {loading ? (
        <div className="panel">
          <LoadingBlock />
        </div>
      ) : (
        <div className="panel batch-panel">
          <BatchTransactionForm
            categories={categories}
            characters={characters}
            instances={instances}
            onSaved={() => navigate("/")}
            onCancel={() => navigate("/")}
          />
        </div>
      )}
    </DesktopShell>
  );
}
