from pydantic import BaseModel, Field, field_validator
from typing import Optional
from datetime import datetime, timezone
import uuid


def utcnow():
    return datetime.now(timezone.utc)


# ---------- Auth ----------
class RegisterRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    mobile_number: str
    pin: str

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        cleaned = v.strip().replace(" ", "").replace("-", "")
        digits = cleaned.lstrip("+")
        if not digits.isdigit() or not (10 <= len(digits) <= 15):
            raise ValueError("Mobile number must be 10-15 digits.")
        return cleaned

    @field_validator("pin")
    @classmethod
    def validate_pin(cls, v: str) -> str:
        if len(v) != 6 or not v.isdigit():
            raise ValueError("PIN must be exactly 6 digits.")
        return v


class LoginRequest(BaseModel):
    mobile_number: str
    pin: str

    @field_validator("mobile_number")
    @classmethod
    def validate_mobile(cls, v: str) -> str:
        return v.strip().replace(" ", "").replace("-", "")

    @field_validator("pin")
    @classmethod
    def validate_pin(cls, v: str) -> str:
        if len(v) != 6 or not v.isdigit():
            raise ValueError("PIN must be exactly 6 digits.")
        return v


class UserPublic(BaseModel):
    id: str
    name: str
    mobile_number: str
    created_at: datetime


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserPublic


# ---------- Purchase Orders ----------
class PurchaseOrderCreate(BaseModel):
    product_name: str = Field(..., min_length=1, max_length=120)
    supplier_name: str = Field(..., min_length=1, max_length=120)
    customer_name: Optional[str] = None
    quantity: int = Field(..., gt=0)
    mrp_price: float = Field(..., ge=0)
    actual_price: float = Field(..., ge=0)
    sold_price: Optional[float] = Field(None, ge=0)
    purchase_date: str  # ISO date YYYY-MM-DD
    sale_date: Optional[str] = None

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v: str) -> str:
        datetime.strptime(v, "%Y-%m-%d")
        return v

    @field_validator("sale_date")
    @classmethod
    def validate_sale_date(cls, v: Optional[str]) -> Optional[str]:
        if v is None or v == "":
            return None
        datetime.strptime(v, "%Y-%m-%d")
        return v


class PurchaseOrderUpdate(PurchaseOrderCreate):
    pass


class PurchaseOrder(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    po_number: str
    user_id: str
    product_name: str
    supplier_name: str
    customer_name: Optional[str] = None
    quantity: int
    mrp_price: float
    actual_price: float
    sold_price: Optional[float] = None
    purchase_date: str
    sale_date: Optional[str] = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


class DashboardStats(BaseModel):
    total_orders: int
    total_purchase_value: float
    total_sales_value: float
    net_profit: float
    sold_orders: int
    in_stock_orders: int
    total_quantity: int


class MonthlyStat(BaseModel):
    month: str  # YYYY-MM
    label: str  # e.g. "Feb 2026"
    investment: float
    sold_amount: float
    profit: float
    loss: float
    net: float
