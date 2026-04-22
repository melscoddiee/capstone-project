from fastapi import FastAPI, Depends
from sqlalchemy import create_engine
import os
import threading
from fastapi.middleware.cors import CORSMiddleware

# ✅ pakai auth asli
from app.api.auth import get_current_user

# ✅ import router admin
from app.api.admin import router as admin_router
from app.api.driver import router as driver_router
from app.api.pickup import router as pickup_router
from app.api.procurement import router as procurement_router
from app.api.resources import router as resources_router
from app.api.route import router as route_router
from app.services.pickup_generation_service import run_pickup_generation_scheduler

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(DATABASE_URL)
AUTO_GENERATE_PICKUP_JOBS = os.getenv("AUTO_GENERATE_PICKUP_JOBS", "true").lower() == "true"
AUTO_GENERATE_LOOKAHEAD_DAYS = int(os.getenv("AUTO_GENERATE_LOOKAHEAD_DAYS", "1"))
AUTO_GENERATE_INTERVAL_MINUTES = int(os.getenv("AUTO_GENERATE_INTERVAL_MINUTES", "30"))
pickup_scheduler_stop_event = threading.Event()
pickup_scheduler_thread = None


# ROOT
@app.get("/")
def root():
    return {"message": "Backend running! 🚀"}


# TEST DB
@app.get("/testdb")
def test_db():
    try:
        with engine.connect() as conn:
            return {"status": "connected"}
    except Exception as e:
        return {"status": "error", "detail": str(e)}


# 🔐 PROTECTED ROUTE (TEST LOGIN)
@app.get("/protected")
def protected(user=Depends(get_current_user)):
    return {"user": user}


# 🔥 REGISTER ADMIN ROUTES
app.include_router(admin_router, prefix="/admin", tags=["Admin"])
app.include_router(driver_router, prefix="/driver", tags=["Driver"])
app.include_router(pickup_router, prefix="/pickup", tags=["Pickup"])
app.include_router(procurement_router, prefix="/procurement", tags=["Procurement"])
app.include_router(resources_router, prefix="/resources", tags=["Resources"])
app.include_router(route_router, prefix="/route", tags=["Route"])


@app.on_event("startup")
def startup_pickup_scheduler():
    global pickup_scheduler_thread

    if not AUTO_GENERATE_PICKUP_JOBS or pickup_scheduler_thread:
        return

    pickup_scheduler_stop_event.clear()
    pickup_scheduler_thread = threading.Thread(
        target=run_pickup_generation_scheduler,
        args=(pickup_scheduler_stop_event, AUTO_GENERATE_LOOKAHEAD_DAYS, AUTO_GENERATE_INTERVAL_MINUTES),
        daemon=True,
        name="pickup-generation-scheduler",
    )
    pickup_scheduler_thread.start()


@app.on_event("shutdown")
def shutdown_pickup_scheduler():
    global pickup_scheduler_thread
    pickup_scheduler_stop_event.set()
    pickup_scheduler_thread = None

# from fastapi import FastAPI
# from sqlalchemy import create_engine
# import os
# from fastapi import Depends
# from app.api.auth import get_current_user


# app = FastAPI()

# DATABASE_URL = os.getenv("DATABASE_URL")
# engine = create_engine(DATABASE_URL)

# def get_current_user():
#     return {"user": "test"}

# @app.get("/")
# def root():
#     return {"message": "Backend running! Finnaly .. hhhh"}

# @app.get("/testdb")
# def test_db():
#     try:
#         with engine.connect() as conn:
#             return {"status": "connected"}
#     except Exception as e:
#         return {"status": "error", "detail": str(e)}

# @app.get("/protected")
# def protected(user=Depends(get_current_user)):
#     return {"user": user}
