
from database import SessionLocal, engine, Base
from models import User
import bcrypt

# Create database tables if they don't exist
Base.metadata.create_all(bind=engine)

# Connect to the database
db = SessionLocal()


# Password hashing function
def hash_password(password: str):
    password_bytes = password.encode("utf-8")

    hashed = bcrypt.hashpw(
        password_bytes,
        bcrypt.gensalt()
    )

    return hashed.decode("utf-8")


# Manager and Team Leader accounts
users = [
    {
        "name": "Ashwin Kumar",
        "email": "ashwin@changepond.com",
        "password": "Ashwin@123",
        "role": "Reporting Manager"
    },
    {
        "name": "Gowthaman",
        "email": "gowthaman@changepond.com",
        "password": "Gowthaman@123",
        "role": "Team Leader"
    },
    {
        "name": "Saravanan",
        "email": "saravanan@changepond.com",
        "password": "Saravanan@123",
        "role": "Team Leader"
    },
    {
        "name": "Munish",
        "email": "munish@changepond.com",
        "password": "Munish@123",
        "role": "Team Leader"
    }
]


# Insert users into database
try:
    for user_data in users:

        # Check whether the user already exists
        existing_user = db.query(User).filter(
            User.email == user_data["email"]
        ).first()

        if existing_user:
            print(f"User already exists: {user_data['email']}")
            continue

        # Create new user
        new_user = User(
            name=user_data["name"],
            email=user_data["email"],
            hashed_password=hash_password(user_data["password"]),
            role=user_data["role"],
            is_active=True
        )

        db.add(new_user)

        print(f"Created user: {user_data['email']}")

    # Save changes
    db.commit()

    print("\nAll user accounts processed successfully!")

except Exception as error:
    db.rollback()
    print("Error creating users:", error)
    raise

finally:
    db.close()
