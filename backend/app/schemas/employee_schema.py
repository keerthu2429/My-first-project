import re
from datetime import date
from typing import List

from pydantic import BaseModel, Field, field_validator

EMAIL_PATTERN = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
PHONE_PATTERN = re.compile(r"^\+?[0-9 ()-]{10,20}$")


class EmployeeCreate(BaseModel):
    """Body of POST /employees (camelCase, as sent by the frontend)."""

    employeeId: str = Field(min_length=1)
    name: str = Field(min_length=1)
    email: str
    designation: str = Field(min_length=1)
    department: str = Field(min_length=1)
    skill: str = Field(min_length=1)

    dateOfBirth: date
    personalEmail: str
    phone: str
    emergencyPhone: str
    address: str = Field(min_length=1)
    dateOfJoining: date
    totalExperienceYears: float = Field(ge=0, le=50)
    skills: List[str] = Field(min_length=1)

    @field_validator("employeeId", "name", "designation", "department", "skill", "address")
    @classmethod
    def strip_text(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("must not be empty")
        return value

    @field_validator("email", "personalEmail")
    @classmethod
    def valid_email(cls, value: str) -> str:
        value = value.strip().lower()
        if not EMAIL_PATTERN.match(value):
            raise ValueError("must be a valid email address")
        return value

    @field_validator("phone", "emergencyPhone")
    @classmethod
    def valid_phone(cls, value: str) -> str:
        value = value.strip()
        if not PHONE_PATTERN.match(value) or len(re.sub(r"\D", "", value)) < 10:
            raise ValueError("must be a valid phone number")
        return value

    @field_validator("skills")
    @classmethod
    def clean_skills(cls, value: List[str]) -> List[str]:
        cleaned = [item.strip() for item in value if item.strip()]
        if not cleaned:
            raise ValueError("add at least one skill")
        return cleaned
