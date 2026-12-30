import { useEffect, useRef, useState } from "react";
import type { LuckyDrawResult } from "../luckyDraw";
import { renderLuckyPoster } from "../luckyPoster";
import type { Character } from "../types";

const DEFAULT_TIP = "在微信中长按上方图片，选择「发送给朋友」即可分享给微信好友或微信群";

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
  const [imageUrl, setImageUrl] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [fileName, setFileName] = useState("chronobook-lucky.png");
  const [error, setError] = useState("");
  const [tip, setTip] = useState(DEFAULT_TIP);
  const objectUrlRef = useRef("");

  useEffect(() => {
    if (!open) {
      if (objectUrlRef.current) {
        URL.revokeObjectURL(objectUrlRef.current);
        objectUrlRef.current = "";
      }
      setImageUrl("");
      setBlob(null);
      setError("");
      setTip(DEFAULT_TIP);
      return;
    }
    let active = true;
    setError("");
    setImageUrl("");
    setBlob(null);
    setTip(DEFAULT_TIP);
    renderLuckyPoster({ character, result })
      .then((output) => {
        if (!active) return;
        if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
        const url = URL.createObjectURL(output.blob);
        objectUrlRef.current = url;
        setImageUrl(url);
        setBlob(output.blob);
        setFileName(output.fileName);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "分享图生成失败，请重试");
      });
    return () => {
      active = false;
    };
  }, [open, character, result]);

  if (!open) return null;

  const handleSave = () => {
    if (!imageUrl) return;
    const link = document.createElement("a");
    link.href = imageUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleShare = async () => {
    if (!blob) return;
    setTip(DEFAULT_TIP);
    try {
      const file = new File([blob], fileName, { type: "image/png" });
      const shareData: ShareData = {
        files: [file],
        title: "2027 年游戏运签",
        text: `我抽到了「${result.gear.name}」，快来看看你的 2027 年游戏运`,
      };
      const canShareFiles =
        typeof navigator.share === "function" &&
        (typeof navigator.canShare !== "function" || navigator.canShare({ files: [file] }));
      if (canShareFiles) {
        await navigator.share(shareData);
        return;
      }
      setTip("当前浏览器不支持直接唤起微信，请长按上方图片，选择「发送给朋友」");
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      setTip("调起分享失败，请长按上方图片，选择「发送给朋友」");
    }
  };

  return (
    <div className="poster-modal lucky-share-modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="poster-modal-card lucky-share-card" onClick={(event) => event.stopPropagation()}>
        <div className="poster-modal-head">
          <span>分享抽奖结果</span>
          <button
            type="button"
            className="poster-modal-close"
            aria-label="关闭"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="poster-modal-body">
          {error ? (
            <div className="form-error">{error}</div>
          ) : imageUrl ? (
            <img
              className="poster-preview-img lucky-share-img"
              src={imageUrl}
              alt="抽奖结果分享图"
            />
          ) : (
            <div className="poster-loading">正在生成分享图…</div>
          )}
        </div>
        <div className="lucky-share-tip">{tip}</div>
        <div className="lucky-share-btns">
          <button
            type="button"
            className="lucky-share-wechat-btn"
            disabled={!imageUrl}
            onClick={handleShare}
          >
            分享给微信好友
          </button>
          <button
            type="button"
            className="lucky-share-save-btn"
            disabled={!imageUrl}
            onClick={handleSave}
          >
            保存图片
          </button>
        </div>
      </div>
    </div>
  );
}
