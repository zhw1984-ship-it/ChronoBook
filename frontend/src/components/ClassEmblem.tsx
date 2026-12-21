import { CLASS_COLORS, CLASS_ICON_SLUGS, assetUrl } from "../utils";

export function ClassEmblem({
  className,
  small = false,
}: {
  className: string;
  small?: boolean;
}) {
  const slug = CLASS_ICON_SLUGS[className];
  const color = CLASS_COLORS[className] ?? "#f0cf7d";

  if (!slug) {
    return (
      <span
        className={`class-emblem ${small ? "small" : ""}`}
        style={{ color, borderColor: `${color}66` }}
      >
        {className.slice(0, 1)}
      </span>
    );
  }

  return (
    <span
      className={`class-emblem has-icon ${small ? "small" : ""}`}
      style={{ color }}
      title={className}
    >
      <img
        src={assetUrl(`classes/${slug}.png`)}
        alt={className}
        draggable={false}
        loading="lazy"
      />
    </span>
  );
}
