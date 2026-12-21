from fastapi import HTTPException, status
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import utc_now
from app.models import GameCharacter, GameClass, LedgerTransaction, User
from app.schemas.character import (
    CharacterCreate,
    CharacterDeleteResponse,
    CharacterResponse,
    CharacterUpdate,
)

MAX_CHARACTERS_PER_USER = 30


def _ensure_class_enabled(db: Session, class_name: str) -> None:
    class_id = db.execute(
        select(GameClass.id).where(GameClass.name == class_name, GameClass.enabled == 1).limit(1)
    ).scalar_one_or_none()
    if class_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="职业不存在或已停用",
        )


def _get_owned_character(
    db: Session,
    user: User,
    character_id: int,
    for_update: bool = False,
) -> GameCharacter:
    stmt = select(GameCharacter).where(
        GameCharacter.id == character_id,
        GameCharacter.user_id == user.id,
        GameCharacter.deleted_at.is_(None),
    )
    if for_update:
        stmt = stmt.with_for_update()
    character = db.execute(stmt).scalar_one_or_none()
    if character is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="角色不存在",
        )
    return character


def _has_duplicate(
    db: Session,
    user_id: int,
    server: str,
    name: str,
    exclude_id: int | None = None,
) -> bool:
    stmt = select(GameCharacter.id).where(
        GameCharacter.user_id == user_id,
        GameCharacter.server == server,
        GameCharacter.name == name,
        GameCharacter.deleted_at.is_(None),
    )
    if exclude_id is not None:
        stmt = stmt.where(GameCharacter.id != exclude_id)
    return db.execute(stmt.limit(1)).scalar_one_or_none() is not None


def _transaction_count(db: Session, character_id: int) -> int:
    return int(
        db.execute(
            select(func.count())
            .select_from(LedgerTransaction)
            .where(
                LedgerTransaction.character_id == character_id,
                LedgerTransaction.deleted_at.is_(None),
            )
        ).scalar_one()
    )


def _build_response(character: GameCharacter, transaction_count: int) -> CharacterResponse:
    return CharacterResponse(
        id=character.id,
        name=character.name,
        server=character.server,
        faction=character.faction,
        class_name=character.class_name,
        spec=character.spec,
        note=character.note,
        is_default=character.is_default,
        transaction_count=transaction_count,
        created_at=character.created_at,
        updated_at=character.updated_at,
    )


def _to_response(db: Session, character: GameCharacter) -> CharacterResponse:
    return _build_response(character, _transaction_count(db, character.id))


def list_characters(db: Session, user: User) -> list[CharacterResponse]:
    characters = (
        db.execute(
            select(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
            )
            .order_by(
                GameCharacter.is_default.desc(),
                GameCharacter.created_at.asc(),
                GameCharacter.id.asc(),
            )
        )
        .scalars()
        .all()
    )
    count_rows = db.execute(
        select(LedgerTransaction.character_id, func.count())
        .where(
            LedgerTransaction.user_id == user.id,
            LedgerTransaction.character_id.is_not(None),
            LedgerTransaction.deleted_at.is_(None),
        )
        .group_by(LedgerTransaction.character_id)
    ).all()
    counts = {character_id: int(count) for character_id, count in count_rows}
    return [_build_response(character, counts.get(character.id, 0)) for character in characters]


def create_character(
    db: Session,
    user: User,
    payload: CharacterCreate,
) -> CharacterResponse:
    _ensure_class_enabled(db, payload.class_name)

    active_count = int(
        db.execute(
            select(func.count())
            .select_from(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
            )
        ).scalar_one()
    )
    if active_count >= MAX_CHARACTERS_PER_USER:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"角色数量已达上限 {MAX_CHARACTERS_PER_USER} 个",
        )

    if _has_duplicate(db, user.id, payload.server, payload.name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该服务器下已存在同名角色",
        )

    character = GameCharacter(
        user_id=user.id,
        name=payload.name,
        server=payload.server,
        faction=payload.faction,
        class_name=payload.class_name,
        spec=payload.spec,
        note=payload.note,
        is_default=1 if active_count == 0 else 0,
    )
    db.add(character)
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该服务器下已存在同名角色",
        ) from exc

    db.refresh(character)
    return _build_response(character, 0)


def update_character(
    db: Session,
    user: User,
    character_id: int,
    payload: CharacterUpdate,
) -> CharacterResponse:
    character = _get_owned_character(db, user, character_id, for_update=True)
    fields = payload.model_fields_set

    if "class_name" in fields and payload.class_name is not None:
        _ensure_class_enabled(db, payload.class_name)

    new_name = payload.name if payload.name is not None else character.name
    new_server = payload.server if payload.server is not None else character.server
    if ("name" in fields or "server" in fields) and _has_duplicate(
        db,
        user.id,
        new_server,
        new_name,
        exclude_id=character.id,
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该服务器下已存在同名角色",
        )

    if "name" in fields and payload.name is not None:
        character.name = payload.name
    if "server" in fields and payload.server is not None:
        character.server = payload.server
    if "faction" in fields and payload.faction is not None:
        character.faction = payload.faction
    if "class_name" in fields and payload.class_name is not None:
        character.class_name = payload.class_name
    if "spec" in fields:
        character.spec = payload.spec
    if "note" in fields:
        character.note = payload.note

    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="该服务器下已存在同名角色",
        ) from exc

    db.refresh(character)
    return _to_response(db, character)


def set_default_character(
    db: Session,
    user: User,
    character_id: int,
) -> CharacterResponse:
    character = _get_owned_character(db, user, character_id, for_update=True)
    if character.is_default != 1:
        db.execute(
            update(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
                GameCharacter.id != character.id,
            )
            .values(is_default=0)
        )
        character.is_default = 1
        db.commit()
        db.refresh(character)
    return _to_response(db, character)


def delete_character(
    db: Session,
    user: User,
    character_id: int,
) -> CharacterDeleteResponse:
    character = _get_owned_character(db, user, character_id, for_update=True)
    transaction_count = _transaction_count(db, character.id)
    was_default = character.is_default == 1

    character.deleted_at = utc_now()
    character.is_default = 0
    db.flush()

    new_default_id: int | None = None
    if was_default:
        replacement = db.execute(
            select(GameCharacter)
            .where(
                GameCharacter.user_id == user.id,
                GameCharacter.deleted_at.is_(None),
                GameCharacter.id != character.id,
            )
            .order_by(GameCharacter.created_at.asc(), GameCharacter.id.asc())
            .limit(1)
        ).scalar_one_or_none()
        if replacement is not None:
            replacement.is_default = 1
            new_default_id = replacement.id

    db.commit()
    return CharacterDeleteResponse(
        message="角色已删除",
        transaction_count=transaction_count,
        new_default_character_id=new_default_id,
    )
