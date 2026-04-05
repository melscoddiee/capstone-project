# from sqlalchemy import create_engine
# import os

# DATABASE_URL = os.getenv("DATABASE_URL")

# print("DATABASE_URL:", DATABASE_URL)  # debug

# engine = create_engine(DATABASE_URL)

# def test_connection():
#     try:
#         with engine.connect() as conn:
#             print("✅ Connected to Supabase!")
#     except Exception as e:
#         print("❌ Connection failed:", e)

engine = create_engine(
    DATABASE_URL,
    connect_args={"sslmode": "require"}
)