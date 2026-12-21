import { Text, View } from "@tarojs/components";
import Taro from "@tarojs/taro";
import { RequireAuth } from "../../auth";
import { MobileShell } from "../../components/Shell";

function NewModeContent() {
  return (
    <MobileShell showNav={false}>
      <View className="m-page-head">
        <Text className="t-h1">选择记账类型</Text>
        <Text className="t-p">打团收支选择副本，日常收支无需选择副本</Text>
      </View>
      <View className="new-mode-list">
        <View
          className="new-mode-card raid"
          onClick={() => void Taro.navigateTo({ url: "/pages/new/index?mode=raid" })}
        >
          <Text className="new-mode-icon">团</Text>
          <View className="new-mode-text">
            <Text className="new-mode-title">副本</Text>
            <Text className="new-mode-desc">记录打团副本的收入与支出</Text>
          </View>
          <Text className="new-mode-arrow">›</Text>
        </View>
        <View
          className="new-mode-card daily"
          onClick={() => void Taro.navigateTo({ url: "/pages/new/index?mode=daily" })}
        >
          <Text className="new-mode-icon daily">日</Text>
          <View className="new-mode-text">
            <Text className="new-mode-title">日常</Text>
            <Text className="new-mode-desc">记录日常收支，无需选择副本</Text>
          </View>
          <Text className="new-mode-arrow">›</Text>
        </View>
      </View>
    </MobileShell>
  );
}

export default function NewModePage() {
  return (
    <RequireAuth>
      <NewModeContent />
    </RequireAuth>
  );
}
