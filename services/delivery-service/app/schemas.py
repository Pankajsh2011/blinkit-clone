import uuid
from typing import Optional
from pydantic import BaseModel
from .models import PartnerStatus


class PartnerRegister(BaseModel):
    id: uuid.UUID
    name: str
    phone: str
    vehicle_type: str = "bike"


class PartnerLocationUpdate(BaseModel):
    lat: float
    lng: float


class PartnerStatusUpdate(BaseModel):
    status: PartnerStatus


class AssignRequest(BaseModel):
    order_id: uuid.UUID
    pickup_lat: float
    pickup_lng: float


class PartnerOut(BaseModel):
    id: uuid.UUID
    name: str
    phone: str
    lat: Optional[float]
    lng: Optional[float]
    status: PartnerStatus
    vehicle_type: str

    class Config:
        from_attributes = True
