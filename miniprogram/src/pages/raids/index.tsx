import { useEffect, useState } from "react";
import { View, Text } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { apiAssetUrl, ApiError, raidInstancesApi } from "../../api";
import { RequireAuth } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { EmptyState, Icon, LoadingBlock, RemoteImage } from "../../components/ui";
import {
  clearRaidPickerState,
  getRaidPickerState,
  setPickedBatchDraft,
  setPickedStatsDraft,
  setPickedTxDraft,
} from "../../store";
import type { RaidInstance } from "../../types";

const PHASES = [
  { key: "current", label: "当前阶段" },
  { key: "经典旧世", label: "经典旧世" },
  { key: "燃烧的远征", label: "燃烧远征" },
  { key: "巫妖王之怒", label: "巫妖王" },
] as const;

type PhaseKey = (typeof PHASES)[number]["key"];

function RaidsContent() {
  const [pickerState] = useState(() => getRaidPickerState());
  const isFilterMode = pickerState?.mode === "stats";
  const returnTo = pickerState?.mode === "stats" ? "/pages/stats/index" : "/pages/new/index?mode=raid";
  const selectedInstanceId = pickerState?.mode === "stats"
    ? pickerState.statsDraft?.instanceId ?? ""
    : pickerState?.mode === "batch"
      ? pickerState.batchDraft?.instanceId !== undefined && pickerState.batchDraft?.instanceId !== ""
        ? String(pickerState.batchDraft.instanceId)
        : ""
      : pickerState?.txDraft?.instanceId !== undefined && pickerState?.txDraft?.instanceId !== ""
        ? String(pickerState?.txDraft?.instanceId)
        : "";

  const [instances, setInstances] = useState<RaidInstance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [phase, setPhase] = useState<PhaseKey>("current");

  useEffect(() => {
    void Taro.setNavigationBarTitle({ title: isFilterMode ? "筛选副本" : "选择副本" });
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
  }, [isFilterMode]);

  const filtered =
    phase === "current"
      ? instances.filter((item) => item.is_current === 1)
      : instances.filter((item) => item.expansion === phase);

  const selectInstance = (instanceId: number | "") => {
    if (pickerState?.mode === "stats" && pickerState.statsDraft) {
      setPickedStatsDraft({
        ...pickerState.statsDraft,
        instanceId: instanceId === "" ? "" : String(instanceId),
      });
    } else if (pickerState?.mode === "batch" && pickerState.batchDraft) {
      setPickedBatchDraft({ ...pickerState.batchDraft, instanceId });
    } else if (pickerState?.txDraft) {
      setPickedTxDraft({ ...pickerState.txDraft, instanceId });
    }
    clearRaidPickerState();
    void Taro.navigateBack({
      fail: () => {
        void Taro.reLaunch({ url: returnTo });
      },
    });
  };

  const currentPhaseLabel = PHASES.find((item) => item.key === phase)?.label ?? "";

  return (
    <MobileShell showNav={false}>
      <View className="m-page-head">
        <Text className="t-h1">{isFilterMode ? "按副本筛选" : "选择副本"}</Text>
        <Text className="t-p">
          {isFilterMode
            ? "左侧切换阶段，右侧点选要统计的副本"
            : "左侧切换阶段，右侧点选本次打团副本"}
        </Text>
      </View>

      {error && <View className="form-error">{error}</View>}

      <View className="m-raid-picker">
        <View className="m-raid-phases">
          {PHASES.map((item) => (
            <View
              key={item.key}
              className={`m-raid-phase ${phase === item.key ? "active" : ""}`}
              onClick={() => setPhase(item.key)}
            >
              {item.label}
            </View>
          ))}
        </View>

        <View className="m-raid-list-wrap">
          {isFilterMode && (
            <View
              className={`m-raid-none ${selectedInstanceId === "" ? "active" : ""}`}
              onClick={() => selectInstance("")}
            >
              <Text>全部副本</Text>
              {selectedInstanceId === "" && <Text>✓</Text>}
            </View>
          )}

          {loading ? (
            <View className="panel">
              <LoadingBlock text="正在读取副本列表…" />
            </View>
          ) : filtered.length === 0 ? (
            <View className="panel">
              <EmptyState
                title={
                  phase === "current" ? "当前阶段暂未配置副本" : `${currentPhaseLabel}暂无副本`
                }
                description={
                  phase === "current" ? "请联系管理员在管理端维护当前阶段副本" : undefined
                }
              />
            </View>
          ) : (
            <View className="m-raid-grid">
              {filtered.map((item) => (
                <View
                  key={item.id}
                  className={`m-raid-tile ${selectedInstanceId === String(item.id) ? "selected" : ""}`}
                  onClick={() => selectInstance(item.id)}
                >
                  {item.image_url ? (
                    <RemoteImage
                      className="m-raid-thumb"
                      src={apiAssetUrl(item.image_url)}
                      mode="aspectFill"
                    />
                  ) : (
                    <View className="m-raid-thumb m-raid-thumb-placeholder">
                      <Icon name="book" size={22} />
                    </View>
                  )}
                  <Text className="m-raid-name">{item.name}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>
    </MobileShell>
  );
}

export default function RaidsPage() {
  return (
    <RequireAuth>
      <RaidsContent />
    </RequireAuth>
  );
}
