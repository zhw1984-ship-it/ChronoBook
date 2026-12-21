import { useEffect, useRef, useState } from "react";
import {
  drawPoster,
  getPosterHeight,
  POSTER_EXPORT_SCALE,
  POSTER_WIDTH,
  todayPosterStamp,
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [imageUrl, setImageUrl] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) {
      setImageUrl("");
      setError("");
      return;
    }
    if (!data) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setError("");
    setImageUrl("");
    const exportWidth = POSTER_WIDTH * POSTER_EXPORT_SCALE;
    const exportHeight = getPosterHeight(data) * POSTER_EXPORT_SCALE;
    canvas.width = exportWidth;
    canvas.height = exportHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setError("当前环境不支持生成海报");
      return;
    }
    try {
      ctx.scale(POSTER_EXPORT_SCALE, POSTER_EXPORT_SCALE);
      drawPoster(ctx, data);
      setImageUrl(canvas.toDataURL("image/png"));
    } catch {
      setError("海报生成失败，请重试");
    }
  }, [open, data]);

  if (!open) return null;

  const handleSave = () => {
    if (!imageUrl) return;
    const link = document.createElement("a");
    link.href = imageUrl;
    link.download = `chronobook-poster-${todayPosterStamp()}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="poster-modal" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="poster-modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="poster-modal-head">
          <span>分享海报</span>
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
            <img className="poster-preview-img" src={imageUrl} alt="分享海报" />
          ) : (
            <div className="poster-loading">正在生成海报…</div>
          )}
        </div>
        <div className="poster-modal-foot">
          <span className="poster-modal-tip">长按图片可保存或转发</span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!imageUrl}
            onClick={handleSave}
          >
            保存图片
          </button>
        </div>
        <canvas ref={canvasRef} style={{ display: "none" }} />
      </div>
    </div>
  );
}
