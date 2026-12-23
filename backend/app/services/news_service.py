import hashlib
import html
import json
import logging
import re
import statistics
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from functools import lru_cache
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import utc_now
from app.models import AdminAuditLog, GoldPriceHistory, NewsItem
from app.schemas.news import (
    GoldPriceHistoryPoint,
    GoldPriceHistoryResponse,
    NewsDisplayUpdateRequest,
    NewsItemResponse,
    NewsListResponse,
    NewsRefreshResponse,
)

logger = logging.getLogger(__name__)

KIND_NAMES = {1: "暴雪资讯", 2: "金价行情", 3: "装备行情"}

GEAR_SOURCE_URL = "https://gearinsight.cn/wow/titan/gprice"
GEAR_RESERVE_API_URL = "https://gearinsight.cn/api/wow/titan/gprice/reserve"
GEAR_SOURCE_NAME = "GearInsight · 时光服G团物价"
GEAR_DISCLAIMER = "第三方社区上报数据，样本有限，仅供参考，非官方价格。"
GEAR_ICON_BASE_URL = "https://gearinsight.cn/static/icons"
GEAR_ICON_PLACEHOLDER = "inv_misc_questionmark"
GEAR_ICON_FALLBACK_BY_ITEM_ID = {
    272955: "inv_enchant_shardprismaticlarge",
    267339: "inv_enchant_shardprismaticlarge",
    19872: "ability_mount_raptor",
}
GEAR_ICON_NAME_RE = re.compile(r"^[a-z0-9_]{1,80}$")
P7_RAID_KEYWORDS = ("卡拉赞", "格鲁尔", "玛瑟里顿", "karazhan", "gruul", "magtheridon")
P7_RAID_CODES = {"KZ", "KLZ", "KAR", "KARA", "KARAZHAN", "GRU", "GLR", "GRUUL", "MAG", "MAGTHERIDON"}
P7_ARTICLE_URL = "https://mp.weixin.qq.com/s/zhYUvsLYR9FNIPoFn-I-RQ"
P7_ARTICLE_SOURCE = "微信公众号 · 小冷 时光服P7物价排行"
P7_ARTICLE_PUBLISHED_AT = "2026-12-19 19:27"
P7_ARTICLE_DISCLAIMER = (
    "数据整理自微信公众号「小冷」时光服 P7 物价排行（P7 开启约三周），"
    "仅收录极品掉落与坐骑参考价，橙戒因成交波动过大未收录；仅供参考，非官方价格。"
)
P7_ARTICLE_P7_NOTE = (
    "整理自微信公众号「小冷」时光服 P7 物价排行，涵盖卡拉赞、格鲁尔与玛瑟里顿"
    "极品掉落及坐骑参考价；橙装升级类价格未计入，仅供参考，非官方价格。"
)
# 来源文章图片中的 P7 物价排行（按最新参考价从高到低）
P7_ARTICLE_ITEMS: tuple[dict, ...] = (
    {"name": "龙脊奖章", "raid": "GRUUL", "raid_name": "格鲁尔的巢穴", "median": 29000},
    {"name": "传送门碎片", "raid": "KLZ", "raid_name": "卡拉赞", "median": 19000},
    {"name": "埃兰裂片", "raid": "KLZ", "raid_name": "卡拉赞", "median": 17700},
    {"name": "纯净能量之缕", "raid": "KLZ", "raid_name": "卡拉赞", "median": 17500},
    {"name": "湮灭烈火", "raid": "MAG", "raid_name": "玛瑟里顿的巢穴", "median": 16000},
    {"name": "扭曲虚空水晶", "raid": "KLZ", "raid_name": "卡拉赞", "median": 12000},
    {"name": "皇家雷霆", "raid": "KLZ", "raid_name": "卡拉赞", "median": 11000},
    {"name": "贞洁核心", "raid": "KLZ", "raid_name": "卡拉赞", "median": 10500},
    {"name": "玛瑟里顿之眼", "raid": "MAG", "raid_name": "玛瑟里顿的巢穴", "median": 7600},
    {"name": "炽热战马的缰绳", "raid": "KLZ", "raid_name": "卡拉赞", "median": 5100},
    {"name": "博学者之袍", "raid": "KLZ", "raid_name": "卡拉赞", "median": 3600},
    {"name": "地狱巫师之靴", "raid": "KLZ", "raid_name": "卡拉赞", "median": 3200},
    {"name": "迦罗娜的徽记指环", "raid": "KLZ", "raid_name": "卡拉赞", "median": 2600},
    {"name": "深渊巨刃", "raid": "MAG", "raid_name": "玛瑟里顿的巢穴", "median": 1250},
    {"name": "血喉魔剑", "raid": "GRUUL", "raid_name": "格鲁尔的巢穴", "median": 1200},
    {"name": "刀塔作战护腕", "raid": "GRUUL", "raid_name": "格鲁尔的巢穴", "median": 1100},
)
TIME_HISTORY_URL = "https://whysoeasytools.cn/data/game-commercial-index.json"
HISTORY_MARKET_NAMES = {"time": "时光服", "infinite": "无限服"}
GOLD_HISTORY_DISCLAIMER = "第三方市场参考价，样本有限，仅供参考，非暴雪官方汇率。"
WOW_CN_NEWS_URL = "https://wow.blizzard.cn/news/"
COIN_RATE_URL = "https://gw.7881.com/goods-service-api/api/goods/gameCoinRate"
GOODS_LIST_URL = "https://gw.7881.com/goods-service-api/api/goods/list"
TIME_7881_GAME_ID = "G6211"
TIME_7881_GROUP_ID = "G6211P001"
TIME_7881_SERVER_IDS = (
    "G6211P001002",
    "G6211P001003",
    "G6211P001004",
    "G6211P001005",
    "G6211P001006",
    "G6211P001007",
)
INFINITE_7881_GAME_ID = "G6443"
INFINITE_7881_GROUP_ID = "G6443P001"
INFINITE_PAGE_SIZE = 30
INFINITE_PAGE_COUNT = 2
SIGN_PUB_KEY = "5c2c538a3937c6db2d04bce3d03bbe88bl"[::-1]

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/126.0 Safari/537.36"
)


def _local_zone() -> ZoneInfo:
    settings = get_settings()
    try:
        return ZoneInfo(settings.app_timezone)
    except Exception:  # pragma: no cover - 时区异常时回退到 UTC
        return ZoneInfo("UTC")


def _local_today() -> str:
    return datetime.now(_local_zone()).strftime("%Y-%m-%d")


def _local_date_of(value: datetime) -> date:
    if value.tzinfo is None:
        value = value.replace(tzinfo=UTC)
    return value.astimezone(_local_zone()).date()


def _parse_date(value: object) -> date | None:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return date.fromisoformat(value.strip()[:10])
    except ValueError:
        return None


def _format_local_timestamp(timestamp: object) -> str | None:
    if not isinstance(timestamp, (int, float)):
        return None
    return datetime.fromtimestamp(timestamp, _local_zone()).strftime("%Y-%m-%d %H:%M")


def _http_request(
    url: str,
    *,
    data: bytes | None = None,
    headers: dict[str, str] | None = None,
    timeout: int = 20,
) -> str:
    request_headers = {
        "User-Agent": USER_AGENT,
        "Accept": "application/json,text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
    }
    if headers:
        request_headers.update(headers)
    request = urllib.request.Request(url, data=data, headers=request_headers)
    with urllib.request.urlopen(request, timeout=timeout) as response:
        charset = response.headers.get_content_charset() or "utf-8"
        return response.read().decode(charset, errors="replace")


def _clean_text(value: str) -> str:
    text = re.sub(r"<[^>]+>", "", value)
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def _html_to_plain_text(fragment: str) -> str:
    text = re.sub(r"(?is)<(script|style)[^>]*>.*?</\1>", "", fragment)
    text = re.sub(r"(?is)<!--.*?-->", "", text)
    text = re.sub(r"(?i)<br\s*/?>", "\n", text)
    text = re.sub(r"(?i)<li[^>]*>", "· ", text)
    text = re.sub(r"(?i)<hr[^>]*>", "\n", text)
    text = re.sub(
        r"(?i)</(p|div|h[1-6]|blockquote|li|tr|section|figure|ul|ol)>",
        "\n",
        text,
    )
    text = re.sub(r"<[^>]+>", "", text)
    text = html.unescape(text).replace("\xa0", " ")
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned = [line for line in lines if line]
    return "\n\n".join(cleaned)[:12000]


def _fetch_article_content(url: str) -> str | None:
    try:
        page = _http_request(url, timeout=15)
    except Exception as exc:  # noqa: BLE001 - 单篇正文失败不影响资讯列表
        logger.warning("拉取资讯正文失败 %s: %s", url, exc)
        return None
    start = page.find('<div class="detail">')
    if start == -1:
        return None
    content_start = start + len('<div class="detail">')
    end = page.find("\n    </div>", content_start)
    if end == -1:
        end = page.find('<div class="channel-wrap"', content_start)
    if end == -1:
        end = page.find('<div class="copyright-wrap"', content_start)
    if end == -1:
        end = len(page)
    content = _html_to_plain_text(page[content_start:end])
    return content or None


def _parse_price_number(value: object) -> float:
    if isinstance(value, (int, float)):
        return float(value)
    match = re.search(r"\d+(?:\.\d+)?", str(value or ""))
    return float(match.group(0)) if match else 0.0


def _post_coin_rate(server_id: str) -> dict:
    payload = urllib.parse.urlencode(
        {
            "gameId": TIME_7881_GAME_ID,
            "groupId": TIME_7881_GROUP_ID,
            "serverId": server_id,
        }
    ).encode()
    text = _http_request(
        COIN_RATE_URL,
        data=payload,
        headers={
            "Content-Type": "application/x-www-form-urlencoded",
            "Referer": "https://h5.7881.com/",
            "Origin": "https://h5.7881.com",
        },
    )
    data = json.loads(text)
    if data.get("code") != 0:
        raise RuntimeError(data.get("msg") or "7881 金币比例接口返回异常")
    return data


def _post_goods_list(body: dict) -> dict:
    raw = json.dumps(body, separators=(",", ":"), ensure_ascii=False)
    timestamp = str(int(time.time() * 1000))
    pub_key = hashlib.md5((SIGN_PUB_KEY + timestamp).encode()).hexdigest()
    sign = hashlib.md5((pub_key + raw).encode()).hexdigest()
    text = _http_request(
        GOODS_LIST_URL,
        data=raw.encode(),
        headers={
            "Content-Type": "application/json",
            "lb-timestamp": timestamp,
            "lb-sign": sign,
            "Referer": "https://search.7881.com/",
            "Origin": "https://search.7881.com",
        },
    )
    data = json.loads(text)
    if data.get("code") != 0:
        raise RuntimeError(data.get("msg") or "7881 商品列表接口返回异常")
    return data


def _fetch_blizzard_news(limit: int = 24) -> list[dict]:
    page = _http_request(WOW_CN_NEWS_URL)
    items: list[dict] = []
    seen: set[str] = set()
    for match in re.finditer(r'<div class="list-title">(.*?)</div>', page, re.S):
        before = page[max(0, match.start() - 3000) : match.start()]
        links = re.findall(r'<a\s+href="(https://wow\.blizzard\.cn/news/[^"]+)"', before)
        if not links:
            continue
        url = links[-1]
        if url in seen:
            continue
        title = _clean_text(match.group(1))
        if not title:
            continue
        tail = page[match.end() : match.end() + 3000]
        desc_match = re.search(r'<div class="list-desc">(.*?)</div>', tail, re.S)
        date_match = re.search(r'data-time="([^"]+)"', tail)
        summary = _clean_text(desc_match.group(1)) if desc_match else None
        published_at = _parse_news_date(date_match.group(1) if date_match else None, url)
        seen.add(url)
        items.append(
            {
                "external_key": "wowcn:" + hashlib.md5(url.encode()).hexdigest(),
                "title": title[:200],
                "summary": summary,
                "url": url,
                "published_at": published_at,
            }
        )
        if len(items) >= limit:
            break
    if not items:
        raise RuntimeError("未解析到暴雪官网新闻")
    return items


def _parse_news_date(date_text: str | None, url: str) -> datetime | None:
    if date_text:
        match = re.search(r"(\d{4})-(\d{2})-(\d{2})", date_text)
        if match:
            return datetime(int(match.group(1)), int(match.group(2)), int(match.group(3)))
    url_match = re.search(r"/news/(\d{4})(\d{2})(\d{2})/", url)
    if url_match:
        return datetime(
            int(url_match.group(1)),
            int(url_match.group(2)),
            int(url_match.group(3)),
        )
    return None


def _fetch_time_gold() -> dict:
    quotes: list[dict] = []
    errors: list[str] = []
    for server_id in TIME_7881_SERVER_IDS:
        try:
            response = _post_coin_rate(server_id)
        except Exception as exc:  # noqa: BLE001 - 单区服失败时继续汇总其余区服
            errors.append(f"{server_id}: {exc}")
            continue
        for row in response.get("body") or []:
            listing_per_gold = _parse_price_number(row.get("pricePerUnit"))
            deal_per_gold = _parse_price_number(row.get("dealPricePerUnit")) or listing_per_gold
            if listing_per_gold <= 0 and deal_per_gold <= 0:
                continue
            listing_per_10000 = round(listing_per_gold * 10000, 2)
            deal_per_10000 = round(deal_per_gold * 10000, 2)
            quotes.append(
                {
                    "server": row.get("serverName") or server_id,
                    "camp": row.get("camp") or "未知",
                    "price_per_10000": listing_per_10000,
                    "deal_price_per_10000": deal_per_10000,
                    "listing_price_per_10000": listing_per_10000,
                    "gold_per_rmb": (
                        round(10000 / deal_per_10000, 2) if deal_per_10000 > 0 else None
                    ),
                }
            )
    if not quotes:
        detail = "；".join(errors[:3]) if errors else "无有效报价"
        raise RuntimeError(f"7881 时光服金价接口暂不可用：{detail}")

    deal_prices = [item["deal_price_per_10000"] for item in quotes if item["deal_price_per_10000"]]
    listing_prices = [
        item["listing_price_per_10000"]
        for item in quotes
        if item["listing_price_per_10000"]
    ]
    average_price = round(statistics.mean(deal_prices or listing_prices), 2)
    average_listing = round(statistics.mean(listing_prices), 2) if listing_prices else None
    average_gold_per_rmb = round(10000 / average_price, 2) if average_price > 0 else 0
    today = _local_today()
    listing_diff = None
    if average_listing and average_listing > 0:
        listing_diff = round((average_price - average_listing) / average_listing * 100, 2)
    return {
        "market": "time",
        "market_name": "时光服",
        "unit": "元/万金",
        "price_basis": "近期成交价",
        "average_price": average_price,
        "average_listing_price": average_listing,
        "listing_diff_percent": listing_diff,
        "average_gold_per_rmb": average_gold_per_rmb,
        "sample_count": len(quotes),
        "updated_date": today,
        "source": "7881 金币比例接口",
        "quotes": quotes,
        "partial_errors": errors,
    }


def _fetch_infinite_gold() -> dict:
    rows: list[dict] = []
    seen: set[str] = set()
    for page in range(1, INFINITE_PAGE_COUNT + 1):
        response = _post_goods_list(
            {
                "marketRequestSource": "search",
                "sellerType": "C",
                "gameId": INFINITE_7881_GAME_ID,
                "gtid": "100001",
                "groupId": INFINITE_7881_GROUP_ID,
                "tradePlace": "0",
                "extendAttrList": [],
                "pageNum": page,
                "pageSize": INFINITE_PAGE_SIZE,
            }
        )
        results = (response.get("body") or {}).get("results") or []
        if not results:
            break
        for row in results:
            goods_id = str(row.get("goodsId") or "")
            if goods_id and goods_id in seen:
                continue
            if goods_id:
                seen.add(goods_id)
            rows.append(row)

    def median_price(selected: list[dict]) -> float | None:
        prices = []
        for row in selected:
            unit_price = _parse_price_number(row.get("priceOfUnit"))
            if unit_price > 0:
                prices.append(unit_price)
        if not prices:
            return None
        return statistics.median(prices)

    overall_median = median_price(rows)
    if overall_median is None:
        raise RuntimeError("7881 无限服暂无有效公开挂牌")

    valid_count = sum(1 for row in rows if _parse_price_number(row.get("priceOfUnit")) > 0)
    quotes: list[dict] = []
    camp_medians: dict[str, float] = {}
    for camp in ("联盟", "部落"):
        selected = [row for row in rows if row.get("camp") == camp]
        camp_median = median_price(selected)
        if camp_median is None:
            continue
        camp_medians[camp] = camp_median
        price_per_10000 = round(camp_median * 10000, 2)
        quotes.append(
            {
                "server": "无限国服",
                "camp": camp,
                "price_per_10000": price_per_10000,
                "deal_price_per_10000": None,
                "listing_price_per_10000": price_per_10000,
                "gold_per_rmb": round(1 / camp_median, 4),
            }
        )
    overall_per_10000 = round(overall_median * 10000, 2)
    quotes.insert(
        0,
        {
            "server": "无限国服",
            "camp": "综合",
            "price_per_10000": overall_per_10000,
            "deal_price_per_10000": None,
            "listing_price_per_10000": overall_per_10000,
            "gold_per_rmb": round(1 / overall_median, 4),
        },
    )
    average_gold_per_rmb = round(1 / overall_median, 4)
    return {
        "market": "infinite",
        "market_name": "无限服",
        "unit": "元/万金",
        "price_basis": "公开挂牌中位价",
        "average_price": overall_per_10000,
        "average_listing_price": overall_per_10000,
        "listing_diff_percent": None,
        "average_gold_per_rmb": average_gold_per_rmb,
        "sample_count": valid_count,
        "updated_date": _local_today(),
        "source": "7881 公开挂牌",
        "quotes": quotes,
    }


def _store_gold_history(db: Session, payload: dict, now: datetime) -> None:
    market = str(payload.get("market") or "").strip()
    if market not in HISTORY_MARKET_NAMES:
        return
    price = float(payload.get("average_price") or 0)
    gold_per_rmb = float(payload.get("average_gold_per_rmb") or 0)
    if price <= 0 or gold_per_rmb <= 0:
        return
    price_date = _parse_date(payload.get("updated_date")) or _local_date_of(now)
    sample_count = int(payload.get("sample_count") or 0)
    source_name = str(payload.get("source") or "7881")[:100]
    detail = {
        "price_basis": payload.get("price_basis"),
        "listing_diff_percent": payload.get("listing_diff_percent"),
        "quotes": payload.get("quotes") or [],
    }
    row = db.execute(
        select(GoldPriceHistory).where(
            GoldPriceHistory.market == market,
            GoldPriceHistory.price_date == price_date,
        )
    ).scalar_one_or_none()
    if row is None:
        db.add(
            GoldPriceHistory(
                market=market,
                price_date=price_date,
                price=Decimal(str(round(price, 2))),
                gold_per_rmb=Decimal(str(round(gold_per_rmb, 4))),
                sample_count=sample_count,
                source_name=source_name,
                source_updated_at=now,
                captured_at=now,
                detail=detail,
                created_at=now,
                updated_at=now,
            )
        )
        return
    row.price = Decimal(str(round(price, 2)))
    row.gold_per_rmb = Decimal(str(round(gold_per_rmb, 4)))
    row.sample_count = sample_count
    row.source_name = source_name
    row.source_updated_at = now
    row.captured_at = now
    row.detail = detail
    row.updated_at = now


def _fetch_time_history_rows(now: datetime, days: int = 30) -> list[dict]:
    text = _http_request(
        TIME_HISTORY_URL,
        headers={
            "Accept": "application/json",
            "Referer": "https://whysoeasytools.cn/wow-game-market-index.html",
            "Origin": "https://whysoeasytools.cn",
        },
        timeout=25,
    )
    data = json.loads(text)
    wow = data.get("worldOfWarcraft") or {}
    history = wow.get("history") or []
    if not isinstance(history, list):
        return []
    today = _local_date_of(now)
    cutoff = today - timedelta(days=days - 1)
    source_updated_at = None
    source_date = _parse_date(wow.get("sourceUpdatedAt"))
    if source_date is not None:
        source_updated_at = datetime(source_date.year, source_date.month, source_date.day)
    rows: list[dict] = []
    for entry in history:
        if not isinstance(entry, dict):
            continue
        entry_date = _parse_date(entry.get("date"))
        if entry_date is None or entry_date < cutoff or entry_date >= today:
            continue
        try:
            average_price = float(entry.get("averagePrice") or 0)
        except (TypeError, ValueError):
            continue
        if average_price <= 0:
            continue
        values = entry.get("values") if isinstance(entry.get("values"), dict) else {}
        rows.append(
            {
                "date": entry_date,
                "price": round(average_price, 2),
                "gold_per_rmb": round(10000 / average_price, 4),
                "sample_count": len(values),
                "source_name": "whysoeasytools · 7881历史汇总",
                "source_updated_at": source_updated_at,
                "detail": {
                    "values": values,
                    "sourceKey": entry.get("sourceKey"),
                    "priceBasis": entry.get("priceBasis"),
                    "historySource": "whysoeasytools",
                },
            }
        )
    return rows


def _backfill_time_gold_history(db: Session, now: datetime, days: int = 30) -> dict:
    rows = _fetch_time_history_rows(now, days=days)
    added = 0
    updated = 0
    existing = {
        row.price_date: row
        for row in db.execute(
            select(GoldPriceHistory).where(GoldPriceHistory.market == "time")
        ).scalars()
    }
    for entry in rows:
        price_date = entry["date"]
        row = existing.get(price_date)
        if row is None:
            db.add(
                GoldPriceHistory(
                    market="time",
                    price_date=price_date,
                    price=Decimal(str(entry["price"])),
                    gold_per_rmb=Decimal(str(entry["gold_per_rmb"])),
                    sample_count=entry["sample_count"],
                    source_name=entry["source_name"],
                    source_updated_at=entry["source_updated_at"],
                    captured_at=now,
                    detail=entry["detail"],
                    created_at=now,
                    updated_at=now,
                )
            )
            added += 1
            continue
        row.price = Decimal(str(entry["price"]))
        row.gold_per_rmb = Decimal(str(entry["gold_per_rmb"]))
        row.sample_count = entry["sample_count"]
        row.source_name = entry["source_name"]
        row.source_updated_at = entry["source_updated_at"]
        row.detail = entry["detail"]
        row.updated_at = now
        updated += 1
    return {"fetched": len(rows), "added": added, "updated": updated}


def get_gold_history(
    db: Session,
    market: str = "time",
    days: int = 30,
) -> GoldPriceHistoryResponse:
    market_key = (market or "time").strip().lower()
    if market_key not in HISTORY_MARKET_NAMES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="金价市场参数仅支持 time 或 infinite",
        )
    days = max(7, min(90, int(days or 30)))
    end_date = _parse_date(_local_today()) or date.today()
    start_date = end_date - timedelta(days=days - 1)
    rows = (
        db.execute(
            select(GoldPriceHistory)
            .where(
                GoldPriceHistory.market == market_key,
                GoldPriceHistory.price_date >= start_date,
                GoldPriceHistory.price_date <= end_date,
            )
            .order_by(GoldPriceHistory.price_date.asc())
        )
        .scalars()
        .all()
    )
    points = [
        GoldPriceHistoryPoint(
            date=row.price_date.isoformat(),
            price=float(row.price),
            gold_per_rmb=float(row.gold_per_rmb),
            sample_count=row.sample_count,
            source=row.source_name,
            source_updated_at=row.source_updated_at,
        )
        for row in rows
    ]
    updated_at = max((row.captured_at for row in rows), default=None)
    if market_key == "time":
        note = (
            "近30天历史数据来自第三方公开汇总，仅包含来源实际提供的日期，缺失日期不补值；"
            "自首次采集起每天刷新会自动保存当日最新金价。"
        )
    else:
        note = "无限服暂无公开历史行情接口，走势从首次采集日起累计；每天刷新会自动保存当日最新金价。"
    return GoldPriceHistoryResponse(
        market=market_key,
        market_name=HISTORY_MARKET_NAMES[market_key],
        unit="元/万金",
        days=days,
        updated_at=updated_at,
        latest=points[-1] if points else None,
        points=points,
        note=note,
        disclaimer=GOLD_HISTORY_DISCLAIMER,
    )


def _resolve_gear_icon(item_id: int, raw_icon: object) -> str:
    icon = str(raw_icon or "").strip().lower().replace(" ", "_")
    if GEAR_ICON_NAME_RE.fullmatch(icon):
        return icon
    return GEAR_ICON_FALLBACK_BY_ITEM_ID.get(item_id, GEAR_ICON_PLACEHOLDER)


@lru_cache(maxsize=256)
def get_gear_icon(icon: str) -> bytes:
    key = (icon or "").strip().lower()
    if not GEAR_ICON_NAME_RE.fullmatch(key):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="装备图标不存在")
    url = f"{GEAR_ICON_BASE_URL}/{key}.jpg"
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
            "Referer": GEAR_SOURCE_URL,
        },
    )
    try:
        with urllib.request.urlopen(request, timeout=15) as response:
            data = response.read()
    except Exception as exc:  # noqa: BLE001
        logger.warning("获取装备图标失败 %s: %s", key, exc)
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="装备图标不存在") from exc
    if not data:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="装备图标不存在")
    return data


def _is_p7_gear_row(row: dict) -> bool:
    fb = str(row.get("fb") or "").strip()
    fb_cn = str(row.get("fbCn") or "").strip()
    text = f"{fb} {fb_cn}".lower()
    if any(keyword in text for keyword in P7_RAID_KEYWORDS):
        return True
    return fb.upper() in P7_RAID_CODES


def _article_p7_items() -> list[dict]:
    items: list[dict] = []
    for index, raw in enumerate(sorted(P7_ARTICLE_ITEMS, key=lambda x: -int(x["median"]))):
        items.append(
            {
                "item_id": 970001 + index,
                "name": raw["name"],
                "icon": None,
                "icon_url": None,
                "raid": raw["raid"],
                "raid_name": raw["raid_name"],
                "difficulty": "",
                "quality": "epic",
                "bid": None,
                "median": raw["median"],
                "p75": None,
                "n_raids": 0,
                "is_p7": True,
                "rank": index + 1,
            }
        )
    return items


def _fetch_titan_gear() -> dict:
    data: dict = {}
    rows: list = []
    fetch_error: Exception | None = None
    try:
        query = urllib.parse.urlencode({"server": "", "faction": "all"})
        text = _http_request(
            f"{GEAR_RESERVE_API_URL}?{query}",
            headers={
                "Accept": "application/json",
                "Referer": GEAR_SOURCE_URL,
                "Origin": "https://gearinsight.cn",
                "X-GI-Identity": "web:chronobook",
            },
        )
        parsed = json.loads(text)
        if not parsed.get("ok"):
            raise RuntimeError(parsed.get("error") or "GearInsight 装备物价接口返回异常")
        data = parsed
        rows = data.get("rows") or []
    except Exception as exc:  # noqa: BLE001 - 接口异常时回退到社区物价排行
        fetch_error = exc
        logger.warning("GearInsight 装备物价拉取失败，尝试使用社区物价排行: %s", exc)

    items: list[dict] = []
    p7_rows = 0
    p7_raids: set[str] = set()
    p7_items: list[dict] = []
    for row in rows:
        is_p7 = _is_p7_gear_row(row)
        if is_p7:
            p7_rows += 1
            raid_label = str(row.get("fbCn") or row.get("fb") or "").strip()
            if raid_label:
                p7_raids.add(raid_label)
        if row.get("median") is None:
            continue
        item_id = int(row.get("itemId") or 0)
        icon = _resolve_gear_icon(item_id, row.get("icon"))
        item = {
            "item_id": item_id,
            "name": str(row.get("name") or "未知装备"),
            "icon": icon,
            "icon_url": f"/news/gear-icon/{icon}",
            "raid": str(row.get("fb") or ""),
            "raid_name": str(row.get("fbCn") or row.get("fb") or ""),
            "difficulty": str(row.get("diff") or ""),
            "quality": str(row.get("quality") or "epic"),
            "bid": row.get("bid"),
            "median": row.get("median"),
            "p75": row.get("p75"),
            "n_raids": int(row.get("nRaids") or 0),
            "is_p7": is_p7,
        }
        items.append(item)
        if is_p7:
            p7_items.append(item)

    article_mode = False
    if not p7_items:
        article_items = _article_p7_items()
        if article_items:
            article_mode = True
            p7_items = article_items
            items = list(article_items)
            p7_rows = len(article_items)
            p7_raids = {item["raid_name"] for item in article_items}
    if not items:
        if fetch_error is not None:
            raise RuntimeError(f"GearInsight 暂无公开装备参考价：{fetch_error}")
        raise RuntimeError("GearInsight 暂无公开装备参考价")

    if article_mode:
        return {
            "category": "titan_gear",
            "data_mode": "article_ranking",
            "source": P7_ARTICLE_SOURCE,
            "source_url": P7_ARTICLE_URL,
            "price_basis": "G团最新参考价（社区物价排行）",
            "source_updated_at": P7_ARTICLE_PUBLISHED_AT,
            "history_days": 0,
            "servers": data.get("servers") or [],
            "sample_total": len(p7_items),
            "locked_count": 0,
            "preview_count": len(p7_items),
            "disclaimer": P7_ARTICLE_DISCLAIMER,
            "p7": {
                "status": "ready",
                "detected": True,
                "available": True,
                "sample_total": len(p7_items),
                "priced_count": len(p7_items),
                "raids": sorted(p7_raids),
                "note": P7_ARTICLE_P7_NOTE,
            },
            "items": items,
        }

    if p7_items:
        p7_status = "ready"
        p7_note = (
            "P7 阶段（卡拉赞 / 格鲁尔 / 玛瑟里顿）已检测到 G 团成交样本，"
            "当前优先展示 P7 阶段公开参考价。"
        )
    elif p7_rows > 0:
        p7_status = "pending"
        p7_note = (
            "P7 阶段已检测到 G 团数据，但样本不足或未达到公开出价门槛，"
            "暂无可展示价格；以下展示历史阶段公开预览样本。"
        )
    else:
        p7_status = "empty"
        p7_note = (
            "P7 阶段（卡拉赞 / 格鲁尔 / 玛瑟里顿）暂未检测到公开 G 团成交样本，"
            "以下展示历史阶段公开预览样本。"
        )
    return {
        "category": "titan_gear",
        "data_mode": "gearinsight",
        "source": "GearInsight 时光服 G团物价",
        "source_url": GEAR_SOURCE_URL,
        "price_basis": "G团成交中位数（公开预览）",
        "source_updated_at": _format_local_timestamp(data.get("updatedAt")),
        "history_days": int(data.get("historyDays") or 0),
        "servers": data.get("servers") or [],
        "sample_total": len(rows),
        "locked_count": int(data.get("locked") or 0),
        "preview_count": len(items),
        "disclaimer": GEAR_DISCLAIMER,
        "p7": {
            "status": p7_status,
            "detected": p7_rows > 0,
            "available": bool(p7_items),
            "sample_total": p7_rows,
            "priced_count": len(p7_items),
            "raids": sorted(p7_raids),
            "note": p7_note,
        },
        "items": items,
    }


def _build_response(item: NewsItem, include_content: bool = False) -> NewsItemResponse:
    return NewsItemResponse(
        id=item.id,
        kind=item.kind,
        kind_name=KIND_NAMES.get(item.kind, "资讯"),
        title=item.title,
        summary=item.summary,
        content=item.content if include_content else None,
        url=item.url,
        source_name=item.source_name,
        payload=item.payload,
        published_at=item.published_at,
        fetched_at=item.fetched_at,
        is_pinned=item.is_pinned,
        is_banner=item.is_banner,
        created_at=item.created_at,
        updated_at=item.updated_at,
    )


def _ordered_query():
    return select(NewsItem).order_by(
        NewsItem.is_pinned.desc(),
        NewsItem.published_at.desc(),
        NewsItem.id.desc(),
    )


def _last_refreshed_at(db: Session) -> datetime | None:
    return db.execute(select(func.max(NewsItem.fetched_at))).scalar_one_or_none()


def list_news(db: Session) -> NewsListResponse:
    items = db.execute(_ordered_query()).scalars().all()
    return NewsListResponse(
        items=[_build_response(item) for item in items],
        last_refreshed_at=_last_refreshed_at(db),
    )


def list_banners(db: Session) -> list[NewsItemResponse]:
    stmt = _ordered_query().where(NewsItem.is_banner == 1)
    items = db.execute(stmt).scalars().all()
    return [_build_response(item) for item in items]


def get_news(db: Session, news_id: int) -> NewsItemResponse:
    item = db.get(NewsItem, news_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="资讯不存在",
        )
    return _build_response(item, include_content=True)


def _upsert_item(
    db: Session,
    *,
    external_key: str,
    kind: int,
    title: str,
    summary: str | None,
    url: str | None,
    source_name: str,
    payload: dict | None,
    published_at: datetime | None,
    now: datetime,
    content: str | None = None,
) -> bool:
    item = db.execute(
        select(NewsItem).where(NewsItem.external_key == external_key)
    ).scalar_one_or_none()
    if item is None:
        item = NewsItem(
            external_key=external_key,
            kind=kind,
            title=title,
            summary=summary,
            content=content,
            url=url,
            source_name=source_name,
            payload=payload,
            published_at=published_at,
            fetched_at=now,
            is_pinned=0,
            is_banner=0,
            created_at=now,
            updated_at=now,
        )
        db.add(item)
        return True
    item.kind = kind
    item.title = title
    item.summary = summary
    if content:
        item.content = content
    item.url = url
    item.source_name = source_name
    item.payload = payload
    item.published_at = published_at
    item.fetched_at = now
    item.updated_at = now
    return False


def refresh_news(db: Session, admin_id: int, ip: str | None = None) -> NewsRefreshResponse:
    now = utc_now()
    errors: list[str] = []
    added = 0
    updated = 0

    try:
        news_entries = _fetch_blizzard_news()
    except Exception as exc:  # noqa: BLE001 - 单个来源失败不影响其它来源
        logger.warning("拉取暴雪资讯失败: %s", exc)
        errors.append(f"暴雪资讯拉取失败：{exc}")
        news_entries = []

    for entry in news_entries:
        existing = db.execute(
            select(NewsItem).where(NewsItem.external_key == entry["external_key"])
        ).scalar_one_or_none()
        content = existing.content if existing is not None and existing.content else None
        if not content:
            content = _fetch_article_content(entry["url"])
        created = _upsert_item(
            db,
            external_key=entry["external_key"],
            kind=1,
            title=entry["title"],
            summary=entry["summary"],
            url=entry["url"],
            source_name="魔兽世界国服官网",
            payload=None,
            published_at=entry["published_at"],
            now=now,
            content=content,
        )
        if created:
            added += 1
        else:
            updated += 1

    try:
        history_stats = _backfill_time_gold_history(db, now, days=30)
        logger.info("时光服历史金价补齐: %s", history_stats)
    except Exception as exc:  # noqa: BLE001 - 历史补齐失败不影响最新金价
        logger.warning("补齐时光服历史金价失败: %s", exc)

    gold_sources = (
        ("time", "时光服", _fetch_time_gold, "https://h5.7881.com/pages/list/index?gameId=G6211"),
        (
            "infinite",
            "无限服",
            _fetch_infinite_gold,
            "https://h5.7881.com/pages/list/index?gameId=G6443",
        ),
    )
    for market_key, market_name, fetcher, source_url in gold_sources:
        try:
            gold_payload = fetcher()
        except Exception as exc:  # noqa: BLE001
            logger.warning("拉取%s金价失败: %s", market_name, exc)
            errors.append(f"{market_name}金价拉取失败：{exc}")
            continue
        gold_payload["updated_at"] = now.isoformat()
        try:
            _store_gold_history(db, gold_payload, now)
        except Exception as exc:  # noqa: BLE001 - 历史表异常不阻断最新金价展示
            logger.warning("保存%s金价历史失败: %s", market_name, exc)
        average_price = gold_payload["average_price"]
        average_gold = gold_payload["average_gold_per_rmb"]
        title = f"{market_name}金价 ¥{average_price:.2f} / 万金"
        summary = (
            f"覆盖 {gold_payload['sample_count']} 个报价样本，"
            f"{gold_payload['price_basis']} ¥{average_price:.2f}/万金"
            f"（1 元 ≈ {average_gold:g} 金）；来源：{gold_payload['source']}。"
        )
        created = _upsert_item(
            db,
            external_key=f"gold:{market_key}",
            kind=2,
            title=title[:200],
            summary=summary,
            url=source_url,
            source_name=f"7881 · {market_name}",
            payload=gold_payload,
            published_at=now,
            now=now,
        )
        if created:
            added += 1
        else:
            updated += 1

    try:
        gear_payload = _fetch_titan_gear()
    except Exception as exc:  # noqa: BLE001
        logger.warning("拉取装备参考价失败: %s", exc)
        errors.append(f"装备参考价拉取失败：{exc}")
    else:
        gear_items = gear_payload["items"]
        p7_info = gear_payload.get("p7") or {}
        p7_items = [item for item in gear_items if item.get("is_p7")]
        if p7_items:
            top_item = p7_items[0]
            top_text = "、".join(
                f"{item['name']} {int(item['median'])} 金" for item in p7_items[:3]
            )
            gear_title = (
                f"时光服P7装备参考价：{top_item['name']} {int(top_item['median'])} 金"
            )
            if gear_payload.get("data_mode") == "article_ranking":
                gear_summary = (
                    f"整理自微信公众号「小冷」时光服P7物价排行：{top_text}等"
                    f"{len(p7_items)}件装备参考价；仅供参考，非官方价格。"
                )
            else:
                gear_summary = (
                    f"P7阶段G团成交中位价（公开预览）：{top_text}；"
                    f"第三方社区上报数据，仅供参考，非官方价格。"
                )
        elif p7_info.get("status") == "pending":
            gear_title = "时光服P7装备参考价：样本积累中"
            gear_summary = (
                "P7阶段已检测到G团数据，但样本不足暂未达到公开出价门槛；"
                "当前展示历史阶段公开预览样本，仅供参考，非官方价格。"
            )
        else:
            top_text = "、".join(
                f"{item['name']} {int(item['median'])} 金" for item in gear_items[:3]
            )
            gear_title = "时光服P7装备参考价：暂无公开成交样本"
            gear_summary = (
                f"P7阶段（卡拉赞/格鲁尔/玛瑟里顿）暂未检测到公开G团成交样本；"
                f"历史阶段公开预览：{top_text}；仅供参考，非官方价格。"
            )
        created = _upsert_item(
            db,
            external_key="gear:titan_gprice",
            kind=3,
            title=gear_title[:200],
            summary=gear_summary,
            url=gear_payload.get("source_url") or GEAR_SOURCE_URL,
            source_name=str(gear_payload.get("source") or GEAR_SOURCE_NAME)[:64],
            payload=gear_payload,
            published_at=now,
            now=now,
        )
        if created:
            added += 1
        else:
            updated += 1

    db.add(
        AdminAuditLog(
            operator_user_id=admin_id,
            action="news.refresh",
            target_type="news",
            result=1,
            detail_json={"added": added, "updated": updated, "errors": errors},
            ip=ip,
        )
    )
    db.commit()

    result = list_news(db)
    if errors and added + updated == 0:
        message = "拉取失败：" + "；".join(errors)
    else:
        message = f"拉取完成，新增 {added} 条，更新 {updated} 条"
        if errors:
            message += "（部分来源失败：" + "；".join(errors) + "）"
    return NewsRefreshResponse(
        items=result.items,
        last_refreshed_at=result.last_refreshed_at,
        added=added,
        updated=updated,
        errors=errors,
        message=message,
    )


def update_display(
    db: Session,
    news_id: int,
    payload: NewsDisplayUpdateRequest,
    admin_id: int,
    ip: str | None = None,
) -> NewsItemResponse:
    item = db.get(NewsItem, news_id)
    if item is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="资讯不存在",
        )
    data = {
        key: value
        for key, value in payload.model_dump(exclude_unset=True).items()
        if value is not None
    }
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="请至少提供一个展示配置字段",
        )
    for key, value in data.items():
        setattr(item, key, value)
    now = utc_now()
    item.updated_at = now
    db.add(
        AdminAuditLog(
            operator_user_id=admin_id,
            action="news.display.update",
            target_type="news_item",
            target_id=item.id,
            result=1,
            detail_json=data,
            ip=ip,
        )
    )
    db.commit()
    db.refresh(item)
    return _build_response(item)
