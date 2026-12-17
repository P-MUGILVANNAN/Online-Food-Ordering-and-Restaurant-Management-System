# Deployment Guide

## 1. Prerequisites
- Node.js 20+
- MongoDB 7.0+ (standard standalone local MongoDB or MongoDB Atlas).
- Docker & Docker Compose (optional).

## 2. Environment Variables
Copy `backend/.env.example` to `backend/.env` and `frontend/.env.example` to `frontend/.env`.
- **Required**: `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `CLIENT_URL`
- **Optional External Integrations**:
  - `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (falls back to local test-mode simulation when omitted)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (falls back to local `/uploads` when omitted)
  - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (logs emails to console in dev when omitted)

## 3. Docker Compose Deployment
```bash
docker-compose up --build -d
```
Then run the idempotent seeder inside the backend container:
```bash
docker exec -it rms-backend npm run seed
```
