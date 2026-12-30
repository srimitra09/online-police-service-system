# Database Schema Overview

## Tables

### `User`

- `fullName`: string
- `email`: unique, indexed
- `phone`: unique, indexed
- `password`: bcrypt hash
- `role`: `citizen | police | admin`
- `idProofUrl`: string
- `badgeNumber`: string
- `stationName`: string
- `address`: string
- `isVerified`: boolean
- `otpCode`: string
- `otpExpiresAt`: date

### `Complaint`

- `citizenId`: ref `User`
- `title`: string
- `description`: string
- `category`: indexed string
- `location`: string
- `status`: indexed enum
- `attachments`: string array
- `trackingId`: unique, indexed
- `emergency`: boolean

### `Fir`

- `citizenId`: ref `User`
- `firId`: unique, indexed
- `subject`: string
- `incidentDate`: date
- `incidentLocation`: string
- `details`: string
- `status`: indexed enum
- `attachments`: string array

### `Certificate`

- `citizenId`: ref `User`
- `applicationId`: unique, indexed
- `purpose`: string
- `address`: string
- `status`: indexed enum
- `issuedAt`: date
- `pdfUrl`: string

### `LostItem`

- `citizenId`: ref `User`
- `itemName`: indexed string
- `description`: string
- `itemType`: indexed enum
- `location`: string
- `date`: date
- `imageUrl`: string
- `status`: indexed enum

### `CaseRecord`

- `complaintId`: unique ref `Complaint`
- `citizenId`: ref `User`
- `assignedOfficer`: ref `User`
- `status`: indexed enum
- `notes`: JSON string for officer note log
- `citizenMessages`: JSON string for communication history

### `Notification`

- `userId`: ref `User`
- `title`: string
- `message`: string
- `type`: string
- `isRead`: indexed boolean

## Relationships

- One citizen can create many complaints, FIRs, certificates, and lost-item records.
- One complaint maps to one case record.
- One officer can be assigned many case records.
- One user can receive many notifications.

## ORM

The authoritative schema lives in [server/prisma/schema.prisma](C:\Users\Srimitra M\OneDrive\Desktop\police complaint managment system\server\prisma\schema.prisma).
