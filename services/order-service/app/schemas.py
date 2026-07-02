import uuid
from typing import List
from pydantic import BaseModel
from .models import OrderStatus


class CartItem(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit_price: float
    quantity: int


class PlaceOrderRequest(BaseModel):
    customer_id: uuid.UUID
    dark_store_id: uuid.UUID
    delivery_lat: float
    delivery_lng: float
    delivery_address: str
    items: List[CartItem]
    delivery_fee: float = 25.0


class OrderItemOut(BaseModel):
    product_id: uuid.UUID
    product_name: str
    unit_price: float
    quantity: int

    class Config:
        from_attributes = True


class OrderOut(BaseModel):
    id: uuid.UUID
    customer_id: uuid.UUID
    dark_store_id: uuid.UUID
    delivery_partner_id: uuid.UUID | None
    status: OrderStatus
    delivery_address: str
    items_total: float
    delivery_fee: float
    grand_total: float
    eta_minutes: int
    items: List[OrderItemOut]

    class Config:
        from_attributes = True


class StatusUpdateRequest(BaseModel):
    status: OrderStatus
    delivery_partner_id: uuid.UUID | None = None
