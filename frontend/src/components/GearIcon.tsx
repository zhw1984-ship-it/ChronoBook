import { useEffect, useState } from "react";
import { gearIconUrl } from "../api";

interface GearIconProps {
  iconUrl?: string | null;
  name: string;
  quality?: string;
  size?: number;
}

export function GearIcon({ iconUrl, name, quality = "epic", size = 26 }: GearIconProps) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [iconUrl]);

  const src = iconUrl ? gearIconUrl(iconUrl) : "";

  return (
    <span
      className={`gear-icon ${quality}`}
      style={{ width: size, height: size }}
      title={name}
    >
      {src && !failed ? (
        <img
          src={src}
          alt={name}
          width={size}
          height={size}
          loading="lazy"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="gear-icon-fallback">{name.trim().slice(0, 1) || "?"}</span>
      )}
    </span>
  );
}
