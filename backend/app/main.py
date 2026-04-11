from fastapi import FastAPI, Depends
from sqlalchemy import create_engine
import os
from fastapi.middleware.cors import CORSMiddleware

# ✅ pakai auth asli
from app.api.auth import get_current_user

# ✅ import router admin
from app.api.admin import router as admin_router
from app.api.procurement import router as procurement_router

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
app.include_router(procurement_router, prefix="/procurement", tags=["Procurement"])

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
