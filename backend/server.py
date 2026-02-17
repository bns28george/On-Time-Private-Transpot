from fastapi import FastAPI, APIRouter, HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timedelta
from passlib.context import CryptContext
from jose import JWTError, jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Security
SECRET_KEY = "rideshare-secret-key-change-in-production"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_DAYS = 30

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")
security = HTTPBearer()

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# ============ MODELS ============

class UserBase(BaseModel):
    username: str
    name: str
    phone: Optional[str] = None
    role: str = "driver"  # admin or driver

class UserCreate(UserBase):
    password: str

class User(UserBase):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    created_at: datetime = Field(default_factory=datetime.utcnow)

class UserResponse(BaseModel):
    id: str
    username: str
    name: str
    phone: Optional[str]
    role: str
    created_at: datetime

class LoginRequest(BaseModel):
    username: str
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    user: UserResponse

class GPSLocation(BaseModel):
    latitude: float
    longitude: float
    timestamp: datetime = Field(default_factory=datetime.utcnow)

class Stop(BaseModel):
    address: str
    order: int

class Toll(BaseModel):
    description: str
    amount: float
    added_by: str = "admin"  # admin or driver
    added_at: datetime = Field(default_factory=datetime.utcnow)

class TripCreate(BaseModel):
    pickup_address: str
    dropoff_address: str
    stops: List[Stop] = []
    pickup_time: datetime
    assigned_driver_id: Optional[str] = None
    driver_earnings: float = 0.0
    distance_miles: Optional[float] = None
    estimated_time_minutes: Optional[int] = None
    notes: Optional[str] = None
    tolls: List[Toll] = []

class TripUpdate(BaseModel):
    pickup_address: Optional[str] = None
    dropoff_address: Optional[str] = None
    stops: Optional[List[Stop]] = None
    pickup_time: Optional[datetime] = None
    assigned_driver_id: Optional[str] = None
    driver_earnings: Optional[float] = None
    distance_miles: Optional[float] = None
    estimated_time_minutes: Optional[int] = None
    notes: Optional[str] = None
    status: Optional[str] = None
    tolls: Optional[List[Toll]] = None

class Trip(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    pickup_address: str
    dropoff_address: str
    stops: List[Stop] = []
    pickup_time: datetime
    assigned_driver_id: Optional[str] = None
    driver_name: Optional[str] = None
    driver_earnings: float = 0.0
    distance_miles: Optional[float] = None
    estimated_time_minutes: Optional[int] = None
    status: str = "pending"
    gps_start: Optional[GPSLocation] = None
    gps_end: Optional[GPSLocation] = None
    notes: Optional[str] = None
    tolls: List[Toll] = []
    total_tolls: float = 0.0
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)

class StatusUpdate(BaseModel):
    status: str

class GPSUpdate(BaseModel):
    latitude: float
    longitude: float

class AddTollRequest(BaseModel):
    description: str
    amount: float

# ============ HELPER FUNCTIONS ============

def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

def get_password_hash(password: str) -> str:
    return pwd_context.hash(password)

def create_access_token(data: dict) -> str:
    to_encode = data.copy()
    expire = datetime.utcnow() + timedelta(days=ACCESS_TOKEN_EXPIRE_DAYS)
    to_encode.update({"exp": expire})
    encoded_jwt = jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)
    return encoded_jwt

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)) -> dict:
    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_id: str = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Invalid token")
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    
    user = await db.users.find_one({"id": user_id})
    if user is None:
        raise HTTPException(status_code=401, detail="User not found")
    return user

async def get_admin_user(current_user: dict = Depends(get_current_user)) -> dict:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return current_user

# ============ AUTH ROUTES ============

@api_router.post("/auth/register", response_model=UserResponse)
async def register_user(user_data: UserCreate, current_user: dict = Depends(get_admin_user)):
    """Register a new user (admin only)"""
    # Check if username exists
    existing = await db.users.find_one({"username": user_data.username})
    if existing:
        raise HTTPException(status_code=400, detail="Username already exists")
    
    # Create user
    user_dict = user_data.dict()
    user_dict["password"] = get_password_hash(user_dict["password"])
    user_dict["id"] = str(uuid.uuid4())
    user_dict["created_at"] = datetime.utcnow()
    
    await db.users.insert_one(user_dict)
    
    return UserResponse(
        id=user_dict["id"],
        username=user_dict["username"],
        name=user_dict["name"],
        phone=user_dict.get("phone"),
        role=user_dict["role"],
        created_at=user_dict["created_at"]
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(login_data: LoginRequest):
    """Login and get access token"""
    user = await db.users.find_one({"username": login_data.username})
    if not user or not verify_password(login_data.password, user["password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    access_token = create_access_token(data={"sub": user["id"]})
    
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        user=UserResponse(
            id=user["id"],
            username=user["username"],
            name=user["name"],
            phone=user.get("phone"),
            role=user["role"],
            created_at=user["created_at"]
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(current_user: dict = Depends(get_current_user)):
    """Get current user info"""
    return UserResponse(
        id=current_user["id"],
        username=current_user["username"],
        name=current_user["name"],
        phone=current_user.get("phone"),
        role=current_user["role"],
        created_at=current_user["created_at"]
    )

# ============ SEED ADMIN ============

@api_router.post("/auth/seed-admin")
async def seed_admin():
    """Create initial admin user if none exists"""
    existing = await db.users.find_one({"role": "admin"})
    if existing:
        return {"message": "Admin already exists", "username": existing["username"]}
    
    admin_dict = {
        "id": str(uuid.uuid4()),
        "username": "admin",
        "password": get_password_hash("admin123"),
        "name": "Administrador",
        "phone": "",
        "role": "admin",
        "created_at": datetime.utcnow()
    }
    
    await db.users.insert_one(admin_dict)
    return {"message": "Admin created", "username": "admin", "password": "admin123"}

# ============ DRIVER ROUTES ============

@api_router.get("/drivers", response_model=List[UserResponse])
async def get_drivers(current_user: dict = Depends(get_admin_user)):
    """Get all drivers (admin only)"""
    drivers = await db.users.find({"role": "driver"}).to_list(1000)
    return [UserResponse(
        id=d["id"],
        username=d["username"],
        name=d["name"],
        phone=d.get("phone"),
        role=d["role"],
        created_at=d["created_at"]
    ) for d in drivers]

@api_router.delete("/drivers/{driver_id}")
async def delete_driver(driver_id: str, current_user: dict = Depends(get_admin_user)):
    """Delete a driver (admin only)"""
    result = await db.users.delete_one({"id": driver_id, "role": "driver"})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Driver not found")
    return {"message": "Driver deleted"}

# ============ TRIP ROUTES ============

@api_router.post("/trips", response_model=Trip)
async def create_trip(trip_data: TripCreate, current_user: dict = Depends(get_admin_user)):
    """Create a new trip (admin only)"""
    trip_dict = trip_data.dict()
    trip_dict["id"] = str(uuid.uuid4())
    trip_dict["status"] = "pending" if not trip_data.assigned_driver_id else "assigned"
    trip_dict["gps_start"] = None
    trip_dict["gps_end"] = None
    trip_dict["created_at"] = datetime.utcnow()
    trip_dict["updated_at"] = datetime.utcnow()
    
    # Get driver name if assigned
    if trip_data.assigned_driver_id:
        driver = await db.users.find_one({"id": trip_data.assigned_driver_id})
        trip_dict["driver_name"] = driver["name"] if driver else None
    else:
        trip_dict["driver_name"] = None
    
    # Convert stops to dict format
    trip_dict["stops"] = [s.dict() if hasattr(s, 'dict') else s for s in trip_dict.get("stops", [])]
    
    await db.trips.insert_one(trip_dict)
    return Trip(**trip_dict)

@api_router.get("/trips", response_model=List[Trip])
async def get_trips(current_user: dict = Depends(get_current_user)):
    """Get trips - admin sees all, drivers see only assigned"""
    if current_user["role"] == "admin":
        trips = await db.trips.find().sort("pickup_time", -1).to_list(1000)
    else:
        trips = await db.trips.find({"assigned_driver_id": current_user["id"]}).sort("pickup_time", -1).to_list(1000)
    
    return [Trip(**t) for t in trips]

@api_router.get("/trips/{trip_id}", response_model=Trip)
async def get_trip(trip_id: str, current_user: dict = Depends(get_current_user)):
    """Get a specific trip"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    return Trip(**trip)

@api_router.put("/trips/{trip_id}", response_model=Trip)
async def update_trip(trip_id: str, trip_data: TripUpdate, current_user: dict = Depends(get_admin_user)):
    """Update a trip (admin only)"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    update_dict = {k: v for k, v in trip_data.dict().items() if v is not None}
    update_dict["updated_at"] = datetime.utcnow()
    
    # Convert stops to dict format if present
    if "stops" in update_dict:
        update_dict["stops"] = [s.dict() if hasattr(s, 'dict') else s for s in update_dict["stops"]]
    
    # Update driver name if driver changed
    if "assigned_driver_id" in update_dict:
        if update_dict["assigned_driver_id"]:
            driver = await db.users.find_one({"id": update_dict["assigned_driver_id"]})
            update_dict["driver_name"] = driver["name"] if driver else None
            if trip["status"] == "pending":
                update_dict["status"] = "assigned"
        else:
            update_dict["driver_name"] = None
    
    await db.trips.update_one({"id": trip_id}, {"$set": update_dict})
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

@api_router.delete("/trips/{trip_id}")
async def delete_trip(trip_id: str, current_user: dict = Depends(get_admin_user)):
    """Delete a trip (admin only)"""
    result = await db.trips.delete_one({"id": trip_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Trip not found")
    return {"message": "Trip deleted"}

@api_router.put("/trips/{trip_id}/status", response_model=Trip)
async def update_trip_status(trip_id: str, status_data: StatusUpdate, current_user: dict = Depends(get_current_user)):
    """Update trip status (driver can update their assigned trips)"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    valid_statuses = ["pending", "assigned", "accepted", "in_progress", "completed", "cancelled"]
    if status_data.status not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
    
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {"status": status_data.status, "updated_at": datetime.utcnow()}}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

# ============ DRIVER ADD STOP ============

class AddStopRequest(BaseModel):
    address: str

@api_router.post("/trips/{trip_id}/add-stop", response_model=Trip)
async def driver_add_stop(trip_id: str, stop_data: AddStopRequest, current_user: dict = Depends(get_current_user)):
    """Allow driver to add a stop to their assigned trip"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access - driver must be assigned to this trip
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Only allow adding stops if trip is not completed or cancelled
    if trip.get("status") in ["completed", "cancelled"]:
        raise HTTPException(status_code=400, detail="Cannot add stops to completed or cancelled trips")
    
    # Get current stops
    current_stops = trip.get("stops", [])
    
    # Add new stop with next order number
    new_order = len(current_stops) + 1
    new_stop = {"address": stop_data.address, "order": new_order, "added_by_driver": True}
    current_stops.append(new_stop)
    
    # Update trip
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {"stops": current_stops, "updated_at": datetime.utcnow()}}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

@api_router.delete("/trips/{trip_id}/stops/{stop_order}", response_model=Trip)
async def driver_remove_stop(trip_id: str, stop_order: int, current_user: dict = Depends(get_current_user)):
    """Allow driver to remove a stop they added"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Only allow removing stops if trip is not completed or cancelled
    if trip.get("status") in ["completed", "cancelled"]:
        raise HTTPException(status_code=400, detail="Cannot modify completed or cancelled trips")
    
    # Get current stops and remove the specified one
    current_stops = trip.get("stops", [])
    new_stops = [s for s in current_stops if s.get("order") != stop_order]
    
    # Reorder remaining stops
    for i, stop in enumerate(new_stops):
        stop["order"] = i + 1
    
    # Update trip
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {"stops": new_stops, "updated_at": datetime.utcnow()}}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

# ============ TOLL ENDPOINTS ============

@api_router.post("/trips/{trip_id}/tolls", response_model=Trip)
async def add_toll(trip_id: str, toll_data: AddTollRequest, current_user: dict = Depends(get_current_user)):
    """Add a toll to a trip (admin or assigned driver)"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Create toll entry
    new_toll = {
        "description": toll_data.description,
        "amount": toll_data.amount,
        "added_by": "admin" if current_user["role"] == "admin" else "driver",
        "added_by_name": current_user["name"],
        "added_at": datetime.utcnow().isoformat()
    }
    
    # Get current tolls and add new one
    current_tolls = trip.get("tolls", [])
    current_tolls.append(new_toll)
    
    # Calculate total tolls
    total_tolls = sum(t.get("amount", 0) for t in current_tolls)
    
    # Update trip
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {
            "tolls": current_tolls,
            "total_tolls": total_tolls,
            "updated_at": datetime.utcnow()
        }}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

@api_router.delete("/trips/{trip_id}/tolls/{toll_index}", response_model=Trip)
async def remove_toll(trip_id: str, toll_index: int, current_user: dict = Depends(get_current_user)):
    """Remove a toll from a trip"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get current tolls
    current_tolls = trip.get("tolls", [])
    
    if toll_index < 0 or toll_index >= len(current_tolls):
        raise HTTPException(status_code=400, detail="Invalid toll index")
    
    # Remove toll
    current_tolls.pop(toll_index)
    
    # Recalculate total
    total_tolls = sum(t.get("amount", 0) for t in current_tolls)
    
    # Update trip
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {
            "tolls": current_tolls,
            "total_tolls": total_tolls,
            "updated_at": datetime.utcnow()
        }}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

@api_router.put("/trips/{trip_id}/gps-start", response_model=Trip)
async def record_gps_start(trip_id: str, gps_data: GPSUpdate, current_user: dict = Depends(get_current_user)):
    """Record GPS location at trip start"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    gps_location = {
        "latitude": gps_data.latitude,
        "longitude": gps_data.longitude,
        "timestamp": datetime.utcnow()
    }
    
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {
            "gps_start": gps_location,
            "status": "in_progress",
            "updated_at": datetime.utcnow()
        }}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

@api_router.put("/trips/{trip_id}/gps-end", response_model=Trip)
async def record_gps_end(trip_id: str, gps_data: GPSUpdate, current_user: dict = Depends(get_current_user)):
    """Record GPS location at trip end"""
    trip = await db.trips.find_one({"id": trip_id})
    if not trip:
        raise HTTPException(status_code=404, detail="Trip not found")
    
    # Check access
    if current_user["role"] != "admin" and trip.get("assigned_driver_id") != current_user["id"]:
        raise HTTPException(status_code=403, detail="Access denied")
    
    gps_location = {
        "latitude": gps_data.latitude,
        "longitude": gps_data.longitude,
        "timestamp": datetime.utcnow()
    }
    
    await db.trips.update_one(
        {"id": trip_id},
        {"$set": {
            "gps_end": gps_location,
            "status": "completed",
            "updated_at": datetime.utcnow()
        }}
    )
    
    updated_trip = await db.trips.find_one({"id": trip_id})
    return Trip(**updated_trip)

# ============ HEALTH CHECK ============

@api_router.get("/")
async def root():
    return {"message": "On Time Private Transport API is running"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow()}

# ============ STATISTICS & REPORTS ============

@api_router.get("/stats/overview")
async def get_overview_stats(current_user: dict = Depends(get_admin_user)):
    """Get overview statistics (admin only)"""
    # Total trips by status
    pipeline = [
        {"$group": {"_id": "$status", "count": {"$sum": 1}, "total_earnings": {"$sum": "$driver_earnings"}}}
    ]
    status_stats = await db.trips.aggregate(pipeline).to_list(100)
    
    # Total drivers
    total_drivers = await db.users.count_documents({"role": "driver"})
    
    # Total earnings
    total_pipeline = [
        {"$match": {"status": "completed"}},
        {"$group": {"_id": None, "total": {"$sum": "$driver_earnings"}, "count": {"$sum": 1}, "total_miles": {"$sum": "$distance_miles"}}}
    ]
    total_stats = await db.trips.aggregate(total_pipeline).to_list(1)
    
    # Today's trips
    today = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    today_trips = await db.trips.count_documents({"pickup_time": {"$gte": today}})
    
    # This week's trips
    week_start = today - timedelta(days=today.weekday())
    week_trips = await db.trips.count_documents({"pickup_time": {"$gte": week_start}})
    
    return {
        "status_breakdown": {s["_id"]: {"count": s["count"], "earnings": s["total_earnings"]} for s in status_stats},
        "total_drivers": total_drivers,
        "completed_stats": total_stats[0] if total_stats else {"total": 0, "count": 0, "total_miles": 0},
        "today_trips": today_trips,
        "week_trips": week_trips,
    }

@api_router.get("/stats/driver/{driver_id}")
async def get_driver_stats(driver_id: str, current_user: dict = Depends(get_current_user)):
    """Get statistics for a specific driver"""
    # Check access - admin can see all, drivers can only see their own
    if current_user["role"] != "admin" and current_user["id"] != driver_id:
        raise HTTPException(status_code=403, detail="Access denied")
    
    # Get driver info
    driver = await db.users.find_one({"id": driver_id})
    if not driver:
        raise HTTPException(status_code=404, detail="Driver not found")
    
    # Total completed trips and earnings
    pipeline = [
        {"$match": {"assigned_driver_id": driver_id, "status": "completed"}},
        {"$group": {
            "_id": None, 
            "total_earnings": {"$sum": "$driver_earnings"},
            "total_trips": {"$sum": 1},
            "total_miles": {"$sum": "$distance_miles"}
        }}
    ]
    stats = await db.trips.aggregate(pipeline).to_list(1)
    
    # Monthly breakdown
    monthly_pipeline = [
        {"$match": {"assigned_driver_id": driver_id, "status": "completed"}},
        {"$group": {
            "_id": {"year": {"$year": "$pickup_time"}, "month": {"$month": "$pickup_time"}},
            "earnings": {"$sum": "$driver_earnings"},
            "trips": {"$sum": 1}
        }},
        {"$sort": {"_id.year": -1, "_id.month": -1}},
        {"$limit": 12}
    ]
    monthly = await db.trips.aggregate(monthly_pipeline).to_list(12)
    
    # Pending earnings (trips completed but not in a specific "paid" status - for future use)
    pending_pipeline = [
        {"$match": {"assigned_driver_id": driver_id, "status": {"$in": ["assigned", "accepted", "in_progress"]}}},
        {"$group": {"_id": None, "pending_earnings": {"$sum": "$driver_earnings"}, "pending_trips": {"$sum": 1}}}
    ]
    pending = await db.trips.aggregate(pending_pipeline).to_list(1)
    
    return {
        "driver_name": driver["name"],
        "total_earnings": stats[0]["total_earnings"] if stats else 0,
        "total_trips": stats[0]["total_trips"] if stats else 0,
        "total_miles": stats[0]["total_miles"] if stats else 0,
        "pending_earnings": pending[0]["pending_earnings"] if pending else 0,
        "pending_trips": pending[0]["pending_trips"] if pending else 0,
        "monthly_breakdown": [
            {"year": m["_id"]["year"], "month": m["_id"]["month"], "earnings": m["earnings"], "trips": m["trips"]}
            for m in monthly
        ]
    }

@api_router.get("/trips/filter")
async def filter_trips(
    status: Optional[str] = None,
    driver_id: Optional[str] = None,
    date_from: Optional[str] = None,
    date_to: Optional[str] = None,
    current_user: dict = Depends(get_current_user)
):
    """Filter trips by status, driver, and date range"""
    query = {}
    
    # Drivers can only see their own trips
    if current_user["role"] != "admin":
        query["assigned_driver_id"] = current_user["id"]
    elif driver_id:
        query["assigned_driver_id"] = driver_id
    
    if status:
        query["status"] = status
    
    if date_from:
        try:
            from_date = datetime.fromisoformat(date_from.replace('Z', '+00:00'))
            query["pickup_time"] = {"$gte": from_date}
        except:
            pass
    
    if date_to:
        try:
            to_date = datetime.fromisoformat(date_to.replace('Z', '+00:00'))
            if "pickup_time" in query:
                query["pickup_time"]["$lte"] = to_date
            else:
                query["pickup_time"] = {"$lte": to_date}
        except:
            pass
    
    trips = await db.trips.find(query).sort("pickup_time", -1).to_list(1000)
    return [Trip(**t) for t in trips]

# ============ NOTIFICATIONS ============

class Notification(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    title: str
    body: str
    data: Optional[dict] = None
    read: bool = False
    created_at: datetime = Field(default_factory=datetime.utcnow)

class NotificationCreate(BaseModel):
    user_id: str
    title: str
    body: str
    data: Optional[dict] = None

@api_router.post("/notifications")
async def create_notification(notif: NotificationCreate, current_user: dict = Depends(get_admin_user)):
    """Create a notification for a user (admin only)"""
    notif_dict = notif.dict()
    notif_dict["id"] = str(uuid.uuid4())
    notif_dict["read"] = False
    notif_dict["created_at"] = datetime.utcnow()
    
    await db.notifications.insert_one(notif_dict)
    return Notification(**notif_dict)

@api_router.get("/notifications")
async def get_notifications(current_user: dict = Depends(get_current_user)):
    """Get notifications for current user"""
    notifications = await db.notifications.find(
        {"user_id": current_user["id"]}
    ).sort("created_at", -1).to_list(100)
    return [Notification(**n) for n in notifications]

@api_router.put("/notifications/{notif_id}/read")
async def mark_notification_read(notif_id: str, current_user: dict = Depends(get_current_user)):
    """Mark a notification as read"""
    result = await db.notifications.update_one(
        {"id": notif_id, "user_id": current_user["id"]},
        {"$set": {"read": True}}
    )
    if result.modified_count == 0:
        raise HTTPException(status_code=404, detail="Notification not found")
    return {"message": "Notification marked as read"}

@api_router.get("/notifications/unread-count")
async def get_unread_count(current_user: dict = Depends(get_current_user)):
    """Get count of unread notifications"""
    count = await db.notifications.count_documents({"user_id": current_user["id"], "read": False})
    return {"unread_count": count}

# ============ PUSH TOKEN MANAGEMENT ============

class PushTokenCreate(BaseModel):
    token: str
    platform: str  # ios, android, web

@api_router.post("/push-token")
async def register_push_token(token_data: PushTokenCreate, current_user: dict = Depends(get_current_user)):
    """Register push notification token for current user"""
    await db.users.update_one(
        {"id": current_user["id"]},
        {"$set": {"push_token": token_data.token, "platform": token_data.platform}}
    )
    return {"message": "Push token registered"}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
