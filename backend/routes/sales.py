from datetime import datetime, timezone
from typing import Optional, List

from fastapi import APIRouter, HTTPException, Depends, Query

from database import db
from models import SaleCreate, SaleUpdate, Sale
from auth_utils import get_current_user
from routes.purchase_orders import sold_quantity_for_po

router = APIRouter(tags=["sales"])


async def _next_sale_number(user_id: str) -> str:
    count = await db.sales.count_documents({"user_id": user_id})
    return f"S-{count + 1:04d}"


async def _get_po_or_404(user_id: str, po_id: str) -> dict:
    po = await db.purchase_orders.find_one({"id": po_id, "user_id": user_id}, {"_id": 0})
    if not po:
        raise HTTPException(status_code=404, detail="Purchase order not found.")
    return po


@router.post("/sales", response_model=Sale, status_code=201)
async def create_sale(payload: SaleCreate, user: dict = Depends(get_current_user)):
    po = await _get_po_or_404(user["id"], payload.po_id)
    already_sold = await sold_quantity_for_po(user["id"], payload.po_id)
    remaining = po["quantity"] - already_sold
    if payload.quantity > remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Only {remaining} piece(s) left in stock for {po['po_number']}.",
        )
    if payload.sale_date < po["purchase_date"]:
        raise HTTPException(status_code=400, detail="Sale date cannot be before purchase date.")

    sale = Sale(
        sale_number=await _next_sale_number(user["id"]),
        user_id=user["id"],
        po_id=po["id"],
        po_number=po["po_number"],
        product_name=po["product_name"],
        supplier_name=po["supplier_name"],
        actual_price=po["actual_price"],
        customer_name=(payload.customer_name or "").strip() or None,
        quantity=payload.quantity,
        sold_price=payload.sold_price,
        sale_date=payload.sale_date,
    )
    await db.sales.insert_one(sale.model_dump())
    return sale


@router.get("/sales", response_model=List[Sale])
async def list_sales(
    user: dict = Depends(get_current_user),
    search: Optional[str] = Query(None),
    from_date: Optional[str] = Query(None),
    to_date: Optional[str] = Query(None),
):
    query: dict = {"user_id": user["id"]}
    if search:
        query["$or"] = [
            {"sale_number": {"$regex": search, "$options": "i"}},
            {"po_number": {"$regex": search, "$options": "i"}},
            {"product_name": {"$regex": search, "$options": "i"}},
            {"customer_name": {"$regex": search, "$options": "i"}},
        ]
    date_filter = {}
    if from_date:
        date_filter["$gte"] = from_date
    if to_date:
        date_filter["$lte"] = to_date
    if date_filter:
        query["sale_date"] = date_filter

    docs = await db.sales.find(query, {"_id": 0}).sort("created_at", -1).to_list(1000)
    return [Sale(**d) for d in docs]


@router.get("/sales/{sale_id}", response_model=Sale)
async def get_sale(sale_id: str, user: dict = Depends(get_current_user)):
    doc = await db.sales.find_one({"id": sale_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Sale not found.")
    return Sale(**doc)


@router.put("/sales/{sale_id}", response_model=Sale)
async def update_sale(sale_id: str, payload: SaleUpdate, user: dict = Depends(get_current_user)):
    doc = await db.sales.find_one({"id": sale_id, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Sale not found.")
    po = await _get_po_or_404(user["id"], payload.po_id)
    other_sold = await sold_quantity_for_po(user["id"], payload.po_id, exclude_sale_id=sale_id)
    remaining = po["quantity"] - other_sold
    if payload.quantity > remaining:
        raise HTTPException(
            status_code=400,
            detail=f"Only {remaining} piece(s) available for {po['po_number']}.",
        )
    if payload.sale_date < po["purchase_date"]:
        raise HTTPException(status_code=400, detail="Sale date cannot be before purchase date.")

    updates = {
        "po_id": po["id"],
        "po_number": po["po_number"],
        "product_name": po["product_name"],
        "supplier_name": po["supplier_name"],
        "actual_price": po["actual_price"],
        "customer_name": (payload.customer_name or "").strip() or None,
        "quantity": payload.quantity,
        "sold_price": payload.sold_price,
        "sale_date": payload.sale_date,
        "updated_at": datetime.now(timezone.utc),
    }
    await db.sales.update_one({"id": sale_id, "user_id": user["id"]}, {"$set": updates})
    doc.update(updates)
    return Sale(**doc)


@router.delete("/sales/{sale_id}", status_code=204)
async def delete_sale(sale_id: str, user: dict = Depends(get_current_user)):
    result = await db.sales.delete_one({"id": sale_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Sale not found.")
