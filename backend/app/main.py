from fastapi import FastAPI
from sqlalchemy import create_engine
from fastapi import Depends
from app.api.auth import get_current_user

from dotenv import load_dotenv
import os

load_dotenv(os.path.join(os.path.dirname(__file__), "..", "..", ".env.docker"))

app = FastAPI()

DATABASE_URL = os.getenv("DATABASE_URL")
print("DATABASE_URL:", DATABASE_URL)
engine = create_engine(DATABASE_URL)

def get_current_user():
    return {"user": "test"}

@app.get("/")
def root():
    return {"message": "Backend running! Finally .. hhhh"}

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