import hashlib
import json
import re
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from typing import Any

from fastapi import HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import Category, GameCharacter, GameClass, LedgerTransaction, RaidInstance, User
from app.schemas.plugin_import import (
    PluginCharacterPreview,
    PluginImportCommitResponse,
    PluginImportErrorItem,
    PluginImportPreview,
    PluginImportRequest,
    PluginRecordPreview,
)

MAX_PAYLOAD_BYTES = 5 * 1024 * 1024
MAX_RECORDS = 20_000
MAX_CHARACTERS_PER_USER = 30
MAX_AMOUNT_COPPER = 99_999_999_999
MIN_OCCURRED_AT = datetime(2004, 1, 1)
SOURCE_PLUGIN = 2
SCHEMA_VERSION = 1

CHARACTER_NAME_PATTERN = re.compile(r"^[\u4e00-\u9fffA-Za-z0-9]{2,20}$")

TYPE_NAMES = {1: "收入", 2: "支出"}
FALLBACK_CATEGORY_NAMES = {1: "其他收入", 2: "其他支出"}

FACTION_MAP = {
    1: 1,
    2: 2,
    "1": 1,
    "2": 2,
    "联盟": 1,
    "部落": 2,
    "alliance": 1,
    "horde": 2,
}

CLASS_NAME_MAP = {
    "战士": "战士",
    "warrior": "战士",
    "圣骑士": "圣骑士",
    "paladin": "圣骑士",
    "猎人": "猎人",
    "hunter": "猎人",
    "潜行者": "潜行者",
    "盗贼": "潜行者",
    "rogue": "潜行者",
    "牧师": "牧师",
    "priest": "牧师",
    "死亡骑士": "死亡骑士",
    "death knight": "死亡骑士",
    "deathknight": "死亡骑士",
    "dk": "死亡骑士",
    "萨满祭司": "萨满祭司",
    "萨满": "萨满祭司",
    "shaman": "萨满祭司",
    "法师": "法师",
    "mage": "法师",
    "术士": "术士",
    "warlock": "术士",
    "德鲁伊": "德鲁伊",
    "druid": "德鲁伊",
}


def _file_error(message: str) -> HTTPException:
    return HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=message)


def _normalize_faction(value: Any) -> int | None:
    if isinstance(value, bool):
        return None
    if isinstance(value, int):
        return FACTION_MAP.get(value)
    if isinstance(value, str):
        return FACTION_MAP.get(value.strip().lower())
    return None


def _normalize_class_name(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    text = value.strip()
    if not text:
        return None
    return CLASS_NAME_MAP.get(text.lower(), text if len(text) <= 32 else None)


def _parse_datetime(value: Any) -> datetime:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("发生时间格式错误")
    text = value.strip()
    if text.endswith(("Z", "z")):
        text = text[:-1] + "+00:00"
    try:
        parsed = datetime.fromisoformat(text)
    except ValueError as exc:
        raise ValueError("发生时间格式错误") from exc
    if parsed.tzinfo is not None:
        parsed = parsed.astimezone(UTC).replace(tzinfo=None)
    parsed = parsed.replace(microsecond=0)
    if parsed > utc_now() + timedelta(minutes=5):
        raise ValueError("发生时间不得晚于当前时间 5 分钟")
    if parsed < MIN_OCCURRED_AT:
        raise ValueError("发生时间不得早于 2004-01-01")
    return parsed


def _parse_record_type(value: Any) -> int:
    if isinstance(value, bool):
        raise ValueError("类型须为 income 或 expense")
    if isinstance(value, int) and value in (1, 2):
        return value
    if isinstance(value, str):
        text = value.strip().lower()
        if text == "income":
            return 1
        if text == "expense":
            return 2
    raise ValueError("类型须为 income 或 expense")


def _parse_amount(value: Any) -> int:
    if isinstance(value, bool) or not isinstance(value, int):
        raise ValueError("金额必须为大于 0 的整数（单位：铜）")
    if value < 1:
        raise ValueError("金额必须大于 0")
    if value > MAX_AMOUNT_COPPER:
        raise ValueError("金额不得超过 9999999 金 99 银 99 铜")
    return value


def _parse_external_id(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("externalId 必须为字符串")
    text = value.strip()
    if not text:
        return None
    if len(text) > 64:
        raise ValueError("externalId 长度不能超过 64 个字符")
    return text


def _parse_note(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("备注格式不正确")
    text = value.strip()
    if not text:
        return None
    if len(text) > 200:
        raise ValueError("备注长度不能超过 200 个字符")
    return text


def _parse_category_name(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("分类名称格式不正确")
    text = value.strip()
    if not text:
        return None
    if len(text) > 32:
        raise ValueError("分类名称长度不能超过 32 个字符")
    return text


def _parse_raid_name(value: Any) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("副本名称格式不正确")
    text = value.strip()
    if not text:
        return None
    if len(text) > 64:
        raise ValueError("副本名称长度不能超过 64 个字符")
    return text


def _parse_level(value: Any) -> int | None:
    if isinstance(value, bool) or not isinstance(value, int):
        return None
    if 1 <= value <= 80:
        return value
    return None


def _build_fingerprint(
    tx_type: int,
    amount_copper: int,
    occurred_at: datetime,
    character_name: str,
    character_server: str,
    note: str | None,
) -> str:
    raw = "|".join(
        [
            str(tx_type),
            str(amount_copper),
            occurred_at.strftime("%Y-%m-%dT%H:%M:%S"),
            f"{character_name.lower()}@{character_server.lower()}",
            note or "",
        ]
    )
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def _chunks(values: list[str], size: int = 500) -> list[list[str]]:
    return [values[index : index + size] for index in range(0, len(values), size)]


@dataclass
class _ParsedCharacter:
    source_key: str
    name: str
    server: str
    faction: int | None
    faction_name: str | None
    class_name: str | None
    level: int | None


@dataclass
class _CharacterPlan:
    parsed: _ParsedCharacter
    matched_character: GameCharacter | None = None
    matched_by_name: bool = False
    match_type: str = "cannot_create"
    message: str | None = None


@dataclass
class _RecordPlan:
    index: int
    char_key: str
    character_name: str
    character_server: str
    external_id: str | None = None
    fingerprint: str | None = None
    type: int = 0
    amount_copper: int = 0
    category_id: int | None = None
    category_name: str | None = None
    mapped_category_name: str | None = None
    category_fallback: bool = False
    occurred_at: datetime | None = None
    raid_instance_id: int | None = None
    raid_instance_name: str | None = None
    mapped_raid_instance_name: str | None = None
    note: str | None = None
    item_name: str | None = None
    status: str = "error"
    message: str | None = None
    warning: str | None = None


@dataclass
class _ImportPlan:
    exported_at: str | None
    characters: list[_CharacterPlan] = field(default_factory=list)
    records: list[_RecordPlan] = field(default_factory=list)


EXPORT_PREFIX = "CBENC1:"
EXPORT_KEY = b"ChronoBook-Offline-Export-Key-2026-v1"


def _rc4_bytes(data: bytes, key: bytes) -> bytes:
    s = list(range(256))
    j = 0
    key_len = len(key)
    for i in range(256):
        j = (j + s[i] + key[i % key_len]) % 256
        s[i], s[j] = s[j], s[i]
    out = bytearray(len(data))
    i = 0
    j = 0
    for index, byte in enumerate(data):
        i = (i + 1) % 256
        j = (j + s[i]) % 256
        s[i], s[j] = s[j], s[i]
        out[index] = byte ^ s[(s[i] + s[j]) % 256]
    return bytes(out)


def _decrypt_export_text(raw_text: str) -> str:
    text = raw_text.strip()
    if not text.startswith(EXPORT_PREFIX):
        return raw_text
    hex_text = text[len(EXPORT_PREFIX):].strip()
    try:
        encrypted = bytes.fromhex(hex_text)
    except ValueError as exc:
        raise _file_error("加密导出文件已损坏，请重新从插件导出后再上传") from exc
    try:
        return _rc4_bytes(encrypted, EXPORT_KEY).decode("utf-8")
    except UnicodeDecodeError as exc:
        raise _file_error("加密导出文件解密失败，请确认文件来自最新版插件且内容完整") from exc


def _load_payload_document(payload: Any) -> dict:
    if isinstance(payload, str):
        if len(payload.encode("utf-8")) > MAX_PAYLOAD_BYTES * 3:
            raise _file_error("插件数据不能超过 5 MB")
        raw_text = _decrypt_export_text(payload)
        if len(raw_text.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise _file_error("插件数据不能超过 5 MB")
        try:
            document = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            raise _file_error("JSON 格式错误，请检查插件导出内容是否完整") from exc
    elif isinstance(payload, dict):
        try:
            raw_text = json.dumps(payload, ensure_ascii=False)
        except (TypeError, ValueError) as exc:
            raise _file_error("插件数据格式不正确") from exc
        if len(raw_text.encode("utf-8")) > MAX_PAYLOAD_BYTES:
            raise _file_error("插件数据不能超过 5 MB")
        document = payload
    else:
        raise _file_error("插件数据格式不正确")

    if not isinstance(document, dict):
        raise _file_error("插件数据顶层必须为 JSON 对象")

    schema_version = document.get("schemaVersion")
    if isinstance(schema_version, bool) or schema_version != SCHEMA_VERSION:
        raise _file_error("不支持的 schemaVersion，当前仅支持 1")
    mode = document.get("mode")
    if mode != "personal":
        raise _file_error("仅支持 personal 模式的个人插件数据")
    return document


def _extract_entries(document: dict) -> list[tuple[dict, list]]:
    if "characters" in document:
        characters = document.get("characters")
        if not isinstance(characters, list) or not characters:
            raise _file_error("characters 必须为非空数组")
        entries: list[tuple[dict, list]] = []
        for item in characters:
            if not isinstance(item, dict) or not isinstance(item.get("character"), dict):
                raise _file_error("characters 中的角色数据结构不正确")
            records = item.get("records", [])
            if records is None:
                records = []
            if not isinstance(records, list):
                raise _file_error("records 必须为数组")
            entries.append((item["character"], records))
        return entries

    character = document.get("character")
    if not isinstance(character, dict):
        raise _file_error("缺少角色信息")
    records = document.get("records", [])
    if records is None:
        records = []
    if not isinstance(records, list):
        raise _file_error("records 必须为数组")
    return [(character, records)]


def _normalize_character(raw: dict) -> _ParsedCharacter:
    name = raw.get("name")
    name = name.strip() if isinstance(name, str) else ""
    server = raw.get("server")
    server = server.strip() if isinstance(server, str) else ""
    faction = _normalize_faction(raw.get("faction"))
    faction_name = {1: "联盟", 2: "部落"}.get(faction) if faction is not None else None
    class_name = _normalize_class_name(raw.get("class") or raw.get("className"))

    return _ParsedCharacter(
        source_key=f"{name}@{server}",
        name=name,
        server=server,
        faction=faction,
        faction_name=faction_name,
        class_name=class_name,
        level=_parse_level(raw.get("level")),
    )


def _fallback_category(
    categories_by_type: dict[int, list[Category]],
    tx_type: int,
) -> Category | None:
    visible = categories_by_type.get(tx_type, [])
    target_name = FALLBACK_CATEGORY_NAMES[tx_type]
    for category in visible:
        if category.owner_user_id == 0 and category.name == target_name:
            return category
    system_categories = [category for category in visible if category.owner_user_id == 0]
    if system_categories:
        return system_categories[-1]
    return visible[-1] if visible else None


def _plan_character(
    parsed: _ParsedCharacter,
    *,
    exact_map: dict[tuple[str, str], GameCharacter],
    by_name_map: dict[str, list[GameCharacter]],
    enabled_classes: set[str],
    create_missing_characters: bool,
    remaining_slots: int,
) -> _CharacterPlan:
    exact = exact_map.get((parsed.name.lower(), parsed.server.lower()))
    if exact is not None:
        return _CharacterPlan(
            parsed=parsed,
            matched_character=exact,
            match_type="matched",
            message=None,
        )

    if parsed.name:
        candidates = by_name_map.get(parsed.name.lower(), [])
        if candidates:
            candidate = candidates[0]
            if len(candidates) == 1:
                message = f"按角色名匹配到现有角色 {candidate.name}（{candidate.server}）"
            else:
                message = (
                    f"存在 {len(candidates)} 个同名角色，已按角色名匹配到最早创建的 "
                    f"{candidate.name}（{candidate.server}）"
                )
            return _CharacterPlan(
                parsed=parsed,
                matched_character=candidate,
                matched_by_name=True,
                match_type="matched_by_name",
                message=message,
            )

    if not create_missing_characters:
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message="在线版中未找到该角色，请勾选自动创建角色或先在角色页手动创建",
        )

    if not CHARACTER_NAME_PATTERN.fullmatch(parsed.name):
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message="角色名格式不正确，需为 2 至 20 位中文、字母或数字",
        )
    if not (2 <= len(parsed.server) <= 32):
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message="服务器名称长度需为 2 至 32 个字符",
        )
    if parsed.faction is None:
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message="阵营信息无效，无法自动创建角色",
        )
    if not parsed.class_name:
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message="缺少职业信息，无法自动创建角色",
        )
    if parsed.class_name not in enabled_classes:
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message=f"职业「{parsed.class_name}」不存在或已停用，无法自动创建角色",
        )
    if remaining_slots <= 0:
        return _CharacterPlan(
            parsed=parsed,
            match_type="cannot_create",
            message=f"角色数量已达上限 {MAX_CHARACTERS_PER_USER} 个，无法自动创建角色",
        )
    return _CharacterPlan(
        parsed=parsed,
        match_type="to_create",
        message="在线版中不存在该角色，确认同步时将自动创建",
    )


def _build_plan(
    db: Session,
    user: User,
    payload: Any,
    create_missing_characters: bool,
) -> _ImportPlan:
    document = _load_payload_document(payload)
    entries = _extract_entries(document)

    total_records = sum(len(records) for _, records in entries)
    if total_records > MAX_RECORDS:
        raise _file_error(f"记录数超过 {MAX_RECORDS} 条上限")

    exported_at = document.get("exportedAt")
    if not isinstance(exported_at, str):
        exported_at = None

    active_characters = (
        db.execute(
            select(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
            )
            .order_by(GameCharacter.created_at.asc(), GameCharacter.id.asc())
        )
        .scalars()
        .all()
    )
    exact_map: dict[tuple[str, str], GameCharacter] = {}
    by_name_map: dict[str, list[GameCharacter]] = {}
    for character in active_characters:
        exact_map[(character.name.lower(), character.server.lower())] = character
        by_name_map.setdefault(character.name.lower(), []).append(character)

    enabled_classes = set(
        db.scalars(
            select(GameClass.name).where(GameClass.enabled == 1)
        ).all()
    )
    raid_instances = {
        instance.name: instance
        for instance in db.scalars(
            select(RaidInstance).where(RaidInstance.enabled == 1)
        ).all()
    }

    visible_categories = (
        db.execute(
            select(Category)
            .where(
                Category.enabled == 1,
                Category.type.in_((1, 2)),
                (Category.owner_user_id == 0) | (Category.owner_user_id == user.id),
            )
            .order_by(Category.owner_user_id.asc(), Category.sort_order.asc(), Category.id.asc())
        )
        .scalars()
        .all()
    )
    category_lookup: dict[tuple[int, str], Category] = {}
    categories_by_type: dict[int, list[Category]] = {1: [], 2: []}
    for category in visible_categories:
        existing = category_lookup.get((category.type, category.name))
        if existing is None or category.owner_user_id > existing.owner_user_id:
            category_lookup[(category.type, category.name)] = category
        categories_by_type.setdefault(category.type, []).append(category)

    plan = _ImportPlan(exported_at=exported_at)
    char_plans: dict[str, _CharacterPlan] = {}
    remaining_slots = max(0, MAX_CHARACTERS_PER_USER - len(active_characters))

    for character_raw, records_raw in entries:
        parsed = _normalize_character(character_raw)
        existing_plan = char_plans.get(parsed.source_key)
        if existing_plan is not None:
            char_plan = existing_plan
        else:
            char_plan = _plan_character(
                parsed,
                exact_map=exact_map,
                by_name_map=by_name_map,
                enabled_classes=enabled_classes,
                create_missing_characters=create_missing_characters,
                remaining_slots=remaining_slots,
            )
            if char_plan.match_type == "to_create":
                remaining_slots -= 1
            char_plans[parsed.source_key] = char_plan
            plan.characters.append(char_plan)

        index = len(plan.records)
        for record_raw in records_raw:
            index += 1
            record_plan = _RecordPlan(
                index=index,
                char_key=parsed.source_key,
                character_name=parsed.name,
                character_server=parsed.server,
            )
            plan.records.append(record_plan)

            if char_plan.match_type == "cannot_create":
                record_plan.message = f"角色无法匹配：{char_plan.message}"
                continue
            if not isinstance(record_raw, dict):
                record_plan.message = "记录格式不正确"
                continue

            try:
                record_plan.external_id = _parse_external_id(record_raw.get("externalId"))
                record_plan.type = _parse_record_type(record_raw.get("type"))
                record_plan.amount_copper = _parse_amount(record_raw.get("amountCopper"))
                record_plan.occurred_at = _parse_datetime(record_raw.get("occurredAt"))
                record_plan.note = _parse_note(record_raw.get("note"))
                item_raw = (
                    record_raw.get("item")
                    if record_raw.get("item") is not None
                    else record_raw.get("itemName") or record_raw.get("item_name")
                )
                if isinstance(item_raw, str) and item_raw.strip():
                    record_plan.item_name = item_raw.strip()[:100]
                category_name = _parse_category_name(record_raw.get("category"))
                raid_name = _parse_raid_name(record_raw.get("raidInstance"))
            except ValueError as exc:
                record_plan.message = str(exc)
                continue

            record_plan.category_name = category_name
            category = (
                category_lookup.get((record_plan.type, category_name))
                if category_name
                else None
            )
            if category is not None:
                record_plan.category_id = category.id
                record_plan.mapped_category_name = category.name
            else:
                fallback = _fallback_category(categories_by_type, record_plan.type)
                if fallback is None:
                    record_plan.message = "未找到可用的收支分类"
                    continue
                record_plan.category_id = fallback.id
                record_plan.mapped_category_name = fallback.name
                record_plan.category_fallback = True

            record_plan.raid_instance_name = raid_name
            if raid_name:
                raid_instance = raid_instances.get(raid_name)
                if raid_instance is not None:
                    record_plan.raid_instance_id = raid_instance.id
                    record_plan.mapped_raid_instance_name = raid_instance.name
                else:
                    record_plan.warning = f"副本「{raid_name}」未匹配，将按日常收支导入"

            if record_plan.external_id is None:
                record_plan.fingerprint = _build_fingerprint(
                    record_plan.type,
                    record_plan.amount_copper,
                    record_plan.occurred_at,
                    parsed.name,
                    parsed.server,
                    record_plan.note,
                )
            record_plan.status = "pending"

    _mark_duplicates(db, user, plan)
    return plan


def _mark_duplicates(db: Session, user: User, plan: _ImportPlan) -> None:
    candidates = [record for record in plan.records if record.status == "pending"]
    external_ids = sorted({record.external_id for record in candidates if record.external_id})
    fingerprints = sorted({record.fingerprint for record in candidates if record.fingerprint})

    existing_external_ids: set[str] = set()
    for chunk in _chunks(external_ids):
        existing_external_ids.update(
            db.scalars(
                select(LedgerTransaction.external_id).where(
                    LedgerTransaction.user_id == user.id,
                    LedgerTransaction.source == SOURCE_PLUGIN,
                    LedgerTransaction.external_id.in_(chunk),
                )
            ).all()
        )

    existing_fingerprints: set[str] = set()
    for chunk in _chunks(fingerprints):
        existing_fingerprints.update(
            db.scalars(
                select(LedgerTransaction.external_fingerprint).where(
                    LedgerTransaction.user_id == user.id,
                    LedgerTransaction.source == SOURCE_PLUGIN,
                    LedgerTransaction.external_fingerprint.in_(chunk),
                )
            ).all()
        )

    seen_external_ids: set[str] = set()
    seen_fingerprints: set[str] = set()
    for record in candidates:
        if record.external_id is not None:
            if (
                record.external_id in existing_external_ids
                or record.external_id in seen_external_ids
            ):
                record.status = "duplicate"
                record.message = "该记录已导入过，将自动跳过"
                continue
            seen_external_ids.add(record.external_id)
        elif record.fingerprint is not None:
            if (
                record.fingerprint in existing_fingerprints
                or record.fingerprint in seen_fingerprints
            ):
                record.status = "duplicate"
                record.message = "存在内容相同的记录，将自动跳过"
                continue
            seen_fingerprints.add(record.fingerprint)
        record.status = "valid"


def _plan_to_preview(plan: _ImportPlan) -> PluginImportPreview:
    character_previews = [
        PluginCharacterPreview(
            source_key=character.parsed.source_key,
            name=character.parsed.name,
            server=character.parsed.server,
            faction=character.parsed.faction,
            faction_name=character.parsed.faction_name,
            class_name=character.parsed.class_name,
            level=character.parsed.level,
            matched_character_id=character.matched_character.id
            if character.matched_character is not None
            else None,
            matched_character_name=character.matched_character.name
            if character.matched_character is not None
            else None,
            matched_character_server=character.matched_character.server
            if character.matched_character is not None
            else None,
            match_type=character.match_type,
            message=character.message,
        )
        for character in plan.characters
    ]

    record_previews = [
        PluginRecordPreview(
            index=record.index,
            character_name=record.character_name,
            character_server=record.character_server,
            external_id=record.external_id,
            type=record.type,
            amount_copper=record.amount_copper,
            category_name=record.category_name,
            mapped_category_name=record.mapped_category_name,
            category_fallback=record.category_fallback,
            occurred_at=record.occurred_at,
            raid_instance_name=record.raid_instance_name,
            mapped_raid_instance_name=record.mapped_raid_instance_name,
            note=record.note,
            item_name=record.item_name,
            status=record.status,
            message=record.message or record.warning,
        )
        for record in plan.records
    ]

    valid_records = [record for record in plan.records if record.status == "valid"]
    duplicate_count = sum(1 for record in plan.records if record.status == "duplicate")
    error_count = sum(1 for record in plan.records if record.status == "error")

    return PluginImportPreview(
        exported_at=plan.exported_at,
        characters=character_previews,
        records=record_previews,
        total_count=len(plan.records),
        valid_count=len(valid_records),
        duplicate_count=duplicate_count,
        error_count=error_count,
        income_total_copper=sum(
            record.amount_copper for record in valid_records if record.type == 1
        ),
        expense_total_copper=sum(
            record.amount_copper for record in valid_records if record.type == 2
        ),
    )


def preview_plugin_import(
    db: Session,
    user: User,
    payload: PluginImportRequest,
) -> PluginImportPreview:
    plan = _build_plan(
        db,
        user,
        payload.payload,
        payload.create_missing_characters,
    )
    return _plan_to_preview(plan)


def commit_plugin_import(
    db: Session,
    user: User,
    payload: PluginImportRequest,
) -> PluginImportCommitResponse:
    plan = _build_plan(
        db,
        user,
        payload.payload,
        payload.create_missing_characters,
    )
    preview = _plan_to_preview(plan)

    character_ids: dict[str, int] = {}
    for character in plan.characters:
        if character.matched_character is not None:
            character_ids[character.parsed.source_key] = character.matched_character.id

    active_count = int(
        db.scalar(
            select(func.count())
            .select_from(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
            )
        )
        or 0
    )
    created_characters: list[str] = []
    for character in plan.characters:
        if character.match_type != "to_create":
            continue
        parsed = character.parsed
        new_character = GameCharacter(
            user_id=user.id,
            name=parsed.name,
            server=parsed.server,
            faction=parsed.faction,
            class_name=parsed.class_name,
            is_default=1 if active_count == 0 else 0,
        )
        db.add(new_character)
        try:
            db.flush()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="角色创建发生冲突，请重新解析预览后再试",
            ) from exc
        character_ids[parsed.source_key] = new_character.id
        created_characters.append(f"{parsed.name}（{parsed.server}）")
        active_count += 1

    transactions: list[LedgerTransaction] = []
    for record in plan.records:
        if record.status != "valid":
            continue
        transactions.append(
            LedgerTransaction(
                user_id=user.id,
                character_id=character_ids[record.char_key],
                type=record.type,
                category_id=record.category_id,
                amount_copper=record.amount_copper,
                raid_instance_id=record.raid_instance_id,
                occurred_at=record.occurred_at,
                note=record.note,
                item_name=record.item_name,
                source=SOURCE_PLUGIN,
                external_id=record.external_id,
                external_fingerprint=record.fingerprint,
            )
        )

    if transactions:
        db.add_all(transactions)

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="同步数据存在并发冲突，请重新解析预览后再试",
        ) from exc

    errors = [
        PluginImportErrorItem(
            index=record.index,
            character_name=record.character_name,
            external_id=record.external_id,
            message=record.message or "记录无效",
        )
        for record in preview.records
        if record.status == "error"
    ]

    return PluginImportCommitResponse(
        imported_count=len(transactions),
        duplicate_count=preview.duplicate_count,
        error_count=preview.error_count,
        created_character_count=len(created_characters),
        created_characters=created_characters,
        income_total_copper=preview.income_total_copper,
        expense_total_copper=preview.expense_total_copper,
        errors=errors,
    )
