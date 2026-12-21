import { Image, Text, View } from "@tarojs/components";
import { CLASS_COLORS, CLASS_ICON_SLUGS } from "../utils";

import warrior from "../assets/classes/warrior.png";
import paladin from "../assets/classes/paladin.png";
import hunter from "../assets/classes/hunter.png";
import rogue from "../assets/classes/rogue.png";
import priest from "../assets/classes/priest.png";
import deathknight from "../assets/classes/deathknight.png";
import shaman from "../assets/classes/shaman.png";
import mage from "../assets/classes/mage.png";
import warlock from "../assets/classes/warlock.png";
import druid from "../assets/classes/druid.png";

const CLASS_IMAGES: Record<string, string> = {
  warrior,
  paladin,
  hunter,
  rogue,
  priest,
  deathknight,
  shaman,
  mage,
  warlock,
  druid,
};

export function ClassEmblem({
  className,
  small = false,
}: {
  className: string;
  small?: boolean;
}) {
  const slug = CLASS_ICON_SLUGS[className];
  const color = CLASS_COLORS[className] ?? "#f0cf7d";

  if (!slug || !CLASS_IMAGES[slug]) {
    return (
      <View
        className={`class-emblem ${small ? "small" : ""}`}
        style={{ color, borderColor: `${color}66` }}
      >
        <Text>{className.slice(0, 1)}</Text>
      </View>
    );
  }

  return (
    <View
      className={`class-emblem has-icon ${small ? "small" : ""}`}
      style={{ color }}
    >
      <Image
        src={CLASS_IMAGES[slug]}
        mode="aspectFit"
        style={{ width: "100%", height: "100%" }}
      />
    </View>
  );
}
