from typing import List
from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import models, schemas
from .database import engine, get_db, Base
from .kafka_producer import publish

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Inventory Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"status": "ok", "service": "inventory-service"}


@app.get("/stock/{dark_store_id}", response_model=List[schemas.StockOut])
def get_store_stock(dark_store_id, db: Session = Depends(get_db)):
    return db.query(models.StockItem).filter(models.StockItem.dark_store_id == dark_store_id).all()


@app.post("/stock/upsert", response_model=schemas.StockOut)
def upsert_stock(payload: schemas.StockUpsert, db: Session = Depends(get_db)):
    item = (
        db.query(models.StockItem)
        .filter(
            models.StockItem.dark_store_id == payload.dark_store_id,
            models.StockItem.product_id == payload.product_id,
        )
        .first()
    )
    if item:
        item.quantity = payload.quantity
        item.reorder_threshold = payload.reorder_threshold
    else:
        item = models.StockItem(**payload.dict())
        db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.post("/stock/check")
def check_availability(payload: schemas.StockCheckRequest, db: Session = Depends(get_db)):
    """Used by order-service before confirming an order."""
    results = []
    all_available = True
    for line in payload.items:
        item = (
            db.query(models.StockItem)
            .filter(
                models.StockItem.dark_store_id == payload.dark_store_id,
                models.StockItem.product_id == line["product_id"],
            )
            .first()
        )
        available_qty = item.quantity if item else 0
        ok = available_qty >= line["qty"]
        all_available = all_available and ok
        results.append({"product_id": line["product_id"], "requested": line["qty"], "available": available_qty, "ok": ok})
    return {"all_available": all_available, "details": results}


@app.post("/stock/adjust", response_model=schemas.StockOut)
def adjust_stock(payload: schemas.StockAdjust, db: Session = Depends(get_db)):
    """Deduct stock when order is confirmed, or restock via replenishment."""
    item = (
        db.query(models.StockItem)
        .filter(
            models.StockItem.dark_store_id == payload.dark_store_id,
            models.StockItem.product_id == payload.product_id,
        )
        .first()
    )
    if not item:
        raise HTTPException(status_code=404, detail="Stock item not found")
    item.quantity += payload.delta
    if item.quantity < 0:
        item.quantity = 0
    db.commit()
    db.refresh(item)

    if item.quantity <= item.reorder_threshold:
        publish("inventory.low_stock", {
            "dark_store_id": str(item.dark_store_id),
            "product_id": str(item.product_id),
            "quantity": item.quantity,
        })
    return item
