<<<<<<< HEAD
# ecommerce
=======
# Localized E-Commerce Web App (Freetown & Western Rural Area)

Welcome to the development repository for our hyper-local e-commerce application. This platform is custom-built for the Sierra Leonean market, focusing on zero-friction customer browsing, restricted geographic logistics, and manual Orange Money transaction verification.

## 🛠️ Tech Stack & Architecture

- **Frontend Framework:** Next.js (React)
- **Styling:** Tailwind CSS
- **State Management:** Zustand / React Context (Local-first state)
- **Backend-as-a-Service (BaaS):** Firebase
  - **Firestore:** Cloud NoSQL Real-time Database
  - **Firebase Auth:** Client and Admin authentication
  - **Firebase Storage:** Product image bucket hosting

---

## 📌 Critical Business Logic (Notes for Developers)

Before you write or modify any code, please keep these structural design rules in mind:

### 1. The Guest-First Flow (Frictionless Browsing)
- Do **not** block the home page, product catalog, search bars, or product detail modals with authentication guards.
- Unauthenticated guest users must be allowed to add items to their cart. 
- Cart data for guests should persist strictly in client-side state (`LocalStorage`).
- **The Auth Gate:** Intercept the user and prompt them to register/login **only** when they click "Proceed to Checkout" from the cart drawer. Merge their `LocalStorage` cart items into their newly created Firestore profile immediately upon login.

### 2. Location & Logistics Lock
- Delivery is strictly bound to the **Western Area** of Sierra Leone. 
- Ensure checkout address inputs are restricted to two regions via dropdown menus:
  - **Western Area Urban (Freetown)** (e.g., Aberdeen, Lumley, Juba, Kissy, Wellington)
  - **Western Area Rural** (e.g., Goderich, Waterloo, Adonkia, Tombo)
- Block checkout progression if a valid local neighborhood is not explicitly selected.

### 3. Orange Money Gateway Simulation
- Payment processing relies on a manual verification loop rather than a direct API web-hook.
- The UI must display USSD instructions for dialing `*144#` alongside our Merchant/Agent Number.
- The checkout schema requires a mandatory `transactionId` input string where the customer inputs their SMS reference code. 
- Set initial database flags on submission to: `payment_status: "Pending Verification"`.

>>>>>>> 9d0c550 (fixed layout)
