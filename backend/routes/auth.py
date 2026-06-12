import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status, Depends
from pymongo.errors import DuplicateKeyError

from database import db
from models import RegisterRequest, LoginRequest, TokenResponse, UserPublic
from auth_utils import hash_pin, verify_pin, create_access_token, get_current_user

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest):
    existing = await db.users.find_one({"mobile_number": payload.mobile_number})
    if existing:
        raise HTTPException(status_code=400, detail="An account with this mobile number already exists.")

    now = datetime.now(timezone.utc)
    user_doc = {
        "id": str(uuid.uuid4()),
        "name": payload.name.strip(),
        "mobile_number": payload.mobile_number,
        "pin_hash": hash_pin(payload.pin),
        "created_at": now,
        "updated_at": now,
    }
    try:
        await db.users.insert_one(user_doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=400, detail="An account with this mobile number already exists.")

    user = UserPublic(id=user_doc["id"], name=user_doc["name"],
                      mobile_number=user_doc["mobile_number"], created_at=now)
    return TokenResponse(access_token=create_access_token(user.id), user=user)


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest):
    user_doc = await db.users.find_one({"mobile_number": payload.mobile_number})
    if not user_doc or not verify_pin(payload.pin, user_doc["pin_hash"]):
        raise HTTPException(status_code=401, detail="Invalid mobile number or PIN.")

    user = UserPublic(id=user_doc["id"], name=user_doc["name"],
                      mobile_number=user_doc["mobile_number"], created_at=user_doc["created_at"])
    return TokenResponse(access_token=create_access_token(user.id), user=user)


@router.get("/me", response_model=UserPublic)
async def me(current_user: dict = Depends(get_current_user)):
    return UserPublic(**current_user)
