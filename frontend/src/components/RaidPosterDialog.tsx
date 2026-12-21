import { useEffect, useState } from "react";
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
    <div
      className="poster-modal"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div className="poster-modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="poster-modal-head">
          <span>这一车的手气</span>
          <button
            type="button"
            className="poster-modal-close"
            aria-label="关闭"
            onClick={onClose}
          >
            ×
          </button>
        </div>
        <div className="raid-poster-form">
          <label className="raid-poster-label" htmlFor="raid-poster-top-item">
            本车买的最贵的一件
          </label>
          <input
            id="raid-poster-top-item"
            className="raid-poster-input"
            type="text"
            maxLength={30}
            value={topItem}
            placeholder="例如：橙弓 · 3100金"
            onChange={(event) => setTopItem(event.target.value)}
          />
          <div className="raid-poster-or">或者选择一个本车标签</div>
          <div className="raid-poster-tags">
            {PRESET_TAGS.map((preset) => (
              <button
                key={preset}
                type="button"
                className={`raid-poster-tag ${tag === preset ? "active" : ""}`}
                onClick={() => setTag(tag === preset ? "" : preset)}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>
        <div className="poster-modal-foot">
          <span className="poster-modal-tip">
            {canSubmit ? "将生成专属打团战报" : "请填写或选择一个标签"}
          </span>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={!canSubmit}
            onClick={handleConfirm}
          >
            生成海报
          </button>
        </div>
      </div>
    </div>
  );
}
