from datetime import datetime

from sqlalchemy import CHAR, BigInteger, DateTime, String, func
from sqlalchemy.dialects.mysql import TINYINT
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import Base


class LedgerTransaction(Base):
    __tablename__ = "ledger_transactions"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    character_id: Mapped[int | None] = mapped_column(BigInteger)
    type: Mapped[int] = mapped_column(TINYINT, nullable=False)
    category_id: Mapped[int] = mapped_column(BigInteger, nullable=False)
    amount_copper: Mapped[int] = mapped_column(BigInteger, nullable=False)
    raid_instance_id: Mapped[int | None] = mapped_column(BigInteger)
    raid_session_id: Mapped[int | None] = mapped_column(BigInteger)
    occurred_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    note: Mapped[str | None] = mapped_column(String(200))
    item_name: Mapped[str | None] = mapped_column(String(100))
    source: Mapped[int] = mapped_column(TINYINT, nullable=False, default=1, server_default="1")
    import_batch_id: Mapped[int | None] = mapped_column(BigInteger)
    external_id: Mapped[str | None] = mapped_column(String(128))
    external_fingerprint: Mapped[str | None] = mapped_column(CHAR(64))
    settlement_item_id: Mapped[int | None] = mapped_column(BigInteger)
    settlement_component: Mapped[int | None] = mapped_column(TINYINT)
    hidden: Mapped[int] = mapped_column(TINYINT, nullable=False, default=0, server_default="0")
    invalidated_at: Mapped[datetime | None] = mapped_column(DateTime)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, server_default=func.current_timestamp()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=False,
        server_default=func.current_timestamp(),
        onupdate=func.current_timestamp(),
    )
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime)
