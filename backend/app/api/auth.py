import jwt
from fastapi import Request, HTTPException

def get_current_user(request: Request):
    auth = request.headers.get("Authorization")

    if not auth:
        raise HTTPException(status_code=401)

    token = auth.split(" ")[1]

    try:
        payload = jwt.decode(token, options={"verify_signature": False})
        return payload
    except:
        raise HTTPException(status_code=401)