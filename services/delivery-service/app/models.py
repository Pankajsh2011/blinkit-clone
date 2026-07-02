import uuid
import enum
from datetime import datetime
from sqlalchemy import Column, String, Float, Boolean, DateTime, Enum
from sqlalchemy.dialects.postgresql import UUID
from .database import Base


class PartnerStatus(str, enum.Enum):
    OFFLINE = "OFFLINE"
    AVAILABLE = "AVAILABLE"
    ON_DELIVERY = "ON_DELIVERY"


class DeliveryPartner(Base):
    """Mirrors delivery-partner users from auth-service; kept local for fast geo queries."""
    __tablename__ = "delivery_partners"
    id = Column(UUID(as_uuid=True), primary_key=True)  # same as auth-service user id
    name = Column(String, nullable=False)
    phone = Column(String, nullable=False)
    lat = Column(Float, nullable=True)
    lng = Column(Float, nullable=True)
    status = Column(Enum(PartnerStatus), default=PartnerStatus.OFFLINE)
    vehicle_type = Column(String, default="bike")
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class Assignment(Base):
    __tablename__ = "assignments"
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    order_id = Column(UUID(as_uuid=True), unique=True, nullable=False, index=True)
    partner_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    assigned_at = Column(DateTime, default=datetime.utcnow)
    delivered_at = Column(DateTime, nullable=True)
