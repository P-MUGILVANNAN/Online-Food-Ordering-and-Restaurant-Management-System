# SpiceCraft Kitchen — Online Food Ordering & Restaurant Management System

A complete, production-ready, full-stack **Online Food Ordering and Restaurant Management System** built with **React, TypeScript, Tailwind CSS, Node.js, Express, Socket.IO, and MongoDB**.

## Features & Modules
- **Customer Storefront**: Dynamic homepage, 12+ food categories, 60+ dishes with customization (portions, spice levels, add-ons, cooking notes), shopping cart, coupon & loyalty redemption, Razorpay test-mode & COD payments, real-time Socket.IO order tracking, PDF tax invoices, table reservations, QR dine-in ordering, verified-purchase reviews, and data-driven support assistant.
- **Admin CRM Dashboard**: Real-time KPIs & Recharts analytics, Kanban & List order management, Menu & Category CRUD, Inventory & Recipe auto-deduction, Suppliers & Purchase Orders, Visual Table Floor & QR codes, Employees & HR, Coupons & Offers, Financial Reports & CSV export, Multi-Branch & Settings.
- **Kitchen Display System (KDS)**: Touch-friendly live queue with preparation timers and special cooking instructions.
- **Delivery Partner Portal**: Mobile-first assigned deliveries with OTP delivery confirmation.

## Tech Stack
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS, Redux Toolkit, TanStack Query, Axios, Socket.IO Client, Recharts, Framer Motion, React Hook Form + Zod, Lucide Icons.
- **Backend**: Node.js, Express, TypeScript, MongoDB + Mongoose, Socket.IO, JWT (access + refresh rotation), bcryptjs, Multer, Cloudinary (with local fallback), Nodemailer, PDFKit, QRCode, Razorpay (test mode), Swagger/OpenAPI 3.0.
- **Testing**: Vitest, Supertest, MongoDB Memory Server, React Testing Library.

## Installation & Running Locally

### 1. Install Dependencies
```bash
npm --prefix backend install
npm --prefix frontend install
```

### 2. Configure Environment
- Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI=mongodb://127.0.0.1:27017/restaurant_management_system` (standard standalone local MongoDB).
- Copy `frontend/.env.example` to `frontend/.env`.

### 3. Seed Database (Idempotent)
```bash
npm run seed
```

### 4. Start Development Servers
```bash
npm run dev:backend
npm run dev:frontend
```
- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1`
- Swagger API Docs: `http://localhost:5000/api-docs`

## Development Demo Credentials (Password: `Password@123`)
| Role | Email |
|---|---|
| Super Admin | `superadmin@spicecraft.com` |
| Branch Admin (Indiranagar) | `manager1@spicecraft.com` |
| Branch Admin (Koramangala) | `manager2@spicecraft.com` |
| Kitchen Staff | `kitchen1@spicecraft.com` |
| Delivery Partner | `delivery1@spicecraft.com` |
| Customer | `customer1@example.com` |

## Running Automated Tests
```bash
npm run test:backend
npm run test:frontend
```
