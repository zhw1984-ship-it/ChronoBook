import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { View, Text, Image } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { ICON_DATA_URIS } from "../icons";

export type IconName =
  | "book"
  | "plus"
  | "users"
  | "news"
  | "chart"
  | "user"
  | "folder"
  | "logout"
  | "switch"
  | "back"
  | "search"
  | "calendar"
  | "edit"
  | "trash"
  | "close"
  | "eye"
  | "eyeOff"
  | "trophy";

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  const uri = ICON_DATA_URIS[name];
  if (!uri) {
    return <Text className="icon-text">{name.slice(0, 1)}</Text>;
  }
  return (
    <View
      className="icon-mask"
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: "currentColor",
        WebkitMaskImage: `url(${uri})`,
        WebkitMaskRepeat: "no-repeat",
        WebkitMaskSize: "contain",
        WebkitMaskPosition: "center",
        maskImage: `url(${uri})`,
        maskRepeat: "no-repeat",
        maskSize: "contain",
        maskPosition: "center",
      }}
    />
  );
}

export function RemoteImage({
  src,
  className,
  mode = "aspectFill",
}: {
  src: string;
  className?: string;
  mode?: "aspectFill" | "aspectFit" | "scaleToFill" | "widthFix";
}) {
  const [currentSrc, setCurrentSrc] = useState(src);
  const [fallbackTried, setFallbackTried] = useState(false);

  useEffect(() => {
    setCurrentSrc(src);
    setFallbackTried(false);
  }, [src]);

  const handleError = async () => {
    if (!src || fallbackTried) return;
    setFallbackTried(true);
    try {
      const result = await Taro.downloadFile({ url: src });
      if (result.statusCode === 200 && result.tempFilePath) {
        setCurrentSrc(result.tempFilePath);
        return;
      }
    } catch {
      // 继续尝试通过请求写入本地临时文件
    }
    try {
      const response = await Taro.request<ArrayBuffer>({
        url: src,
        responseType: "arraybuffer",
      });
      if (response.statusCode !== 200 || !(response.data instanceof ArrayBuffer)) return;
      const extMatch = /\.(png|jpe?g|webp|gif)(?:$|\?)/i.exec(src);
      const ext = extMatch ? extMatch[1].toLowerCase() : "png";
      const wxApi = (globalThis as { wx?: { env?: { USER_DATA_PATH?: string }; getFileSystemManager?: () => any } })
        .wx;
      const dir = wxApi?.env?.USER_DATA_PATH;
      const fs = wxApi?.getFileSystemManager?.();
      if (!dir || !fs) return;
      let fileName = src.split("?")[0].split("/").pop() || "image";
      if (!/\.[a-z0-9]+$/i.test(fileName)) fileName = `${fileName}.${ext}`;
      const filePath = `${dir}/cb_${fileName}`;
      await new Promise<void>((resolve, reject) => {
        fs.writeFile({
          filePath,
          data: response.data,
          success: () => resolve(),
          fail: reject,
        });
      });
      setCurrentSrc(filePath);
    } catch {
      // 下载兜底失败时保持原样
    }
  };

  return (
    <Image className={className} src={currentSrc} mode={mode} onError={() => void handleError()} />
  );
}

export function Modal({
  open,
  title,
  onClose,
  children,
  width = 340,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  width?: number;
}) {
  if (!open) return null;
  return (
    <View
      className="modal-backdrop"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        zIndex: 900,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0, 0, 0, 0.68)",
      }}
      onClick={onClose}
    >
      <View
        className="modal-card"
        style={{ width: `${width}px`, maxWidth: "calc(100vw - 36px)" }}
        onClick={(event) => event.stopPropagation()}
      >
        <View className="modal-head">
          <Text className="t-h3">{title}</Text>
          <View className="icon-btn" onClick={onClose}>
            <Icon name="close" size={18} />
          </View>
        </View>
        <View className="modal-body">{children}</View>
      </View>
    </View>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "确认",
  danger = false,
  loading = false,
  width = 330,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  message: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  width?: number;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  if (!open) return null;
  return (
    <View
      className="modal-backdrop"
      style={{
        position: "fixed",
        left: 0,
        right: 0,
        top: 0,
        bottom: 0,
        zIndex: 900,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(0, 0, 0, 0.68)",
      }}
    >
      <View
        className="modal-card confirm-card"
        style={{ width: `${width}px`, maxWidth: "calc(100vw - 36px)" }}
      >
        <View className="modal-head">
          <Text className="t-h3">{title}</Text>
          <View className="icon-btn" onClick={onCancel}>
            <Icon name="close" size={18} />
          </View>
        </View>
        <View className="modal-body">
          <View className="confirm-message">{message}</View>
          <View className="modal-actions">
            <View className="btn btn-ghost" onClick={onCancel}>
              取消
            </View>
            <View
              className={`btn ${danger ? "btn-danger" : "btn-primary"}`}
              onClick={loading ? undefined : onConfirm}
            >
              {loading ? "处理中…" : confirmLabel}
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  className = "",
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View className={`segmented ${className}`}>
      {options.map((option) => (
        <View
          key={String(option.value)}
          className={value === option.value ? "active" : ""}
          onClick={() => onChange(option.value)}
        >
          <Text>{option.label}</Text>
        </View>
      ))}
    </View>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <View className="empty-state">
      <View className="empty-rune">✦</View>
      <View className="empty-title">{title}</View>
      {description && <View className="empty-desc">{description}</View>}
      {action && <View className="empty-action">{action}</View>}
    </View>
  );
}

export function LoadingBlock({ text = "正在读取手帐…" }: { text?: string }) {
  return (
    <View className="loading-block">
      <View className="spinner" />
      <Text>{text}</Text>
    </View>
  );
}

export function MobileSelect<T extends string | number>({
  value,
  options,
  onChange,
  placeholder = "请选择",
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  const maskStyle: CSSProperties = {
    position: "fixed",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    zIndex: 940,
    background: "transparent",
  };

  return (
    <View className={`m-select ${open ? "is-open" : ""}`}>
      <View className="m-select-trigger" onClick={() => setOpen((prev) => !prev)}>
        <Text className={current ? "" : "m-select-placeholder"}>
          {current?.label ?? placeholder}
        </Text>
        <Text className="m-select-caret">{open ? "▴" : "▾"}</Text>
      </View>
      {open && (
        <>
          <View style={maskStyle} onClick={() => setOpen(false)} />
          <View
            className="m-select-panel"
            style={{ zIndex: 950, maxHeight: "260px", overflowY: "auto" }}
          >
            {options.map((option) => (
              <View
                key={String(option.value)}
                className={`m-select-option ${option.value === value ? "active" : ""}`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <Text>{option.label}</Text>
                {option.value === value && <Text className="m-select-check">✓</Text>}
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}
