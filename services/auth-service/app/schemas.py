import uuid
from typing import Optional
from pydantic import BaseModel, EmailStr
from .models import Role


class RegisterRequest(BaseModel):
    name: str
    phone: str
    email: Optional[EmailStr] = None
    password: str
    role: Role = Role.CUSTOMER


class LoginRequest(BaseModel):
    phone: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: Role
    user_id: uuid.UUID


class UserOut(BaseModel):
    id: uuid.UUID
    name: str
    phone: str
    email: Optional[str]
    role: Role
    is_active: bool

    class Config:
        from_attributes = True
