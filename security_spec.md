# Security Rules Specification

This document outlines the attribute-based access control (ABAC) invariants, malicious payloads, and testing setups to protect our E-Commerce Storefront against unauthorized updates and state shortcutting.

## 1. Data Invariants

- **Product Invariant**: Stock levels cannot be negative. Creation or modification of products is restricted to verified administrators list in `/admins/{adminId}` or matching the boot-strapped admin list.
- **Order Invariant**: Once placed, an order's status can only proceed along authorized status transitions (e.g., `pending` -> `processing` -> `shipped` -> `delivered` or `cancelled`). A terminal state (`delivered` or `cancelled`) cannot be modified. Customers can only read and create their own orders (where `userId == auth.uid`).
- **Cart Invariant**: Carts can only be read, updated, or created by their respective owner (`auth.uid == userId`). Carts cannot be modified by anyone else.
- **Admin Invariant**: Read and write access to structural administrative roles are frozen for non-admins to prevent self-privilege escalation.

## 2. The "Dirty Dozen" Payloads (Attack Vectors)

1. **Identity Spoofing - Malicious Cart Write**: A user attempts to write/edit a cart payload belonging to `user_B` by submitting to `/carts/user_B` while signed in as `user_A`.
2. **Self-Admin Privilege Escalation**: A user writes a profile or adds themselves under `/admins/user_A` with role `admin` to gain inventory dashboard powers.
3. **Negative Stock Insertion**: A malicious admin or direct client write tries to insert product with negative stock `stock = -50` to collapse product visibility.
4. **Negative Price Value Injection**: Creating a product with a negative price `price = -99.99` to trigger client storefront refunds or exploit calculations.
5. **Unauthorized Direct Catalog Insertion**: A non-admin customer attempts to bypass client routes and insert a spam product directly via client Firestore SDK.
6. **Order Hijack / Direct View**: A signed-in user trying to read order detail at `/orders/target_order` where the order belongs to another customer's email or userId.
7. **Phantom Status Elevation**: An order is placed, and a normal customer attempts to update `/orders/order_X` status field directly from `pending` to `delivered` to bypass step gates.
8. **Immortal Field Decapitation**: Modifying `createdAt` or `userId` on existing orders to orphan active transaction logs.
9. **String Poisoning / Den-of-Wallet (ID Attack)**: Attempting to create a product document with a huge 2MB string ID containing special terminal command characters.
10. **Shadow Product Attribute Injection (Ghost Field)**: Admin creates a product with extra keys such as `isApprovedByPlatform: true` or `discountMultiplier: 0.0`. Rules must enforce strict schema bounds using exact key counts.
11. **Cart Over-stock Spoofing**: Attempting to add an quantity higher than total stock limits directly in the cart document without catalog synchronization. (We will handle database constraints and state logic inside our app views, keeping secure fallbacks).
12. **Locked Order State Modification**: Modifying an order that is in `delivered` or `cancelled` state.

## 3. Testing Context

These invariants are enforced inside `/firestore.rules` and validated at the transaction level using our custom state engine.
