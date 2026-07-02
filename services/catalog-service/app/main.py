import math
import uuid
from typing import List, Optional
from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from . import models, schemas
from .database import engine, get_db, Base

Base.metadata.create_all(bind=engine)

app = FastAPI(title="Catalog Service", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


@app.get("/health")
def health():
    return {"status": "ok", "service": "catalog-service"}


def haversine_km(lat1, lng1, lat2, lng2):
    R = 6371
    dlat = math.radians(lat2 - lat1)
    dlng = math.radians(lng2 - lng1)
    a = math.sin(dlat / 2) ** 2 + math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) * math.sin(dlng / 2) ** 2
    return R * 2 * math.asin(math.sqrt(a))


# ---------- Dark Stores ----------
@app.post("/dark-stores", response_model=schemas.DarkStoreOut)
def create_dark_store(payload: schemas.DarkStoreCreate, db: Session = Depends(get_db)):
    store = models.DarkStore(**payload.dict())
    db.add(store)
    db.commit()
    db.refresh(store)
    return store


@app.get("/dark-stores/nearest", response_model=schemas.DarkStoreOut)
def nearest_dark_store(lat: float, lng: float, db: Session = Depends(get_db)):
    """Find nearest serviceable dark store for a customer's location (drives 10-15 min delivery)."""
    stores = db.query(models.DarkStore).filter(models.DarkStore.is_active == True).all()
    best, best_dist = None, float("inf")
    for s in stores:
        d = haversine_km(lat, lng, s.lat, s.lng)
        if d <= s.service_radius_km and d < best_dist:
            best, best_dist = s, d
    if not best:
        raise HTTPException(status_code=404, detail="No dark store serves this location")
    return best


# ---------- Categories ----------
@app.get("/categories", response_model=List[schemas.CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.query(models.Category).order_by(models.Category.display_order).all()


@app.post("/categories", response_model=schemas.CategoryOut)
def create_category(payload: schemas.CategoryCreate, db: Session = Depends(get_db)):
    cat = models.Category(**payload.dict())
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return cat


# ---------- Products ----------
@app.get("/products", response_model=List[schemas.ProductOut])
def list_products(
    category_id: Optional[uuid.UUID] = None,
    search: Optional[str] = Query(None),
    db: Session = Depends(get_db),
):
    q = db.query(models.Product).filter(models.Product.is_active == True)
    if category_id:
        q = q.filter(models.Product.category_id == category_id)
    if search:
        q = q.filter(models.Product.name.ilike(f"%{search}%"))
    return q.all()


@app.get("/products/{product_id}", response_model=schemas.ProductOut)
def get_product(product_id: uuid.UUID, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    return product


@app.post("/products", response_model=schemas.ProductOut)
def create_product(payload: schemas.ProductCreate, db: Session = Depends(get_db)):
    product = models.Product(**payload.dict())
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


@app.put("/products/{product_id}", response_model=schemas.ProductOut)
def update_product(product_id: uuid.UUID, payload: schemas.ProductCreate, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    for k, v in payload.dict().items():
        setattr(product, k, v)
    db.commit()
    db.refresh(product)
    return product


@app.delete("/products/{product_id}")
def delete_product(product_id: uuid.UUID, db: Session = Depends(get_db)):
    product = db.query(models.Product).filter(models.Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")
    product.is_active = False
    db.commit()
    return {"deleted": True}
