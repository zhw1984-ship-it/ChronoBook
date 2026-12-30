import { useEffect, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro, { useDidShow } from "@tarojs/taro";
import { ApiError, luckyApi, webAssetUrl } from "../../../api";
import { ClassEmblem } from "../../../components/ClassEmblem";
import { MobileShell } from "../../../components/Shell";
import { RemoteImage } from "../../../components/ui";
import type { LuckyQuota } from "../../../types";
import { LuckyShareModal } from "../../LuckyShareModal";
import { readStoredResult, type LuckyStoredResult } from "../../storage";

export default function LuckyResultPage() {
  const [stored] = useState<LuckyStoredResult | null>(() => readStoredResult());
  const [quota, setQuota] = useState<LuckyQuota | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  useEffect(() => {
    if (!stored) {
      void Taro.redirectTo({ url: "/pkgLucky/pages/lucky/index" });
    }
  }, [stored]);

  useDidShow(() => {
    luckyApi
      .getQuota()
      .then(setQuota)
      .catch((err) => {
        if (err instanceof ApiError) {
          Taro.showToast({ title: err.message, icon: "none" });
        }
      });
  });

  if (!stored) return null;

  const { character, result: draw } = stored;
  const legendary = draw.gear.quality === "传说";
  const noChance = !!quota && quota.remaining_chances <= 0;
  const canDrawAgain = !!quota && !noChance;

  return (
    <MobileShell showNav={false}>
      <View className="m-lucky-result-head">
        <Text className="m-lucky-sign">{draw.sign}</Text>
        <Text className="m-lucky-result-title">2027 年游戏运签</Text>
        <Text className="m-lucky-result-sub">熊猫已替你烧完三炷香，签文如下</Text>
        <View className="m-lucky-char-chip">
          <ClassEmblem className={character.class_name} small />
          <View className="m-lucky-char-chip-meta">
            <Text className="m-lucky-char-chip-name">{character.name}</Text>
            <Text className="m-lucky-char-chip-sub">
              {character.class_name} · {character.server}
            </Text>
          </View>
        </View>
      </View>

      <View className={`m-lucky-gear-card ${legendary ? "legendary" : "epic"}`}>
        <View className="m-lucky-gear-label">
          <Text className="m-lucky-gear-label-text">本命装备</Text>
          <Text className="m-lucky-gear-quality">{draw.gear.quality}</Text>
        </View>
        <View className="m-lucky-gear-main">
          <View className="m-lucky-gear-icon">
            <RemoteImage
              className="m-lucky-gear-icon-img"
              src={webAssetUrl(`lucky/icons/${draw.gear.icon}.jpg`)}
              mode="aspectFill"
            />
          </View>
          <View className="m-lucky-gear-info">
            <Text className="m-lucky-gear-name">{draw.gear.name}</Text>
            <View className="m-lucky-gear-tags">
              <Text className="m-lucky-gear-tag">{draw.gear.slot}</Text>
              <Text className="m-lucky-gear-tag">{draw.gear.raid}</Text>
            </View>
          </View>
        </View>
        <Text className="m-lucky-gear-blurb">{draw.gear.blurb}</Text>
      </View>

      <View className="m-lucky-fortune-card">
        <View className="m-lucky-fortune-head">
          <Text className="m-lucky-fortune-badge">橙装寄语</Text>
          <Text className="m-lucky-fortune-relic">「{draw.fortune.relic}」</Text>
        </View>
        <Text className="m-lucky-fortune-text">“{draw.fortune.text}”</Text>
      </View>

      <View className="m-lucky-actions">
        <View
          className="m-lucky-share-btn"
          onClick={() => setShareOpen(true)}
        >
          <Text>分享抽奖结果给微信好友</Text>
        </View>
        <View
          className={`m-lucky-draw-btn ${canDrawAgain ? "" : "is-disabled"}`}
          onClick={() => {
            if (!canDrawAgain) return;
            Taro.navigateBack({ delta: 1 }).catch(() => {
              void Taro.redirectTo({ url: "/pkgLucky/pages/lucky/index" });
            });
          }}
        >
          <Text>
            {quota ? `再抽一签（可抽 ${quota.remaining_chances} 次）` : "再抽一签"}
          </Text>
        </View>
        {noChance ? (
          <View className="m-lucky-result-empty">
            <Text className="m-lucky-empty-text">今日次数已用完，每记一笔账可 +1 次机会</Text>
            <View
              className="m-lucky-link-btn"
              onClick={() => void Taro.navigateTo({ url: "/pages/new-mode/index" })}
            >
              <Text>去记一笔</Text>
            </View>
          </View>
        ) : null}
        <View
          className="m-lucky-back-btn"
          onClick={() => void Taro.reLaunch({ url: "/pages/home/index" })}
        >
          <Text>返回账本</Text>
        </View>
      </View>

      <LuckyShareModal
        open={shareOpen}
        character={character}
        result={draw}
        onClose={() => setShareOpen(false)}
      />
    </MobileShell>
  );
}
