import uuid
from typing import Optional
from pydantic import BaseModel


class DarkStoreOut(BaseModel):
    id: uuid.UUID
    name: str
    lat: float
    lng: float
    address: str
    is_active: bool
    service_radius_km: float

    class Config:
        from_attributes = True


class CategoryOut(BaseModel):
    id: uuid.UUID
    name: str
    icon_url: Optional[str]
    display_order: int

    class Config:
        from_attributes = True


class CategoryCreate(BaseModel):
    name: str
    icon_url: Optional[str] = None
    display_order: int = 0


class ProductOut(BaseModel):
    id: uuid.UUID
    name: str
    description: Optional[str]
    category_id: uuid.UUID
    unit: str
    mrp: float
    selling_price: float
    image_url: Optional[str]
    is_active: bool

    class Config:
        from_attributes = True


class ProductCreate(BaseModel):
    name: str
    description: Optional[str] = None
    category_id: uuid.UUID
    unit: str = "1 pc"
    mrp: float
    selling_price: float
    image_url: Optional[str] = None


class DarkStoreCreate(BaseModel):
    name: str
    lat: float
    lng: float
    address: str
    service_radius_km: float = 3.0
