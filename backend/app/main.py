from fastapi import FastAPI
from sqlalchemy import create_engine
import os
from fastapi import Depends
from app.api.auth import get_current_user


app = FastAPI()

DATABASE_URL = os.getenv("DATABASE_URL")
engine = create_engine(DATABASE_URL)

def get_current_user():
    return {"user": "test"}

@app.get("/")
def root():
    return {"message": "Backend running! Finnaly .. hhhh"}

@app.get("/testdb")
def test_db():
    try:
        with engine.connect() as conn:
            return {"status": "connected"}
    except Exception as e:
        return {"status": "error", "detail": str(e)}

@app.get("/protected")
def protected(user=Depends(get_current_user)):
    return {"user": user}