/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { initializeApp, getApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import { getFirestore, doc, getDocFromServer } from "firebase/firestore";
import firebaseConfig from "../../firebase-applet-config.json";

// Validate if Firebase Config has been fully set up with valid keys
export const isFirebaseConfigured = !!(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.apiKey !== ""
);

let firebaseApp;
let firestoreDb: any = null;
let firebaseAuth: any = null;

if (isFirebaseConfigured) {
  try {
    firebaseApp = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    firestoreDb = getFirestore(firebaseApp, firebaseConfig.firestoreDatabaseId);
    firebaseAuth = getAuth(firebaseApp);
    
    // Validate Connection to Firestore on initial boot as required by system instructions
    const testConnection = async () => {
      try {
        await getDocFromServer(doc(firestoreDb, "test", "connection"));
      } catch (error) {
        if (error instanceof Error && error.message.includes("offline")) {
          console.warn("Please check your Firebase configuration: Firestore appears offline.");
        }
      }
    };
    testConnection();
  } catch (error) {
    console.error("Firebase Initialization Failure:", error);
  }
}

export const db = firestoreDb;
export const auth = firebaseAuth;
export const googleProvider = isFirebaseConfigured ? new GoogleAuthProvider() : null;

// Firebase Custom Error Handling conforming to system rules
export enum OperationType {
  CREATE = "create",
  UPDATE = "update",
  DELETE = "delete",
  LIST = "list",
  GET = "get",
  WRITE = "write",
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): void {
  const errorMsg = error instanceof Error ? error.message : String(error);
  const errorCode = (error as any)?.code || "";

  const isPermissionOrQuota = 
    errorCode === "permission-denied" || 
    errorCode === "resource-exhausted" ||
    errorMsg.toLowerCase().includes("permission") || 
    errorMsg.toLowerCase().includes("insufficient") || 
    errorMsg.toLowerCase().includes("quota") ||
    errorMsg.toLowerCase().includes("exhausted");

  const errInfo: FirestoreErrorInfo = {
    error: errorMsg,
    authInfo: {
      userId: auth?.currentUser?.uid || null,
      email: auth?.currentUser?.email || null,
      emailVerified: auth?.currentUser?.emailVerified || null,
      isAnonymous: auth?.currentUser?.isAnonymous || null,
      tenantId: auth?.currentUser?.tenantId || null,
      providerInfo: auth?.currentUser?.providerData?.map((provider: any) => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || [],
    },
    operationType,
    path,
  };

  if (isPermissionOrQuota) {
    console.error("Firestore Security/Quota Error: ", JSON.stringify(errInfo));
    throw new Error(JSON.stringify(errInfo));
  } else {
    console.warn("Firestore Operational / Connectivity Error (ignored for offline client resiliency):", errorMsg);
  }
}

// -----------------------------------------------------------------
// SEED VALUE / FALLBACK CACHE SYSTEM
// -----------------------------------------------------------------
export const DEFAULT_PRODUCTS = [
  {
    id: "prod-1",
    name: "Linear Keyboard Minimalist",
    description: "An aluminum housed, hot-swappable linear keybed accented with premium hand-lubed switches. Engineered for visual and audible elegance.",
    price: 189.0,
    imageUrl: "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&q=80&w=800",
    category: "Workspace",
    stock: 12,
    popularity: 92,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prod-2",
    name: "Aura Noise Cancelling Headphones",
    description: "Over-ear acoustic masterpiece. Styled with organic memory foam pads, brushed stainless mesh, and deep neural noise control filters.",
    price: 349.0,
    imageUrl: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&q=80&w=800",
    category: "Audio",
    stock: 8,
    popularity: 98,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prod-3",
    name: "Monolith Slate Desk Charger",
    description: "CNC-milled volcanic stone charging slab. Delivers up to 45W of smart induction currents for aligned desk optimization.",
    price: 119.0,
    imageUrl: "https://images.unsplash.com/photo-1622445262465-2481c4574875?auto=format&fit=crop&q=80&w=800",
    category: "Workspace",
    stock: 24,
    popularity: 85,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prod-4",
    name: "Chronos Volcanic Hourglass",
    description: "Handcrafted silicate timing vessel filled with refined volcanic micro-beads flowing precisely over 30 aligned minutes.",
    price: 75.0,
    imageUrl: "https://images.unsplash.com/photo-1542838132-92c53300491e?auto=format&fit=crop&q=80&w=800",
    category: "Living",
    stock: 4,
    popularity: 76,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prod-5",
    name: "Pure Merino Wool Field Scarf",
    description: "Spun from superfine non-mulesed Tasmanian wool threads. Styled in charcoal melange for thermal luxury and minimalist outlines.",
    price: 95.0,
    imageUrl: "https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&q=80&w=800",
    category: "Apparel",
    stock: 15,
    popularity: 89,
    createdAt: new Date().toISOString(),
  },
  {
    id: "prod-6",
    name: "Zero Carbon Hydro Flask",
    description: "Vacuum sealed recycled titanium water capsule. Sandblasted satin coat maintaining hydration temperature over 48 fluid hours.",
    price: 64.0,
    imageUrl: "https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&q=80&w=800",
    category: "Living",
    stock: 0, // Out of stock to demonstrate low-stock/out-of-stock storefront & admin badge behaviors
    popularity: 91,
    createdAt: new Date().toISOString(),
  }
];

export const loadLocalProducts = () => {
  const cached = localStorage.getItem("aura_products");
  if (!cached) {
    localStorage.setItem("aura_products", JSON.stringify(DEFAULT_PRODUCTS));
    return DEFAULT_PRODUCTS;
  }
  return JSON.parse(cached);
};

export const saveLocalProducts = (products: any[]) => {
  localStorage.setItem("aura_products", JSON.stringify(products));
};

export const loadLocalOrders = () => {
  const cached = localStorage.getItem("aura_orders");
  return cached ? JSON.parse(cached) : [];
};

export const saveLocalOrders = (orders: any[]) => {
  localStorage.setItem("aura_orders", JSON.stringify(orders));
};
