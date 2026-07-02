import math
import uuid
from typing import Dict, List
from fastapi import FastAPI, Depends, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import models, schemas
from .database import engine, get_db, Base
from .kafka_producer import publish

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Delivery Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"status": "ok", "service": "delivery-service"}


def haversine_km(lat1, lng1, lat2, lng2):
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return R * 2 * math.asin(math.sqrt(a))


@app.post("/partners/register", response_model=schemas.PartnerOut)
def register_partner(payload: schemas.PartnerRegister, db: Session = Depends(get_db)):
    partner = db.query(models.DeliveryPartner).filter(models.DeliveryPartner.id == payload.id).first()
    if not partner:
        partner = models.DeliveryPartner(**payload.dict())
        db.add(partner)
    else:
        partner.name = payload.name
        partner.phone = payload.phone
        partner.vehicle_type = payload.vehicle_type
    db.commit()
    db.refresh(partner)
    return partner


@app.post("/partners/{partner_id}/location", response_model=schemas.PartnerOut)
def update_location(partner_id: uuid.UUID, payload: schemas.PartnerLocationUpdate, db: Session = Depends(get_db)):
    partner = db.query(models.DeliveryPartner).filter(models.DeliveryPartner.id == partner_id).first()
    if not partner:
        raise HTTPException(status_code=404, detail="Partner not found")
    partner.lat, partner.lng = payload.lat, payload.lng
    db.commit()
    db.refresh(partner)
    # broadcast to anyone tracking this partner's active order
    import asyncio
    asyncio.create_task(broadcast_location(str(partner_id), payload.lat, payload.lng))
    return partner


@app.post("/partners/{partner_id}/status", response_model=schemas.PartnerOut)
def update_status(partner_id: uuid.UUID, payload: schemas.PartnerStatusUpdate, db: Session = Depends(get_db)):
    partner = db.query(models.DeliveryPartner).filter(models.DeliveryPartner.id == partner_id).first()
    if not partner:
        raise HTTPException(status_code=404, detail="Partner not found")
    partner.status = payload.status
    db.commit()
    db.refresh(partner)
    return partner


@app.post("/assign")
def assign_partner(payload: schemas.AssignRequest, db: Session = Depends(get_db)):
    """Nearest-available-partner assignment algorithm."""
    candidates = db.query(models.DeliveryPartner).filter(
        models.DeliveryPartner.status == models.PartnerStatus.AVAILABLE,
        models.DeliveryPartner.lat.isnot(None),
    ).all()
    if not candidates:
        raise HTTPException(status_code=404, detail="No available delivery partners")

    best = min(candidates, key=lambda p: haversine_km(payload.pickup_lat, payload.pickup_lng, p.lat, p.lng))
    best.status = models.PartnerStatus.ON_DELIVERY
    assignment = models.Assignment(order_id=payload.order_id, partner_id=best.id)
    db.add(assignment)
    db.commit()

    publish("delivery.assigned", {"order_id": str(payload.order_id), "partner_id": str(best.id)})
    return {"partner_id": str(best.id), "partner_name": best.name, "partner_phone": best.phone}


@app.post("/orders/{order_id}/complete")
def complete_delivery(order_id: uuid.UUID, db: Session = Depends(get_db)):
    assignment = db.query(models.Assignment).filter(models.Assignment.order_id == order_id).first()
    if not assignment:
        raise HTTPException(status_code=404, detail="Assignment not found")
    from datetime import datetime
    assignment.delivered_at = datetime.utcnow()
    partner = db.query(models.DeliveryPartner).filter(models.DeliveryPartner.id == assignment.partner_id).first()
    if partner:
        partner.status = models.PartnerStatus.AVAILABLE
    db.commit()
    publish("delivery.completed", {"order_id": str(order_id)})
    return {"completed": True}


@app.get("/partners/available", response_model=List[schemas.PartnerOut])
def list_available(db: Session = Depends(get_db)):
    return db.query(models.DeliveryPartner).filter(models.DeliveryPartner.status == models.PartnerStatus.AVAILABLE).all()


# ---------- Live tracking via WebSocket ----------
# Maps partner_id -> set of connected websocket clients (customers tracking that partner)
active_connections: Dict[str, List[WebSocket]] = {}


@app.websocket("/ws/track/{partner_id}")
async def track_partner(websocket: WebSocket, partner_id: str):
    await websocket.accept()
    active_connections.setdefault(partner_id, []).append(websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive ping from client
    except WebSocketDisconnect:
        active_connections[partner_id].remove(websocket)


async def broadcast_location(partner_id: str, lat: float, lng: float):
    for ws in active_connections.get(partner_id, []):
        try:
            await ws.send_json({"partner_id": partner_id, "lat": lat, "lng": lng})
        except Exception:
            pass
