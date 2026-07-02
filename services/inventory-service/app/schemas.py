import uuid
from pydantic import BaseModel


class StockOut(BaseModel):
    id: uuid.UUID
    dark_store_id: uuid.UUID
    product_id: uuid.UUID
    quantity: int
    reorder_threshold: int

    class Config:
        from_attributes = True


class StockUpsert(BaseModel):
    dark_store_id: uuid.UUID
    product_id: uuid.UUID
    quantity: int
    reorder_threshold: int = 10


class StockAdjust(BaseModel):
    dark_store_id: uuid.UUID
    product_id: uuid.UUID
    delta: int  # negative to deduct (order placed), positive to restock


class StockCheckRequest(BaseModel):
    dark_store_id: uuid.UUID
    items: list[dict]  # [{product_id, qty}]
