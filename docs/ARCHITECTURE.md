# System Architecture — SpiceCraft Kitchen RMS

## Overview
SpiceCraft Kitchen is a full-stack, multi-branch Online Food Ordering and Restaurant Management System built with a decoupled REST + WebSocket backend and a responsive React SPA frontend.

## High-Level Layers
1. **Presentation Layer (React 19 + Vite + TypeScript + Tailwind CSS)**:
   - **Customer Storefront**: Home, Menu, Food Customization, Cart, Checkout, Payment Gateway, Live Order Tracking, Table Reservations, QR Dine-In, Loyalty & Profile.
   - **Admin CRM Dashboard**: KPIs, Recharts Analytics, Order Kanban/List, Menu & Category CRUD, Inventory & Suppliers, Tables & QR Codes, Employees/HR, Offers, Finance & CSV Reports, Multi-Branch & Settings.
   - **Kitchen Display System (KDS)**: Touch-friendly live queue with preparation timers and special instructions.
   - **Delivery Partner Portal**: Mobile-first assigned deliveries with OTP verification.
2. **API & Real-Time Layer (Express + Socket.IO + Zod)**:
   - `/api/v1` REST endpoints with standardized `{ success, message, data, meta }` and `{ success, message, code, errors }` envelopes.
   - JWT access/refresh token rotation + RBAC + branch-level isolation.
   - Socket.IO rooms (`order:<id>`, `branch:<id>`, `kitchen:<branchId>`, `user:<id>`).
3. **Service & Persistence Layer (MongoDB + Mongoose)**:
   - Integer minor units (`*Minor`) for all monetary values.
   - Standalone MongoDB compatible atomic single-document conditional updates, unique indexes, idempotency keys, and compensating operations.
   - Swagger/OpenAPI 3.0 documentation at `/api-docs`.
