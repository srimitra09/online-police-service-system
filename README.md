# Online Police Service System (OPSS)

A full-stack digital public safety and police service platform built with React, Node.js, Express, Socket.IO, SQLite, and Prisma ORM.

## Stack

- **Frontend:** React + Vite + Tailwind CSS + React Router + Lucide Icons + Socket.IO Client
- **Backend:** Node.js + Express.js + Socket.IO + Multer + PDFKit
- **Database:** SQLite + Prisma ORM
- **Authentication:** JWT + Role-Based Access Control (`citizen`, `police`, `admin`)
- **Email & Alerts:** Real Gmail SMTP (Nodemailer) OTP delivery, Socket.IO real-time notifications, optional Twilio SMS for mobile password recovery

## Key Features

- **Two-Stage Registration & Real Email Verification:**
  - Citizen and Police registration with email format/MX validation and Gmail SMTP 6-digit OTP verification (5-minute expiry, hashed OTP storage, 60-second resend cooldown, 5 max attempts).
  - Accounts are created in SQLite only after OTP verification succeeds.
- **Forgot Password Recovery:** Supports Email OTP (Gmail SMTP) and Mobile OTP (Twilio SMS when configured) with separate rate-limited reset tokens.
- **Complaint Registration & Unique Tracking (`OPSS-YYYY-000001`):**
  - Sequential, collision-free complaint IDs and case-insensitive tracking lookup.
  - Visual 5-stage **Complaint Tracking Timeline** (`Submitted`, `Under Review`, `Officer Assigned`, `Under Investigation`, `Resolved`) with stage timestamps.
- **Emergency SOS System *(College Project Demonstration)*:**
  - Citizen SOS trigger with confirmation modal, optional browser GPS location capture, sequential `SOS-YYYY-000001` IDs, citizen SOS history/cancellation, and Police/Admin dispatch & status tracking (`Pending`, `Acknowledged`, `Officer Assigned`, `Responding`, `Resolved`, `Cancelled`).
  - *Note: Emergency SOS is a college-project demonstration module and does not contact real police or emergency services.*
- **FIR Registration & Tracking:** Digital FIR filing with attachment uploads and status tracking.
- **Police Clearance Certificates:** Application workflow with Admin approval/rejection and PDF certificate generation.
- **Lost & Found Portal:** Public searchable lost/found item directory and citizen reporting.
- **Real-Time Notifications:** Live Socket.IO + persistent SQLite notifications for Citizens, Police Officers, and Administrators.
- **Role-Based Dashboards & Immutable Audit Logs:**
  - Dedicated dark-mode Citizen, Police, and Admin dashboards.
  - Searchable **Admin Audit Logs** tracking user management, verification changes, case/SOS assignments, status updates, and certificate decisions.

## Project Structure

```text
client/                     React + Vite frontend application
docs/                       Architecture and schema documentation
server/
  prisma/                   Prisma schema (SQLite)
  src/
    config/                 Prisma and environment setup
    controllers/            Route handlers (auth, complaints, FIR, SOS, admin, police, etc.)
    data/                   Seed script for demo accounts and sample data
    middleware/             JWT auth, RBAC, Multer uploads, validation, error handling
    routes/                 REST API route definitions
    scripts/                SMTP connectivity diagnostic script
    services/               Gmail SMTP mail, OTP, SMS, Socket.IO, notifications, audit, PDF
    tests/                  Jest + Supertest integration and service tests
    uploads/                Uploaded evidence/documents (gitignored; .gitkeep retained)
    utils/                  ID generators, validation, serialization helpers
```

## Setup

### 1. Install dependencies

```bash
cd server
npm install

cd ../client
npm install
```

### 2. Configure environment variables

Copy the example environment files and fill in your local values:

```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

In `server/.env`:
- Set `JWT_SECRET` to a strong random secret.
- Configure `SMTP_USER`, `SMTP_FROM`, and `SMTP_PASS` using a Gmail address and a **Gmail App Password** (for Gmail 2-Step Verification; do not use your regular Gmail login password).
- Optionally configure `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_PHONE_NUMBER` if testing Mobile OTP password recovery.

### 3. Initialize the SQLite database & Prisma client

```bash
cd server
npm run db:generate
npm run db:push
```

### 4. Seed demo data (optional)

```bash
cd server
npm run seed
```

### 5. Verify Gmail SMTP configuration (optional)

```bash
cd server
npm run test:smtp
```

### 6. Run the development servers

```bash
# Terminal 1 (Backend on http://localhost:5000)
cd server
npm run dev

# Terminal 2 (Frontend on http://localhost:5173)
cd client
npm run dev
```

## Testing & Production Build

```bash
# Backend Jest test suite (uses isolated server/prisma/test.db)
cd server
npm test

# Frontend production build
cd client
npm run build
```

## Demo Credentials (after running `npm run seed`)

- **Admin:** `admin@opss.local` / `Admin@123`
- **Police Officer:** `officer@opss.local` / `Officer@123`
- **Citizen:** `citizen@opss.local` / `Citizen@123`
