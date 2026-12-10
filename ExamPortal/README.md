# ExamPortal

An online examination system with separate portals for administrators, teachers and students. Teachers build question banks and schedule tests, students register and take timed tests, and results are calculated automatically.

**Stack:** React · Node.js · Express · MongoDB (Mongoose) · Passport + JWT · Docker

## Features

**Admin and teacher dashboard** (`frontend/`)
- Dashboard with counts of students, teachers, subjects and tests
- Manage subjects and teachers, block and unblock users
- Question bank: add, edit, search and enable or disable questions
- Create tests from the question bank and schedule them

**Student portal** (`user-portal-frontend/`)
- Register and sign in
- See upcoming tests and register for them
- Take timed tests; answers are saved as you go
- View results of completed tests

**API** (`backend/`)
- REST API with JWT authentication (Passport) and hashed passwords
- MongoDB models for users, subjects, questions, tests, registrations and answer sheets

## Project structure

```
backend/               Express API (routes, services, Mongoose models)
frontend/              Admin and teacher dashboard (React)
user-portal-frontend/  Student portal (React, atomic design components)
docker-compose.yaml    API + MongoDB
```

## Run locally

Requirements: Node.js and MongoDB running on `localhost:27017`.

```bash
# API (http://localhost:5000)
cd backend
npm install
npm start

# Admin and teacher dashboard
cd frontend
npm install
npm start

# Student portal
cd user-portal-frontend
npm install
npm start
```

Or start the API and MongoDB with Docker:

```bash
docker compose up --build
```

Database settings live in `backend/config/` (`default.json`, `docker.json`, `test.json`).
