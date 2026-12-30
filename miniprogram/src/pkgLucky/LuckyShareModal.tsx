import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, Image, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import type { Character } from "../types";
import type { LuckyDrawResult } from "./luckyDraw";
import {
  drawLuckyPoster,
  LUCKY_POSTER_EXPORT_SCALE,
  LUCKY_POSTER_HEIGHT,
  LUCKY_POSTER_WIDTH,
  loadLuckyPosterAssets,
  type LuckyPosterInput,
} from "./luckyPoster";

const MAX_CANVAS_DIMENSION = 2048;

export function LuckyShareModal({
  open,
  character,
  result,
  onClose,
}: {
  open: boolean;
  character: Character;
  result: LuckyDrawResult;
  onClose: () => void;
}) {
  const [preview, setPreview] = useState<{ key: string; path: string } | null>(null);
  const [errorState, setErrorState] = useState<{ key: string; message: string } | null>(
    null,
  );
  const [saving, setSaving] = useState(false);
  const input = useMemo<LuckyPosterInput>(
    () => ({ character, result }),
    [character, result],
  );
  const inputKey = useMemo(
    () => `${character.id}|${result.sign}|${result.gear.name}|${result.fortune.text}`,
    [character.id, result],
  );
  const inputRef = useRef(input);
  inputRef.current = input;
  const generatedKeyRef = useRef("");

  useEffect(() => {
    if (!open || !inputKey) {
      generatedKeyRef.current = "";
      setPreview(null);
      setErrorState(null);
      return;
    }
    if (generatedKeyRef.current === inputKey) return;
    generatedKeyRef.current = inputKey;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    setPreview(null);
    setErrorState(null);

    const renderNode = async (node: any) => {
      const scale = Math.max(
        0.6,
        Math.min(
          LUCKY_POSTER_EXPORT_SCALE,
          MAX_CANVAS_DIMENSION / Math.max(LUCKY_POSTER_WIDTH, LUCKY_POSTER_HEIGHT),
        ),
      );
      const exportWidth = Math.round(LUCKY_POSTER_WIDTH * scale);
      const exportHeight = Math.round(LUCKY_POSTER_HEIGHT * scale);
      node.width = exportWidth;
      node.height = exportHeight;
      const ctx = node.getContext("2d");
      if (!ctx) {
        setErrorState({ key: inputKey, message: "当前环境不支持生成分享图" });
        return;
      }
      try {
        const assets = await loadLuckyPosterAssets(node, inputRef.current);
        if (cancelled) return;
        ctx.scale(scale, scale);
        drawLuckyPoster(ctx, inputRef.current, assets);
      } catch {
        if (!cancelled) {
          setErrorState({ key: inputKey, message: "分享图生成失败，请重试" });
        }
        return;
      }
      Taro.canvasToTempFilePath({
        canvas: node,
        fileType: "png",
        destWidth: exportWidth,
        destHeight: exportHeight,
        success: (res) => {
          if (!cancelled) setPreview({ key: inputKey, path: res.tempFilePath });
        },
        fail: () => {
          if (!cancelled) {
            setErrorState({ key: inputKey, message: "分享图生成失败，请重试" });
          }
        },
      } as any);
    };

    const attempt = (remaining: number) => {
      if (cancelled) return;
      const query = Taro.createSelectorQuery();
      query
        .select("#lucky-poster-canvas")
        .fields({ node: true, size: true })
        .exec((selection) => {
          if (cancelled) return;
          const node = (selection?.[0] as { node?: any } | undefined)?.node;
          if (!node) {
            if (remaining > 0) {
              timer = setTimeout(() => attempt(remaining - 1), 80);
            } else {
              setErrorState({ key: inputKey, message: "分享图生成失败，请重试" });
            }
            return;
          }
          void renderNode(node);
        });
    };

    timer = setTimeout(() => attempt(10), 60);
    return () => {
      cancelled = true;
      generatedKeyRef.current = "";
      if (timer) clearTimeout(timer);
    };
  }, [open, inputKey]);

  if (!open) return null;

  const error = errorState?.key === inputKey ? errorState.message : "";
  const previewPath = preview?.key === inputKey ? preview.path : "";
  const previewRatio = (LUCKY_POSTER_HEIGHT / LUCKY_POSTER_WIDTH) * 100;

  const handleShare = () => {
    if (!previewPath) return;
    const wxApi = (
      globalThis as {
        wx?: {
          showShareImageMenu?: (opts: { path: string; fail?: () => void }) => void;
        };
      }
    ).wx;
    if (typeof wxApi?.showShareImageMenu === "function") {
      wxApi.showShareImageMenu({
        path: previewPath,
        fail: () => {
          Taro.showToast({ title: "请长按图片发送给好友或微信群", icon: "none" });
        },
      });
      return;
    }
    Taro.showToast({ title: "请长按图片发送给好友或微信群", icon: "none" });
  };

  const handleSave = () => {
    if (!previewPath || saving) return;
    setSaving(true);
    Taro.saveImageToPhotosAlbum({ filePath: previewPath })
      .then(() => {
        Taro.showToast({ title: "已保存到相册", icon: "success" });
      })
      .catch((err) => {
        const message = String((err as { errMsg?: string } | null)?.errMsg ?? "");
        if (message.includes("auth") || message.includes("deny")) {
          Taro.showModal({
            title: "需要相册权限",
            content: "请在设置中允许保存图片到相册",
            confirmText: "去设置",
            success: (modalResult) => {
              if (modalResult.confirm) void Taro.openSetting();
            },
          });
        } else {
          Taro.showToast({ title: "保存失败，请重试", icon: "none" });
        }
      })
      .finally(() => setSaving(false));
  };

  return (
    <View className="poster-modal" onClick={onClose}>
      <View className="poster-modal-card" onClick={(event) => event.stopPropagation()}>
        <View className="poster-modal-head">
          <Text>分享抽奖结果</Text>
          <Text className="poster-modal-close" onClick={onClose}>
            ×
          </Text>
        </View>
        <View className="poster-modal-body">
          {error ? (
            <View className="form-error">
              <Text>{error}</Text>
            </View>
          ) : previewPath ? (
            <View className="poster-preview-frame">
              <View
                className="poster-preview-spacer"
                style={{ paddingTop: `${previewRatio}%` }}
              />
              <Image
                key={previewPath}
                className="poster-preview-img"
                src={previewPath}
                mode="scaleToFill"
                showMenuByLongpress
              />
            </View>
          ) : (
            <View className="poster-loading">
              <Text>正在生成分享图…</Text>
            </View>
          )}
        </View>
        <View className="lucky-share-tip">
          <Text>可长按图片转发，或点击下方发送给微信好友/微信群</Text>
        </View>
        <View className="lucky-share-btns">
          <View
            className={`lucky-share-wechat-btn ${previewPath ? "" : "is-disabled"}`}
            onClick={handleShare}
          >
            <Text>分享给微信好友</Text>
          </View>
          <View
            className={`lucky-share-save-btn ${previewPath ? "" : "is-disabled"}`}
            onClick={handleSave}
          >
            <Text>{saving ? "保存中…" : "保存图片"}</Text>
          </View>
        </View>
      </View>
      {!previewPath && !error && (
        <Canvas type="2d" id="lucky-poster-canvas" className="poster-canvas" />
      )}
    </View>
  );
}
