from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.character import (
    CharacterCreate,
    CharacterDeleteResponse,
    CharacterResponse,
    CharacterUpdate,
)
from app.services import character_service

router = APIRouter(prefix="/characters", tags=["角色"])


@router.get("", response_model=list[CharacterResponse], summary="角色列表")
def list_characters(current_user: CurrentUser, db: DbSession) -> list[CharacterResponse]:
    return character_service.list_characters(db, current_user)


@router.post(
    "",
    response_model=CharacterResponse,
    status_code=status.HTTP_201_CREATED,
    summary="新增角色",
)
def create_character(
    payload: CharacterCreate,
    current_user: CurrentUser,
    db: DbSession,
) -> CharacterResponse:
    return character_service.create_character(db, current_user, payload)


@router.patch("/{character_id}", response_model=CharacterResponse, summary="编辑角色")
def update_character(
    character_id: int,
    payload: CharacterUpdate,
    current_user: CurrentUser,
    db: DbSession,
) -> CharacterResponse:
    return character_service.update_character(db, current_user, character_id, payload)


@router.delete("/{character_id}", response_model=CharacterDeleteResponse, summary="删除角色")
def delete_character(
    character_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> CharacterDeleteResponse:
    return character_service.delete_character(db, current_user, character_id)


@router.post(
    "/{character_id}/default",
    response_model=CharacterResponse,
    summary="设为默认角色",
)
def set_default_character(
    character_id: int,
    current_user: CurrentUser,
    db: DbSession,
) -> CharacterResponse:
    return character_service.set_default_character(db, current_user, character_id)
