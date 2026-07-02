"""
API Gateway: single entry point for all clients (customer app, admin
dashboard, delivery app). Routes requests to the right microservice and
verifies JWTs on protected routes.
"""
import os
from fastapi import FastAPI, Request, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, StreamingResponse
import httpx
from jose import jwt, JWTError

app = FastAPI(title="API Gateway", version="1.0.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

SECRET_KEY = os.getenv("JWT_SECRET", "dev-secret-change-in-prod")
ALGORITHM = "HS256"

SERVICE_MAP = {
    "auth": os.getenv("AUTH_SERVICE_URL", "http://auth-service:8001"),
    "catalog": os.getenv("CATALOG_SERVICE_URL", "http://catalog-service:8002"),
    "inventory": os.getenv("INVENTORY_SERVICE_URL", "http://inventory-service:8003"),
    "orders": os.getenv("ORDER_SERVICE_URL", "http://order-service:8004"),
    "delivery": os.getenv("DELIVERY_SERVICE_URL", "http://delivery-service:8005"),
}

# routes that don't require a valid JWT
PUBLIC_PREFIXES = ("/auth/register", "/auth/login", "/catalog/products", "/catalog/categories", "/catalog/dark-stores", "/health")


@app.get("/health")
def health():
    return {"status": "ok", "service": "api-gateway", "routes": list(SERVICE_MAP.keys())}


def verify_jwt(auth_header: str | None):
    if not auth_header or not auth_header.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer token")
    token = auth_header.split(" ", 1)[1]
    try:
        return jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")


@app.api_route("/{service}/{path:path}", methods=["GET", "POST", "PUT", "PATCH", "DELETE"])
async def proxy(service: str, path: str, request: Request):
    if service not in SERVICE_MAP:
        raise HTTPException(status_code=404, detail=f"Unknown service '{service}'")

    full_path = f"/{service}/{path}"
    if not full_path.startswith(PUBLIC_PREFIXES):
        verify_jwt(request.headers.get("Authorization"))

    target_url = f"{SERVICE_MAP[service]}/{path}"
    body = await request.body()

    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.request(
            request.method,
            target_url,
            params=request.query_params,
            content=body,
            headers={k: v for k, v in request.headers.items() if k.lower() not in ("host", "content-length")},
        )

    return JSONResponse(status_code=resp.status_code, content=resp.json() if resp.content else None)
