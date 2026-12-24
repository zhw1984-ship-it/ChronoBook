import type { ReactNode } from "react";
import { View, Text } from "@tarojs/components";
import Taro, { useShareAppMessage, useShareTimeline } from "@tarojs/taro";
import { SHARE_IMAGE, SHARE_PATH, SHARE_TITLE } from "../share";
import { Icon, type IconName } from "./ui";

const NAV_ITEMS: Array<{
  key: string;
  url: string;
  match: string;
  label: string;
  icon: IconName;
  primary?: boolean;
  reLaunch?: boolean;
}> = [
  { key: "home", url: "/pages/home/index", match: "pages/home/index", label: "账本", icon: "book", reLaunch: true },
  {
    key: "characters",
    url: "/pages/characters/index",
    match: "pages/characters/index",
    label: "角色",
    icon: "users",
    reLaunch: true,
  },
  {
    key: "new",
    url: "/pages/new-mode/index",
    match: "pages/new-mode/index",
    label: "记一笔",
    icon: "plus",
    primary: true,
  },
  { key: "stats", url: "/pages/stats/index", match: "pages/stats/index", label: "统计", icon: "chart", reLaunch: true },
  { key: "me", url: "/pages/me/index", match: "pages/me/index", label: "我的", icon: "user", reLaunch: true },
];

function currentRoutePath(): string {
  const pages = Taro.getCurrentPages();
  const current = pages[pages.length - 1];
  return (current as unknown as { route?: string })?.route ?? "";
}

export function MobileShell({
  children,
  showNav = true,
}: {
  children: ReactNode;
  showNav?: boolean;
}) {
  const route = currentRoutePath();

  useShareAppMessage(() => ({
    title: SHARE_TITLE,
    path: SHARE_PATH,
    imageUrl: SHARE_IMAGE,
  }));
  useShareTimeline(() => ({
    title: SHARE_TITLE,
    query: "",
    imageUrl: SHARE_IMAGE,
  }));

  const go = (item: (typeof NAV_ITEMS)[number]) => {
    if (item.key === "new") {
      if (route === item.match) return;
      void Taro.navigateTo({ url: item.url });
      return;
    }
    if (route === item.match) return;
    void Taro.reLaunch({ url: item.url });
  };

  return (
    <View className={`mobile-shell ${showNav ? "with-nav" : ""}`}>
      <View className="mobile-content">{children}</View>
      {showNav && (
        <View className="mobile-bottom-nav">
          {NAV_ITEMS.map((item) => {
            const active = route === item.match;
            return (
              <View
                key={item.key}
                className={`mobile-nav-item ${active ? "active" : ""} ${item.primary ? "primary" : ""}`}
                onClick={() => go(item)}
              >
                {item.primary ? (
                  <View className="mobile-nav-plus">
                    <Icon name="plus" size={22} />
                  </View>
                ) : (
                  <Icon name={item.icon} size={18} />
                )}
                <Text>{item.label}</Text>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
