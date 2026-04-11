import jwt
from fastapi import Request, HTTPException
from app.core.supabase_client import supabase_admin


def get_current_user(request: Request):
    auth = request.headers.get("Authorization")

    if not auth:
        raise HTTPException(status_code=401, detail="No auth header")

    token = auth.split(" ")[1]

    try:
        payload = jwt.decode(token, options={"verify_signature": False})

        user_id = payload.get("sub")

        # 🔥 ambil profile dari DB
        profile = supabase_admin.table("profiles") \
            .select("*") \
            .eq("id", user_id) \
            .single() \
            .execute()

        if not profile.data:
            raise HTTPException(status_code=401, detail="User not found")

        return profile.data

    except Exception as e:
        raise HTTPException(status_code=401, detail=str(e))

# import jwt
# from fastapi import Request, HTTPException

# def get_current_user(request: Request):
#     auth = request.headers.get("Authorization")

#     if not auth:
#         raise HTTPException(status_code=401)

#     token = auth.split(" ")[1]

#     try:
#         payload = jwt.decode(token, options={"verify_signature": False})
#         return payload
#     except:
#         raise HTTPException(status_code=401)
