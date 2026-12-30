import { useEffect, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ApiError, charactersApi, luckyApi, webAssetUrl } from "../../../api";
import { RequireAuth } from "../../../auth";
import { ClassEmblem } from "../../../components/ClassEmblem";
import { MobileShell } from "../../../components/Shell";
import { EmptyState, LoadingBlock, RemoteImage } from "../../../components/ui";
import type { Character, LuckyQuota } from "../../../types";
import { clearStoredResult, writeStoredCharacter } from "../../storage";

function LuckyContent() {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [quota, setQuota] = useState<LuckyQuota | null>(null);
  const [quotaError, setQuotaError] = useState("");
  const [drawing, setDrawing] = useState(false);
  const [actionError, setActionError] = useState("");

  const refreshQuota = async () => {
    try {
      const data = await luckyApi.getQuota();
      setQuota(data);
      setQuotaError("");
    } catch (err) {
      setQuotaError(err instanceof ApiError ? err.message : "抽签次数加载失败");
    }
  };

  useDidShow(() => {
    void refreshQuota();
  });

  useEffect(() => {
    let active = true;
    setLoading(true);
    charactersApi
      .list()
      .then((data) => {
        if (!active) return;
        setCharacters(data);
        const preferred = data.find((item) => item.is_default === 1) ?? data[0];
        if (preferred) setSelectedId(preferred.id);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "角色加载失败");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selected = characters.find((item) => item.id === selectedId) ?? null;
  const canDraw = !!selected && !!quota && quota.remaining_chances > 0 && !drawing;

  const startDraw = async () => {
    if (!selected || drawing) return;
    setDrawing(true);
    setActionError("");
    try {
      const updated = await luckyApi.draw();
      setQuota(updated);
      setQuotaError("");
      writeStoredCharacter(selected);
      clearStoredResult();
      void Taro.navigateTo({ url: "/pkgLucky/pages/lucky-loading/index" });
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : "抽签失败，请稍后重试");
      await refreshQuota();
    } finally {
      setDrawing(false);
    }
  };

  return (
    <MobileShell showNav={false}>
      <View className="m-lucky-hero">
        <View className="m-lucky-hero-glow" />
        <RemoteImage
          className="m-lucky-hero-panda"
          src={webAssetUrl("lucky/panda-incense.jpg")}
          mode="aspectFill"
        />
        <View className="m-lucky-hero-text">
          <Text className="m-lucky-hero-tag">2027 · 游戏运抽签</Text>
          <Text className="m-lucky-hero-title">抽一签，看看 2027 年的游戏运</Text>
          <Text className="m-lucky-hero-desc">
            选一个角色上香祈福，揭晓一件属于你的时光服本命装备，再领一段橙装寄语。
          </Text>
        </View>
      </View>

      <View className="m-lucky-quota">
        <View className="m-lucky-quota-top">
          <View className="m-lucky-quota-main">
            <Text className="m-lucky-quota-label">今日剩余抽签机会</Text>
            <View className="m-lucky-quota-num">
              <Text>{quota ? quota.remaining_chances : "--"}</Text>
              <Text className="m-lucky-quota-unit">次</Text>
            </View>
          </View>
          <View className="m-lucky-quota-detail">
            <Text className="m-lucky-quota-detail-item">每日赠送 {quota?.base_chances ?? 3} 次</Text>
            <Text className="m-lucky-quota-detail-item">
              今日记账奖励 +{quota?.bonus_chances ?? 0} 次
            </Text>
            <Text className="m-lucky-quota-detail-item">今日已抽 {quota?.used_chances ?? 0} 次</Text>
          </View>
        </View>
        {quotaError ? <Text className="m-lucky-quota-error">{quotaError}</Text> : null}
        {quota && quota.remaining_chances <= 0 ? (
          <View className="m-lucky-quota-empty">
            <Text className="m-lucky-empty-text">今日次数已用完，每记一笔账可 +1 次机会</Text>
            <View
              className="m-lucky-link-btn"
              onClick={() => void Taro.navigateTo({ url: "/pages/new-mode/index" })}
            >
              <Text>去记一笔</Text>
            </View>
          </View>
        ) : null}
      </View>

      <View className="m-lucky-section">
        <View className="m-lucky-section-head">
          <Text className="m-lucky-section-title">选择角色</Text>
          <Text className="m-lucky-section-sub">
            {characters.length > 0 ? `共 ${characters.length} 个角色` : ""}
          </Text>
        </View>

        {error ? (
          <View className="form-error">
            <Text>{error}</Text>
          </View>
        ) : null}

        {loading ? (
          <View className="panel m-lucky-panel">
            <LoadingBlock />
          </View>
        ) : characters.length === 0 ? (
          <View className="panel m-lucky-panel">
            <EmptyState
              title="还没有角色"
              description="先创建一个角色，才能为 TA 抽 2027 年的游戏运。"
              action={
                <View
                  className="btn btn-primary btn-sm"
                  onClick={() => void Taro.navigateTo({ url: "/pages/characters/index" })}
                >
                  <Text>去创建角色</Text>
                </View>
              }
            />
          </View>
        ) : (
          <View className="m-lucky-char-list">
            {characters.map((character) => {
              const active = character.id === selectedId;
              return (
                <View
                  key={character.id}
                  className={`m-lucky-char-card ${active ? "active" : ""}`}
                  onClick={() => setSelectedId(character.id)}
                >
                  <ClassEmblem className={character.class_name} />
                  <View className="m-lucky-char-meta">
                    <View className="m-lucky-char-name-row">
                      <Text className="m-lucky-char-name">{character.name}</Text>
                      {character.is_default === 1 ? (
                        <Text className="m-lucky-default">默认</Text>
                      ) : null}
                    </View>
                    <Text className="m-lucky-char-sub">
                      {character.class_name} · {character.server}
                    </Text>
                  </View>
                  <View className={`m-lucky-char-radio ${active ? "active" : ""}`}>
                    <Text>{active ? "✓" : ""}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </View>

      <View className="m-lucky-actions">
        {actionError ? (
          <View className="form-error">
            <Text>{actionError}</Text>
          </View>
        ) : null}
        <View
          className={`m-lucky-draw-btn ${canDraw ? "" : "is-disabled"}`}
          onClick={() => {
            if (canDraw) void startDraw();
          }}
        >
          <Text>
            {drawing
              ? "抽签中…"
              : quota
                ? `抽一签（可抽 ${quota.remaining_chances} 次）`
                : "抽一签"}
          </Text>
        </View>
      </View>
    </MobileShell>
  );
}

export default function LuckyPage() {
  return (
    <RequireAuth>
      <LuckyContent />
    </RequireAuth>
  );
}
