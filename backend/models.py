from pydantic import BaseModel, Field, field_validator
from typing import Optional
from datetime import datetime, timezone
import uuid


def utcnow():
    return datetime.now(timezone.utc)


def _validate_iso_date(v: str) -> str:
    datetime.strptime(v, "%Y-%m-%d")
    return v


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
    quantity: int = Field(..., gt=0)
    mrp_price: float = Field(..., ge=0)
    actual_price: float = Field(..., ge=0)
    selling_price: Optional[float] = Field(None, ge=0)
    purchase_date: str  # ISO date YYYY-MM-DD

    @field_validator("purchase_date")
    @classmethod
    def validate_purchase_date(cls, v: str) -> str:
        return _validate_iso_date(v)


class PurchaseOrderUpdate(PurchaseOrderCreate):
    pass


class PurchaseOrder(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    po_number: str
    user_id: str
    product_name: str
    supplier_name: str
    quantity: int
    mrp_price: float
    actual_price: float
    selling_price: Optional[float] = None
    purchase_date: str
    sold_quantity: int = 0
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


# ---------- Sales ----------
class SaleCreate(BaseModel):
    po_id: str
    customer_name: Optional[str] = None
    quantity: int = Field(..., gt=0)
    sold_price: float = Field(..., ge=0)
    sale_date: str  # ISO date YYYY-MM-DD

    @field_validator("sale_date")
    @classmethod
    def validate_sale_date(cls, v: str) -> str:
        return _validate_iso_date(v)


class SaleUpdate(SaleCreate):
    pass


class Sale(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    sale_number: str
    user_id: str
    po_id: str
    po_number: str
    product_name: str
    supplier_name: str
    actual_price: float  # snapshot from PO for profit calc
    customer_name: Optional[str] = None
    quantity: int
    sold_price: float
    sale_date: str
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)


# ---------- Dashboard ----------
class DashboardStats(BaseModel):
    total_orders: int
    total_sales: int
    purchased_items: int
    sold_items: int
    in_stock_items: int
    total_purchase_value: float
    total_sales_value: float
    net_profit: float


class MonthlyStat(BaseModel):
    month: str  # YYYY-MM
    label: str  # e.g. "Feb 2026"
    investment: float
    sold_amount: float
    profit: float
    loss: float
    net: float
