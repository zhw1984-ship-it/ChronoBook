import secrets
from pathlib import Path

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models import RaidInstance
from app.schemas.raid_instance import (
    RaidInstanceCreateRequest,
    RaidInstanceResponse,
    RaidInstanceUpdateRequest,
)

TYPE_NAMES = {
    1: "团本",
    2: "五人本",
    3: "其他",
}

IMAGE_CONTENT_TYPES = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
}
MAX_IMAGE_BYTES = 2 * 1024 * 1024
IMAGE_URL_PREFIX = "/api/v1/uploads/raids/"


def _build_response(instance: RaidInstance) -> RaidInstanceResponse:
    return RaidInstanceResponse(
        id=instance.id,
        name=instance.name,
        type=instance.type,
        type_name=TYPE_NAMES.get(instance.type, "其他"),
        expansion=instance.expansion,
        image_url=instance.image_url,
        is_current=instance.is_current,
        sort_order=instance.sort_order,
        enabled=instance.enabled,
    )


def list_raid_instances(
    db: Session,
    raid_type: int | None = None,
    expansion: str | None = None,
) -> list[RaidInstanceResponse]:
    stmt = select(RaidInstance).where(RaidInstance.enabled == 1)
    if raid_type is not None:
        stmt = stmt.where(RaidInstance.type == raid_type)
    if expansion is not None:
        expansion = expansion.strip()
        if expansion:
            stmt = stmt.where(RaidInstance.expansion == expansion)
    stmt = stmt.order_by(RaidInstance.sort_order.asc(), RaidInstance.id.asc())
    instances = db.execute(stmt).scalars().all()
    return [_build_response(instance) for instance in instances]


def list_admin_raid_instances(db: Session) -> list[RaidInstanceResponse]:
    stmt = select(RaidInstance).order_by(
        RaidInstance.sort_order.asc(),
        RaidInstance.id.asc(),
    )
    instances = db.execute(stmt).scalars().all()
    return [_build_response(instance) for instance in instances]


def _get_or_404(db: Session, instance_id: int) -> RaidInstance:
    instance = db.get(RaidInstance, instance_id)
    if instance is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="副本不存在",
        )
    return instance


def _ensure_unique_name(
    db: Session,
    name: str,
    exclude_id: int | None = None,
) -> None:
    stmt = select(RaidInstance.id).where(RaidInstance.name == name)
    if exclude_id is not None:
        stmt = stmt.where(RaidInstance.id != exclude_id)
    if db.execute(stmt.limit(1)).scalar_one_or_none() is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="副本名称已存在",
        )


def create_raid_instance(
    db: Session,
    payload: RaidInstanceCreateRequest,
) -> RaidInstanceResponse:
    _ensure_unique_name(db, payload.name)
    instance = RaidInstance(
        name=payload.name,
        type=payload.type,
        expansion=payload.expansion,
        sort_order=payload.sort_order,
        enabled=payload.enabled,
        is_current=payload.is_current,
    )
    db.add(instance)
    db.commit()
    db.refresh(instance)
    return _build_response(instance)


def update_raid_instance(
    db: Session,
    instance_id: int,
    payload: RaidInstanceUpdateRequest,
) -> RaidInstanceResponse:
    instance = _get_or_404(db, instance_id)
    data = {
        key: value
        for key, value in payload.model_dump(exclude_unset=True).items()
        if value is not None
    }
    if "name" in data and data["name"] != instance.name:
        _ensure_unique_name(db, data["name"], exclude_id=instance.id)
    for key, value in data.items():
        setattr(instance, key, value)
    db.commit()
    db.refresh(instance)
    return _build_response(instance)


def _validate_image_content(content_type: str, content: bytes) -> str:
    normalized_type = content_type.split(";")[0].strip().lower()
    extension = IMAGE_CONTENT_TYPES.get(normalized_type)
    if extension is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="仅支持 JPG、PNG、WebP 格式的图片",
        )
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="图片内容为空",
        )
    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="图片大小不能超过 2MB",
        )
    if extension == ".jpg" and not content.startswith(b"\xff\xd8"):
        raise HTTPException(status_code=400, detail="图片文件格式不正确")
    if extension == ".png" and not content.startswith(b"\x89PNG\r\n\x1a\n"):
        raise HTTPException(status_code=400, detail="图片文件格式不正确")
    if extension == ".webp" and not (
        len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"
    ):
        raise HTTPException(status_code=400, detail="图片文件格式不正确")
    return extension


def _remove_local_image(image_url: str | None) -> None:
    if not image_url or not image_url.startswith(IMAGE_URL_PREFIX):
        return
    filename = Path(image_url).name
    if not filename:
        return
    target = get_settings().uploads_dir / "raids" / filename
    if target.is_file():
        target.unlink(missing_ok=True)


def upload_raid_image(
    db: Session,
    instance_id: int,
    content_type: str,
    content: bytes,
) -> RaidInstanceResponse:
    instance = _get_or_404(db, instance_id)
    extension = _validate_image_content(content_type, content)
    target_dir = get_settings().uploads_dir / "raids"
    target_dir.mkdir(parents=True, exist_ok=True)
    filename = f"raid_{instance.id}_{secrets.token_hex(8)}{extension}"
    target = target_dir / filename
    target.write_bytes(content)
    old_image_url = instance.image_url
    instance.image_url = f"{IMAGE_URL_PREFIX}{filename}"
    db.commit()
    db.refresh(instance)
    if old_image_url and old_image_url != instance.image_url:
        _remove_local_image(old_image_url)
    return _build_response(instance)


def delete_raid_image(db: Session, instance_id: int) -> RaidInstanceResponse:
    instance = _get_or_404(db, instance_id)
    old_image_url = instance.image_url
    instance.image_url = None
    db.commit()
    db.refresh(instance)
    _remove_local_image(old_image_url)
    return _build_response(instance)
