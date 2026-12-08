import json
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth.security import ALGORITHM, SECRET_KEY
from app.database.connection import get_db
from app.models.employee import Employee
from app.schemas.employee_schema import EmployeeCreate

router = APIRouter(prefix="/employees", tags=["Employees"])
bearer = HTTPBearer(auto_error=False)


def current_user(credentials: HTTPAuthorizationCredentials = Depends(bearer)) -> dict:
    """Reads the JWT from the Authorization header; 401 when missing or invalid."""
    if not credentials:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Not authenticated")
    try:
        return jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Session expired or invalid token")


def to_directory(employee: Employee) -> dict:
    """Shape of DirectoryEmployee in frontend/lib/api/types.ts."""
    return {
        "id": employee.id,
        "employeeId": employee.employee_id,
        "name": employee.name,
        "email": employee.email,
        "designation": employee.designation,
        "department": employee.department,
        "currentWork": employee.current_work,
        "resourceType": employee.resource_type,
        "skill": employee.skill,
        "utilization": employee.utilization,
    }


def to_details(employee: Employee):
    """Shape of EmployeeProfileDetails; None when no HR details were entered."""
    if not employee.date_of_joining and not employee.date_of_birth:
        return None
    return {
        "id": employee.id,
        "personal": {
            "dateOfBirth": employee.date_of_birth or "",
            "gender": "",
            "bloodGroup": "",
            "maritalStatus": "",
            "nationality": "",
            "personalEmail": employee.personal_email or "",
            "phone": employee.phone or "",
            "address": employee.address or "",
            "emergencyContact": {
                "name": "",
                "relationship": "",
                "phone": employee.emergency_phone or "",
            },
        },
        "employment": {
            "dateOfJoining": employee.date_of_joining or "",
            "employmentType": "",
            "status": "Active",
            "workLocation": "",
            "workMode": "",
            "shift": "",
            "probationEndDate": "",
            "totalExperienceYears": employee.total_experience_years or 0,
            "noticePeriodDays": 0,
        },
        "skills": json.loads(employee.skills or "[]"),
        "certifications": [],
        "education": [],
    }


@router.get("")
def list_employees(
    db: Session = Depends(get_db),
    user: dict = Depends(current_user),
):
    """GET /employees: every employee in the Resource Directory."""
    return [to_directory(item) for item in db.query(Employee).order_by(Employee.id).all()]


@router.post("", status_code=status.HTTP_201_CREATED)
def create_employee(
    body: EmployeeCreate,
    db: Session = Depends(get_db),
    user: dict = Depends(current_user),
):
    """POST /employees: Manager adds an employee with profile details."""
    if user.get("role") != "Manager":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a Manager can add employees")

    if db.query(Employee).filter(func.lower(Employee.employee_id) == body.employeeId.lower()).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Employee ID already exists.")
    if db.query(Employee).filter(func.lower(Employee.email) == body.email).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Email already exists.")

    today = date.today()
    if body.dateOfBirth >= today:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Date of birth must be in the past.")
    if body.dateOfJoining > today:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Date of joining cannot be in the future.")
    if body.dateOfJoining <= body.dateOfBirth:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Date of joining must be after date of birth.")

    employee = Employee(
        employee_id=body.employeeId,
        name=body.name,
        email=body.email,
        designation=body.designation,
        department=body.department,
        skill=body.skill,
        current_work="Not Assigned",
        resource_type="Non-Billable",
        utilization=0,
        date_of_birth=body.dateOfBirth.isoformat(),
        personal_email=body.personalEmail,
        phone=body.phone,
        emergency_phone=body.emergencyPhone,
        address=body.address,
        date_of_joining=body.dateOfJoining.isoformat(),
        total_experience_years=body.totalExperienceYears,
        skills=json.dumps(body.skills),
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return to_directory(employee)


@router.get("/{employee_id}/profile")
def get_profile(
    employee_id: int,
    db: Session = Depends(get_db),
    user: dict = Depends(current_user),
):
    """GET /employees/{id}/profile. Allocations come from Projects & Work (not stored here yet)."""
    employee = db.get(Employee, employee_id)
    if not employee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Employee not found.")
    return {
        "employee": to_directory(employee),
        "details": to_details(employee),
        "teamLeader": "Not assigned",
        "allocations": [],
    }


@router.delete("/{employee_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    user: dict = Depends(current_user),
):
    """DELETE /employees/{id}: Manager removes an employee and their profile.

    When Projects & Work moves to the backend, this must also delete the
    employee's allocations (the frontend does that itself for now).
    """
    if user.get("role") != "Manager":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only a Manager can delete employees")

    employee = db.get(Employee, employee_id)
    if not employee:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Employee not found.")

    db.delete(employee)
    db.commit()
