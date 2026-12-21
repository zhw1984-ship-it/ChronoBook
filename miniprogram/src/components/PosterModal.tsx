import { useEffect, useState } from "react";
import { Canvas, Image, Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import {
  drawPoster,
  getPosterHeight,
  POSTER_EXPORT_SCALE,
  POSTER_WIDTH,
  type PosterData,
} from "../poster";

export function PosterModal({
  open,
  data,
  onClose,
}: {
  open: boolean;
  data: PosterData | null;
  onClose: () => void;
}) {
  const [previewPath, setPreviewPath] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !data) {
      setPreviewPath("");
      setError("");
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    setPreviewPath("");
    setError("");

    const renderNode = (node: any) => {
      const exportWidth = POSTER_WIDTH * POSTER_EXPORT_SCALE;
      const exportHeight = getPosterHeight(data) * POSTER_EXPORT_SCALE;
      node.width = exportWidth;
      node.height = exportHeight;
      const ctx = node.getContext("2d");
      if (!ctx) {
        setError("当前环境不支持生成海报");
        return;
      }
      try {
        ctx.scale(POSTER_EXPORT_SCALE, POSTER_EXPORT_SCALE);
        drawPoster(ctx, data);
      } catch {
        setError("海报生成失败，请重试");
        return;
      }
      Taro.canvasToTempFilePath({
        canvas: node,
        fileType: "png",
        destWidth: exportWidth,
        destHeight: exportHeight,
        success: (res) => {
          if (!cancelled) setPreviewPath(res.tempFilePath);
        },
        fail: () => {
          if (!cancelled) setError("海报生成失败，请重试");
        },
      } as any);
    };

    const attempt = (remaining: number) => {
      if (cancelled) return;
      const query = Taro.createSelectorQuery();
      query
        .select("#poster-canvas")
        .fields({ node: true, size: true })
        .exec((result) => {
          if (cancelled) return;
          const node = (result?.[0] as { node?: any } | undefined)?.node;
          if (!node) {
            if (remaining > 0) {
              timer = setTimeout(() => attempt(remaining - 1), 80);
            } else {
              setError("海报生成失败，请重试");
            }
            return;
          }
          renderNode(node);
        });
    };

    timer = setTimeout(() => attempt(10), 60);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [open, data]);

  if (!open) return null;

  const handleSave = () => {
    if (!previewPath || saving) return;
    setSaving(true);
    Taro.saveImageToPhotosAlbum({ filePath: previewPath })
      .then(() => {
        Taro.showToast({ title: "已保存到相册", icon: "success" });
      })
      .catch((err) => {
        const message = String(
          (err as { errMsg?: string } | null)?.errMsg ?? "",
        );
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
          <Text>分享海报</Text>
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
            <Image
              className="poster-preview-img"
              src={previewPath}
              mode="widthFix"
              showMenuByLongpress
            />
          ) : (
            <View className="poster-loading">
              <Text>正在生成海报…</Text>
            </View>
          )}
        </View>
        <View className="poster-modal-foot">
          <Text className="poster-modal-tip">长按图片可转发，或保存到相册</Text>
          <View
            className={`btn btn-primary btn-sm ${previewPath ? "" : "is-disabled"}`}
            onClick={handleSave}
          >
            <Text>{saving ? "保存中…" : "保存图片"}</Text>
          </View>
        </View>
      </View>
      <Canvas type="2d" id="poster-canvas" className="poster-canvas" />
    </View>
  );
}
