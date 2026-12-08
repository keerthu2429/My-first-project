
from pydantic import BaseModel, EmailStr


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    role: str


class UserResponse(BaseModel):
    id: int
    name: str
    email: str
    role: str
    role_id: int


class LoginResponse(BaseModel):
    message: str
    access_token: str
    token_type: str
    user: UserResponse
