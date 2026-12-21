import { useEffect, useState } from "react";
import { Button, Input, Text, View } from "@tarojs/components";
import type { PosterRemark } from "../poster";

const PRESET_TAGS = ["又是吃排骨的一车", "一橙不染", "无尽黑暗"];

export function RaidPosterDialog({
  open,
  onClose,
  onConfirm,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: (remark: PosterRemark) => void;
}) {
  const [topItem, setTopItem] = useState("");
  const [tag, setTag] = useState("");

  useEffect(() => {
    if (open) {
      setTopItem("");
      setTag("");
    }
  }, [open]);

  if (!open) return null;

  const trimmed = topItem.trim();
  const canSubmit = trimmed.length > 0 || tag.length > 0;
  const handleConfirm = () => {
    if (!canSubmit) return;
    onConfirm({
      topItem: trimmed || undefined,
      tag: tag || undefined,
    });
  };

  return (
    <View className="poster-modal" onClick={onClose}>
      <View className="poster-modal-card" onClick={(event) => event.stopPropagation()}>
        <View className="poster-modal-head">
          <Text>这一车的手气</Text>
          <Text className="poster-modal-close" onClick={onClose}>
            ×
          </Text>
        </View>
        <View className="raid-poster-form">
          <Text className="raid-poster-label">本车买的最贵的一件</Text>
          <Input
            className="raid-poster-input"
            value={topItem}
            maxlength={30}
            placeholder="例如：橙弓 · 3100金"
            onInput={(event) => setTopItem(event.detail.value)}
          />
          <Text className="raid-poster-or">或者选择一个本车标签</Text>
          <View className="raid-poster-tags">
            {PRESET_TAGS.map((preset) => (
              <View
                key={preset}
                className={`raid-poster-tag ${tag === preset ? "active" : ""}`}
                onClick={() => setTag(tag === preset ? "" : preset)}
              >
                <Text>{preset}</Text>
              </View>
            ))}
          </View>
        </View>
        <View className="poster-modal-foot">
          <Text className="poster-modal-tip">
            {canSubmit ? "将生成专属打团战报" : "请填写或选择一个标签"}
          </Text>
          <Button
            className="btn btn-primary btn-sm"
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            生成海报
          </Button>
        </View>
      </View>
    </View>
  );
}
