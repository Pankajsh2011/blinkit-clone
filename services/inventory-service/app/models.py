import uuid
from datetime import datetime
from sqlalchemy import Column, Integer, DateTime
from sqlalchemy.dialects.postgresql import UUID
from .database import Base


class StockItem(Base):
    __tablename__ = "stock_items"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    dark_store_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    product_id = Column(UUID(as_uuid=True), index=True, nullable=False)
    quantity = Column(Integer, nullable=False, default=0)
    reorder_threshold = Column(Integer, default=10)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
