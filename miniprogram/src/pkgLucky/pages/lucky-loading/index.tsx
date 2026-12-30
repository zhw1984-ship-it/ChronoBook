import { useEffect, useRef, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { webAssetUrl } from "../../../api";
import { ClassEmblem } from "../../../components/ClassEmblem";
import { MobileShell } from "../../../components/Shell";
import { RemoteImage } from "../../../components/ui";
import type { Character } from "../../../types";
import { drawLuckyResult } from "../../luckyDraw";
import {
  readStoredCharacter,
  writeStoredResult,
} from "../../storage";

const LOADING_STEPS = [
  { until: 0.2, text: "点燃三炷香，青烟袅袅升起…" },
  { until: 0.42, text: "熊猫正在烧香，替你向 2027 年讨个彩头…" },
  { until: 0.64, text: "香灰落定，时光服的掉落表正在翻页…" },
  { until: 0.84, text: "欧气汇聚中，本命装备即将显形…" },
  { until: 1.01, text: "签文已成，正在揭晓…" },
];

export default function LuckyLoadingPage() {
  const [character, setCharacter] = useState<Character | null>(null);
  const [progress, setProgress] = useState(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    const stored = readStoredCharacter();
    if (!stored) {
      void Taro.redirectTo({ url: "/pkgLucky/pages/lucky/index" });
      return;
    }
    setCharacter(stored);
    const startedAt = Date.now();
    const timer = setInterval(() => {
      if (finishedRef.current) return;
      const elapsed = Date.now() - startedAt;
      const ratio = Math.min(1, elapsed / 5000);
      setProgress(ratio);
      if (ratio >= 1) {
        finishedRef.current = true;
        clearInterval(timer);
        const result = drawLuckyResult(stored.class_name);
        writeStoredResult({ character: stored, result });
        void Taro.redirectTo({ url: "/pkgLucky/pages/lucky-result/index" });
      }
    }, 80);
    return () => clearInterval(timer);
  }, []);

  if (!character) return null;

  const percent = Math.min(100, Math.round(progress * 100));
  const step =
    LOADING_STEPS.find((item) => progress < item.until) ??
    LOADING_STEPS[LOADING_STEPS.length - 1];

  return (
    <MobileShell showNav={false}>
      <View className="m-lucky-loading">
        <View className="m-lucky-loading-stage">
          <View className="m-lucky-loading-ring" />
          <RemoteImage
            className="m-lucky-loading-panda"
            src={webAssetUrl("lucky/panda-incense.jpg")}
            mode="aspectFill"
          />
        </View>
        <Text className="m-lucky-loading-title">熊猫烧香 · 欧气加载中</Text>
        <Text className="m-lucky-loading-step">{step.text}</Text>

        <View className="m-lucky-char-chip">
          <ClassEmblem className={character.class_name} small />
          <View className="m-lucky-char-chip-meta">
            <Text className="m-lucky-char-chip-name">{character.name}</Text>
            <Text className="m-lucky-char-chip-sub">
              {character.class_name} · {character.server}
            </Text>
          </View>
        </View>

        <View className="m-lucky-progress">
          <View className="m-lucky-progress-track">
            <View className="m-lucky-progress-bar" style={{ width: `${percent}%` }} />
          </View>
          <View className="m-lucky-progress-meta">
            <Text>上香进度</Text>
            <Text className="m-lucky-progress-value">{percent}%</Text>
          </View>
        </View>

        <Text className="m-lucky-tip">香烧满 5 秒，签文自动揭晓</Text>
      </View>
    </MobileShell>
  );
}
