import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ApiError, raidInstancesApi } from "../api";
import { MobileShell } from "../components/Shell";
import type { TransactionDraft } from "../components/TransactionForm";
import { EmptyState, Icon, LoadingBlock } from "../components/ui";
import type { BatchDraft, RaidInstance } from "../types";
import { apiAssetUrl, type RangeValue } from "../utils";

export interface StatsFilterDraft {
  range: RangeValue;
  characterId: string;
  instanceId: string;
}

const PHASES = [
  { key: "current", label: "当前阶段" },
  { key: "经典旧世", label: "经典旧世" },
  { key: "燃烧的远征", label: "燃烧远征" },
  { key: "巫妖王之怒", label: "巫妖王" },
] as const;

type PhaseKey = (typeof PHASES)[number]["key"];

interface PickerState {
  txDraft?: TransactionDraft;
  batchDraft?: BatchDraft;
  returnTo?: string;
  statsDraft?: StatsFilterDraft;
}

export function MobileRaidPickerPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const state = (location.state as PickerState | null) ?? {};
  const returnTo = state.returnTo || "/m/new/raid";
  const txDraft = state.txDraft;
  const batchDraft = state.batchDraft;
  const statsDraft = state.statsDraft;
  const selectedInstanceId = statsDraft
    ? statsDraft.instanceId
    : batchDraft
      ? batchDraft.instanceId !== ""
        ? String(batchDraft.instanceId)
        : ""
      : txDraft?.instanceId !== undefined && txDraft?.instanceId !== ""
        ? String(txDraft.instanceId)
        : "";

  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<PhaseKey>("current");

  useEffect(() => {
    let active = true;
    setLoading(true);
    raidInstancesApi
      .list()
      .then((data) => {
        if (active) setInstances(data);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "副本列表加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered =
    phase === "current"
      ? instances.filter((item) => item.is_current === 1)
      : instances.filter((item) => item.expansion === phase);

  const selectInstance = (instanceId: number | "") => {
    if (statsDraft) {
      navigate(returnTo, {
        replace: true,
        state: {
          statsDraft: {
            ...statsDraft,
            instanceId: instanceId === "" ? "" : String(instanceId),
          },
        },
      });
      return;
    }
    if (batchDraft) {
      navigate(returnTo, {
        replace: true,
        state: { batchDraft: { ...batchDraft, instanceId } },
      });
      return;
    }
    if (txDraft) {
      navigate(returnTo, {
        replace: true,
        state: { txDraft: { ...txDraft, instanceId } },
      });
    } else {
      navigate(returnTo, { replace: true });
    }
  };

  const currentPhaseLabel = PHASES.find((item) => item.key === phase)?.label ?? "";
  const isFilterMode = Boolean(statsDraft);

  return (
    <MobileShell title={isFilterMode ? "筛选副本" : "选择副本"} backTo={returnTo} showNav={false}>
      <div className="m-page-head">
        <h1>{isFilterMode ? "按副本筛选" : "选择副本"}</h1>
        <p>
          {isFilterMode
            ? "左侧切换阶段，右侧点选要统计的副本"
            : "左侧切换阶段，右侧点选本次打团副本"}
        </p>
      </div>

      {error && <div className="form-error">{error}</div>}

      <div className="m-raid-picker">
        <div className="m-raid-phases" role="tablist" aria-label="副本阶段">
          {PHASES.map((item) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={phase === item.key}
              className={`m-raid-phase ${phase === item.key ? "active" : ""}`}
              onClick={() => setPhase(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="m-raid-list-wrap">
          {isFilterMode && (
            <button
              type="button"
              className={`m-raid-none ${selectedInstanceId === "" ? "active" : ""}`}
              onClick={() => selectInstance("")}
            >
              <span>全部副本</span>
              {selectedInstanceId === "" && <span>✓</span>}
            </button>
          )}

          {loading ? (
            <div className="panel">
              <LoadingBlock text="正在读取副本列表…" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="panel">
              <EmptyState
                title={
                  phase === "current"
                    ? "当前阶段暂未配置副本"
                    : `${currentPhaseLabel}暂无副本`
                }
                description={
                  phase === "current" ? "请联系管理员在管理端维护当前阶段副本" : undefined
                }
              />
            </div>
          ) : (
            <div className="m-raid-grid">
              {filtered.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`m-raid-tile ${selectedInstanceId === String(item.id) ? "selected" : ""}`}
                  onClick={() => selectInstance(item.id)}
                >
                  {item.image_url ? (
                    <img
                      className="m-raid-thumb"
                      src={apiAssetUrl(item.image_url)}
                      alt={item.name}
                      loading="lazy"
                    />
                  ) : (
                    <span className="m-raid-thumb m-raid-thumb-placeholder">
                      <Icon name="book" size={22} />
                    </span>
                  )}
                  <span className="m-raid-name">{item.name}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </MobileShell>
  );
}
