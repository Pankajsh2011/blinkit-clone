import os
import uuid
from typing import List
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
import httpx

from . import models, schemas
from .database import engine, get_db, Base
from .kafka_producer import publish

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Order Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

INVENTORY_URL = os.getenv("INVENTORY_SERVICE_URL", "http://inventory-service:8003")
DELIVERY_URL = os.getenv("DELIVERY_SERVICE_URL", "http://delivery-service:8005")


@app.get("/health")
def health():
    return {"status": "ok", "service": "order-service"}


@app.post("/orders", response_model=schemas.OrderOut)
async def place_order(payload: schemas.PlaceOrderRequest, db: Session = Depends(get_db)):
    # 1. Check stock availability with inventory-service
    check_payload = {
        "dark_store_id": str(payload.dark_store_id),
        "items": [{"product_id": str(i.product_id), "qty": i.quantity} for i in payload.items],
    }
    async with httpx.AsyncClient(timeout=5.0) as client:
        try:
            resp = await client.post(f"{INVENTORY_URL}/stock/check", json=check_payload)
            resp.raise_for_status()
            stock_result = resp.json()
        except Exception:
            stock_result = {"all_available": True}  # fail-open in dev if inventory unreachable

    if not stock_result.get("all_available", True):
        raise HTTPException(status_code=409, detail={"message": "Some items are out of stock", "details": stock_result.get("details")})

    items_total = sum(i.unit_price * i.quantity for i in payload.items)
    order = models.Order(
        customer_id=payload.customer_id,
        dark_store_id=payload.dark_store_id,
        delivery_lat=payload.delivery_lat,
        delivery_lng=payload.delivery_lng,
        delivery_address=payload.delivery_address,
        items_total=items_total,
        delivery_fee=payload.delivery_fee,
        grand_total=items_total + payload.delivery_fee,
        status=models.OrderStatus.PLACED,
    )
    order.items = [
        models.OrderItem(product_id=i.product_id, product_name=i.product_name, unit_price=i.unit_price, quantity=i.quantity)
        for i in payload.items
    ]
    db.add(order)
    db.commit()
    db.refresh(order)

    publish("order.placed", {"order_id": str(order.id), "customer_id": str(order.customer_id), "dark_store_id": str(order.dark_store_id)})

    # 2. Deduct stock (fire and forget-ish, best effort)
    async with httpx.AsyncClient(timeout=5.0) as client:
        for i in payload.items:
            try:
                await client.post(f"{INVENTORY_URL}/stock/adjust", json={
                    "dark_store_id": str(payload.dark_store_id),
                    "product_id": str(i.product_id),
                    "delta": -i.quantity,
                })
            except Exception:
                pass

    # auto-confirm since stock was already verified
    order.status = models.OrderStatus.CONFIRMED
    db.commit()
    db.refresh(order)
    publish("order.confirmed", {"order_id": str(order.id)})

    return order


@app.get("/orders/{order_id}", response_model=schemas.OrderOut)
def get_order(order_id: uuid.UUID, db: Session = Depends(get_db)):
    order = db.query(models.Order).filter(models.Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")
    return order


@app.get("/orders", response_model=List[schemas.OrderOut])
def list_orders(customer_id: uuid.UUID | None = None, dark_store_id: uuid.UUID | None = None, db: Session = Depends(get_db)):
    q = db.query(models.Order)
    if customer_id:
        q = q.filter(models.Order.customer_id == customer_id)
    if dark_store_id:
        q = q.filter(models.Order.dark_store_id == dark_store_id)
    return q.order_by(models.Order.created_at.desc()).all()


@app.patch("/orders/{order_id}/status", response_model=schemas.OrderOut)
async def update_status(order_id: uuid.UUID, payload: schemas.StatusUpdateRequest, db: Session = Depends(get_db)):
    order = db.query(models.Order).filter(models.Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Order not found")

    if payload.status not in models.VALID_TRANSITIONS[order.status]:
        raise HTTPException(status_code=400, detail=f"Cannot transition from {order.status} to {payload.status}")

    order.status = payload.status
    if payload.delivery_partner_id:
        order.delivery_partner_id = payload.delivery_partner_id

    # when packed, request delivery-service to assign nearest available partner
    if payload.status == models.OrderStatus.PACKED:
        async with httpx.AsyncClient(timeout=5.0) as client:
            try:
                r = await client.post(f"{DELIVERY_URL}/assign", json={
                    "order_id": str(order.id),
                    "pickup_lat": order.delivery_lat,  # placeholder; real pickup = dark store location
                    "pickup_lng": order.delivery_lng,
                })
                if r.status_code == 200:
                    partner = r.json()
                    order.delivery_partner_id = partner["partner_id"]
                    order.status = models.OrderStatus.ASSIGNED
            except Exception:
                pass

    db.commit()
    db.refresh(order)
    publish("order.status_changed", {"order_id": str(order.id), "status": order.status.value})
    return order
