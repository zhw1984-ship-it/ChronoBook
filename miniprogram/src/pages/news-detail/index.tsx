import { useCallback, useEffect, useMemo, useState } from "react";
import { Text, View } from "@tarojs/components";
import Taro, { useRouter } from "@tarojs/taro";
import { ApiError, newsApi } from "../../api";
import { RequireAuth, useToast } from "../../auth";
import { MobileShell } from "../../components/Shell";
import { EmptyState, LoadingBlock } from "../../components/ui";
import type { NewsItem } from "../../types";
import { formatDateTime } from "../../utils";

function formatNewsDate(value: string | null): string {
  if (!value) return "—";
  return value.slice(0, 10);
}

function NewsDetailContent() {
  const router = useRouter();
  const { showToast } = useToast();
  const newsId = Number(router.params.id);
  const [item, setItem] = useState<NewsItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!Number.isFinite(newsId) || newsId <= 0) {
      setError("资讯参数无效");
      setLoading(false);
      return;
    }
    setLoading(true);
    setError("");
    try {
      setItem(await newsApi.get(newsId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "资讯加载失败");
    } finally {
      setLoading(false);
    }
  }, [newsId]);

  useEffect(() => {
    void load();
  }, [load]);

  const paragraphs = useMemo(
    () =>
      (item?.content ?? "")
        .split(/\n{2,}/)
        .map((line) => line.trim())
        .filter(Boolean),
    [item?.content],
  );

  const handleCopyUrl = () => {
    if (!item?.url) return;
    Taro.setClipboardData({ data: item.url })
      .then(() => showToast("链接已复制，请在浏览器中打开", "success"))
      .catch(() => showToast("复制链接失败", "error"));
  };

  return (
    <MobileShell showNav={false}>
      <View className="m-news-detail">
        <View className="m-news-detail-head">
          <View className="m-news-card-tags">
            {item?.is_pinned === 1 && <Text className="m-news-pin">置顶</Text>}
            <Text className="m-news-kind">{item?.kind_name ?? "暴雪资讯"}</Text>
          </View>
          <View className="m-news-detail-title">
            <Text>{item?.title ?? "资讯详情"}</Text>
          </View>
          <View className="m-news-detail-meta">
            <Text>{item?.source_name ?? "魔兽世界国服官网"}</Text>
            <Text>{formatNewsDate(item?.published_at ?? null)}</Text>
          </View>
        </View>

        {error && (
          <View className="form-error m-news-error">
            <Text>{error}</Text>
            <Text className="m-news-retry" onClick={() => void load()}>
              重试
            </Text>
          </View>
        )}

        {loading && !item ? (
          <View className="panel">
            <LoadingBlock text="正在加载资讯正文…" />
          </View>
        ) : item ? (
          <>
            {item.summary && (
              <View className="m-news-detail-summary">
                <Text>{item.summary}</Text>
              </View>
            )}
            {paragraphs.length > 0 ? (
              <View className="m-news-detail-body">
                {paragraphs.map((paragraph, index) => (
                  <View
                    key={`${index}-${paragraph.slice(0, 8)}`}
                    className={`m-news-detail-para ${
                      paragraph.startsWith("· ") ? "is-list" : ""
                    }`}
                  >
                    <Text>{paragraph}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View className="panel">
                <EmptyState
                  title="正文暂未收录"
                  description="可点击下方按钮复制原文链接，在浏览器中查看完整内容。"
                />
              </View>
            )}
            <View className="m-news-detail-foot">
              <Text>
                收录于 {item.fetched_at ? formatDateTime(item.fetched_at) : "—"} · 内容来自{" "}
                {item.source_name}
              </Text>
            </View>
            {item.url && (
              <View className="m-news-detail-actions">
                <View className="btn btn-ghost m-raid-add-btn" onClick={handleCopyUrl}>
                  <Text>复制原文链接</Text>
                </View>
              </View>
            )}
          </>
        ) : null}
      </View>
    </MobileShell>
  );
}

export default function NewsDetailPage() {
  return (
    <RequireAuth>
      <NewsDetailContent />
    </RequireAuth>
  );
}
