# Database Architecture & Collection Relationships

All 37 collections are implemented in `backend/src/models/` using Mongoose ODM with timestamps, indexes, schema-level validation, and integer minor units for monetary amounts.

## Core Collections
- `users` -> `customerProfiles` (1:1), `addresses` (1:N), `employees` (1:1)
- `branches` -> `tables` (1:N), `inventory` (1:N), `orders` (1:N), `reservations` (1:N), `expenses` (1:N)
- `categories` -> `foodItems` (1:N) -> `foodVariations` (1:N), `recipes` (1:N)
- `orders` -> `orderStatusHistory` (1:N), `payments` (1:1), `refunds` (1:N), `invoices` (1:1), `deliveries` (1:1), `reviews` (1:N)
- `ingredients` -> `recipes` (M:N), `inventory` (1:N per branch), `stockTransactions` (1:N)
- `suppliers` -> `purchaseOrders` (1:N) -> updates `inventory` & `stockTransactions` on verification
- `tables` -> `reservations` (1:N), `dineInSessions` (1:N)
- `employees` -> `attendance` (1:N), `shifts` (1:N), `leaves` (1:N)
- `coupons`, `promotions`, `loyaltyTransactions`, `favourites`, `carts`, `notifications`, `settings`, `auditLogs`
