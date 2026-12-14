"""Adds the bench employees (EMP021-EMP023) from the frontend mock data to an
existing database. New databases get them from seed_employees automatically.
Safe to run more than once: employees already present are skipped."""

import json
import sqlite3
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATABASE_PATH = BACKEND_DIR / "utilization.db"
DATA_DIR = BACKEND_DIR.parent / "frontend" / "data"
BENCH_IDS = {21, 22, 23}

directory = json.loads((DATA_DIR / "resourceDirectoryData.json").read_text(encoding="utf-8"))
profiles = {
    item["id"]: item
    for item in json.loads((DATA_DIR / "employeeProfilesData.json").read_text(encoding="utf-8"))
}

connection = sqlite3.connect(DATABASE_PATH)
try:
    for item in directory:
        if item["id"] not in BENCH_IDS:
            continue
        taken = connection.execute(
            "SELECT 1 FROM employees WHERE id = ? OR employee_id = ? OR lower(email) = ?",
            (item["id"], item["employeeId"], item["email"].lower()),
        ).fetchone()
        if taken:
            print(f"Skipped {item['employeeId']} {item['name']}: already exists.")
            continue

        profile = profiles.get(item["id"], {})
        personal = profile.get("personal", {})
        employment = profile.get("employment", {})
        connection.execute(
            """INSERT INTO employees (
                id, employee_id, name, email, designation, department, current_work,
                resource_type, skill, utilization, date_of_birth, personal_email, phone,
                emergency_phone, address, date_of_joining, total_experience_years, skills
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                item["id"], item["employeeId"], item["name"], item["email"].lower(),
                item["designation"], item["department"], item["currentWork"],
                item["resourceType"], item["skill"], item["utilization"],
                personal.get("dateOfBirth"), personal.get("personalEmail"), personal.get("phone"),
                personal.get("emergencyContact", {}).get("phone"), personal.get("address"),
                employment.get("dateOfJoining"), employment.get("totalExperienceYears"),
                json.dumps(profile.get("skills", [])),
            ),
        )
        print(f"Added {item['employeeId']} {item['name']}.")
    connection.commit()
finally:
    connection.close()
