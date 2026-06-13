/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  ShoppingBag, ShieldCheck, User, LogIn, LogOut, Sparkles, Layout, 
  HelpCircle, CheckCircle, Database, AlertCircle, Sun, Moon 
} from "lucide-react";
import { 
  db, auth, googleProvider, isFirebaseConfigured, loadLocalProducts, 
  saveLocalProducts, loadLocalOrders, saveLocalOrders, DEFAULT_PRODUCTS, 
  handleFirestoreError, OperationType 
} from "./lib/firebase";
import { signInWithPopup, signOut, onAuthStateChanged } from "firebase/auth";
import { 
  collection, doc, setDoc, onSnapshot, updateDoc, deleteDoc, addDoc, getDocs, query, where 
} from "firebase/firestore";
import { Product, CartItem, Order } from "./types";
import Storefront from "./components/Storefront";
import AdminDashboard from "./components/AdminDashboard";
import AIChatBot from "./components/AIChatBot";
import { motion, AnimatePresence } from "motion/react";

import { CartProvider, useCart } from "./context/CartContext";

export default function App() {
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);

  // Monitor Auth Changes
  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsubscribe = onAuthStateChanged(auth, (user) => {
        setCurrentUser(user);
        setIsAuthLoading(false);
      });
      return () => unsubscribe();
    } else {
      // Mock Sign-in / offline preview mode
      const cached = localStorage.getItem("aura_mock_user");
      if (cached) {
        setCurrentUser(JSON.parse(cached));
      }
      setIsAuthLoading(false);
    }
  }, []);

  return (
    <CartProvider currentUser={currentUser}>
      <AppInner 
        currentUser={currentUser} 
        setCurrentUser={setCurrentUser} 
        isAuthLoading={isAuthLoading} 
        setIsAuthLoading={setIsAuthLoading} 
      />
    </CartProvider>
  );
}

function AppInner({ currentUser, setCurrentUser, isAuthLoading, setIsAuthLoading }: any) {
  // Navigation & User Authentication State
  const [isAdminView, setIsAdminView] = useState(false);

  // Global Theme Toggle
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    return (localStorage.getItem("aura_theme") as "light" | "dark") || "light";
  });

  const toggleTheme = () => {
    const nextTheme = theme === "light" ? "dark" : "light";
    setTheme(nextTheme);
    localStorage.setItem("aura_theme", nextTheme);
  };

  // Core Data Lists
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const { cartItems, addToCart, clearCart } = useCart();

  // Dynamic categories state
  const [categoriesState, setCategoriesState] = useState<string[]>(() => {
    const cached = localStorage.getItem("aura_categories");
    return cached ? JSON.parse(cached) : ["Workspace", "Audio", "Living", "Apparel"];
  });

  const handleAddCategory = (newCat: string) => {
    const trimmed = newCat.trim();
    if (trimmed && !categoriesState.includes(trimmed)) {
      const updated = [...categoriesState, trimmed];
      setCategoriesState(updated);
      localStorage.setItem("aura_categories", JSON.stringify(updated));
    }
  };

  const allCategories = Array.from(
    new Set([
      ...categoriesState,
      ...products.map((p) => p.category).filter(Boolean),
    ])
  );

  // State to manage staff login trigger
  const [isAdminLoginOpen, setIsAdminLoginOpen] = useState(false);
  const [adminPasswordInput, setAdminPasswordInput] = useState("");

  // Determine if current credentials act as Admin
  const isAuthorizedAdmin = !!(
    currentUser?.email === "sirjaytech@gmail.com" || 
    currentUser?.uid === "demo-admin-usr"
  );

  // Real-Time URL Route Guard & Path Protection Integration
  useEffect(() => {
    const handleNavigationProtection = () => {
      const currentPath = window.location.pathname;
      
      // 1. THE /ADMIN DUMMY ROUTE protection: redirect curious visitors instantly
      if (currentPath === "/admin") {
        window.history.replaceState({}, "", "/");
        setIsAdminView(false);
        return;
      }
      
      // 2. THE SECRET ROUTE CLIENT-SIDE ROUTE GUARD for '/sj-portal-2026'
      if (currentPath === "/sj-portal-2026") {
        if (!isAuthorizedAdmin && !isAuthLoading) {
          // If unauthorized role, instantly trigger a redirect to '/' before any admin UI can leak
          window.history.replaceState({}, "", "/");
          setIsAdminView(false);
        } else if (isAuthorizedAdmin) {
          setIsAdminView(true);
        } else {
          // Authenticating: trigger portal login automatically
          setIsAdminLoginOpen(true);
        }
      }
    };

    handleNavigationProtection();
    // Listen to history popstates dynamically for smooth navigation
    window.addEventListener("popstate", handleNavigationProtection);
    return () => window.removeEventListener("popstate", handleNavigationProtection);
  }, [isAuthorizedAdmin, isAuthLoading]);

  // Monitor Real-Time Products (Public access)
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      const pCol = collection(db, "products");
      const unsubscribeProducts = onSnapshot(pCol, (snapshot) => {
        if (snapshot.empty) {
          // Empty DB? Seed with default mock items (only when admin visits)
          if (isAuthorizedAdmin) {
            DEFAULT_PRODUCTS.forEach(async (p) => {
              try {
                await setDoc(doc(db, "products", p.id), p);
              } catch (error) {
                console.error("Failing seeding product init:", error);
              }
            });
          }
        } else {
          const list: Product[] = [];
          snapshot.forEach((docSnap) => {
            list.push(docSnap.data() as Product);
          });
          setProducts(list);
        }
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, "products");
      });

      return () => unsubscribeProducts();
    } else {
      setProducts(loadLocalProducts());
    }
  }, [isAuthorizedAdmin]);

  // Monitor Real-Time Orders (Filtered by Role to prevent rules violations)
  useEffect(() => {
    if (isFirebaseConfigured && db) {
      if (!currentUser) {
        setOrders([]);
        return;
      }

      let q;
      if (isAuthorizedAdmin) {
        // Admin: Subscribe to all orders
        q = collection(db, "orders");
      } else {
        // Non-admin Customer: Filter query so they only get their own documents
        q = query(collection(db, "orders"), where("userId", "==", currentUser.uid));
      }

      const unsubscribeOrders = onSnapshot(q, (snapshot) => {
        const list: Order[] = [];
        snapshot.forEach((docSnap) => {
          list.push(docSnap.data() as Order);
        });
        setOrders(list);
      }, (error) => {
        handleFirestoreError(error, OperationType.LIST, "orders");
      });

      return () => unsubscribeOrders();
    } else {
      setOrders(loadLocalOrders());
    }
  }, [currentUser, isAuthorizedAdmin]);

  // Sync products and orders changes locally when database is unconfigured
  const handleProductLocalSync = (updatedProducts: Product[]) => {
    setProducts(updatedProducts);
    saveLocalProducts(updatedProducts);
  };

  const handleOrderLocalSync = (updatedOrders: Order[]) => {
    setOrders(updatedOrders);
    saveLocalOrders(updatedOrders);
  };

  // Google Authentication Trigger
  const handleLogin = async () => {
    if (isFirebaseConfigured && auth && googleProvider) {
      try {
        await signInWithPopup(auth, googleProvider);
      } catch (error) {
        console.error("OAuth Popup login failed:", error);
        alert("Google Authentication failed. Verify configuration context.");
      }
    } else {
      // Offline/Mock Login mode: Automatically authorize as simulated normal Customer Client
      const demoUser = {
        uid: "demo-customer-usr",
        displayName: "Aesthetics Guest",
        email: "customer@aura.studio",
        photoURL: null
      };
      localStorage.setItem("aura_mock_user", JSON.stringify(demoUser));
      setCurrentUser(demoUser);
    }
  };

  const handleRegisterCustomer = (name: string, email: string) => {
    const customerUser = {
      uid: `cust-${Date.now()}`,
      displayName: name,
      email: email,
      photoURL: null
    };
    if (!isFirebaseConfigured) {
      localStorage.setItem("aura_mock_user", JSON.stringify(customerUser));
    }
    setCurrentUser(customerUser);
  };

  const handleAdminMockLogin = () => {
    const demoAdmin = {
      uid: "demo-admin-usr",
      displayName: "Aesthetics Maker",
      email: "sirjaytech@gmail.com", // Matches the mock admin privileges
      photoURL: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=100"
    };
    if (!isFirebaseConfigured) {
      localStorage.setItem("aura_mock_user", JSON.stringify(demoAdmin));
    }
    setCurrentUser(demoAdmin);
    setIsAdminView(true);
  };

  const handleLogout = async () => {
    if (isFirebaseConfigured && auth) {
      await signOut(auth);
    } else {
      localStorage.removeItem("aura_mock_user");
      setCurrentUser(null);
    }
    setIsAdminView(false);
  };

  // -----------------------------------------------------------------
  // PRODUCT OPERATIONS (PROMOTING CRUD REDIRECTION)
  // -----------------------------------------------------------------
  const handleAddProduct = async (product: Product) => {
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "products", product.id), product);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `products/${product.id}`);
      }
    } else {
      const newList = [...products, product];
      handleProductLocalSync(newList);
    }
  };

  const handleUpdateProduct = async (product: Product) => {
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "products", product.id), product);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `products/${product.id}`);
      }
    } else {
      const newList = products.map((p) => p.id === product.id ? product : p);
      handleProductLocalSync(newList);
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (isFirebaseConfigured && db) {
      try {
        await deleteDoc(doc(db, "products", id));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `products/${id}`);
      }
    } else {
      const newList = products.filter((p) => p.id !== id);
      handleProductLocalSync(newList);
    }
  };

  // -----------------------------------------------------------------
  // ORDER COMPLETION
  // -----------------------------------------------------------------
  const handlePurchaseComplete = async (order: Order) => {
    // 1. Submit purchase orders details
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "orders", order.id), order);
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, `orders/${order.id}`);
      }
    } else {
      const newList = [order, ...orders];
      handleOrderLocalSync(newList);
    }

    // 2. Adjust inventories levels for items bought
    const updatedProducts = products.map((prod) => {
      const cartItem = order.items.find((item) => item.productId === prod.id);
      if (cartItem) {
        const remainingStock = Math.max(0, prod.stock - cartItem.quantity);
        
        // Sync decrement to Firestore if authenticated
        if (isFirebaseConfigured && db) {
          updateDoc(doc(db, "products", prod.id), { stock: remainingStock }).catch((err) => {
            handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`);
          });
        }
        
        return { ...prod, stock: remainingStock };
      }
      return prod;
    });

    if (!isFirebaseConfigured) {
      handleProductLocalSync(updatedProducts);
    }
  };

  const handleUpdateOrder = async (order: Order) => {
    if (isFirebaseConfigured && db) {
      try {
        await setDoc(doc(db, "orders", order.id), order);
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `orders/${order.id}`);
      }
    } else {
      const newList = orders.map((o) => (o.id === order.id ? order : o));
      handleOrderLocalSync(newList);
    }
  };



  return (
    <div id="aura-root-layout" className={`min-h-screen flex flex-col antialiased relative overflow-hidden transition-colors duration-500 ${theme === "dark" ? "bg-zinc-950 text-zinc-100" : "bg-gradient-to-br from-slate-50 via-white to-indigo-50/30 text-slate-950"}`}>
      {/* Decorative ambient background blur vectors to enhance frosted glass visual depth */}
      <div className={`absolute top-[-5%] left-[-5%] w-[450px] h-[450px] rounded-full blur-[130px] pointer-events-none z-0 transition-colors duration-500 ${theme === "dark" ? "bg-zinc-800/10" : "bg-indigo-200/20"}`} />
      <div className={`absolute bottom-[10%] right-[-5%] w-[380px] h-[480px] rounded-full blur-[110px] pointer-events-none z-0 transition-colors duration-500 ${theme === "dark" ? "bg-indigo-900/5" : "bg-purple-200/15"}`} />

      {/* Dynamic top bar notification when waiting for Firebase Terms validation */}
      {!isFirebaseConfigured && (
        <div className="relative z-40 bg-gradient-to-r from-teal-600 to-indigo-600 backdrop-blur-md text-white font-sans text-xs font-semibold py-1.5 px-4 shadow-sm flex items-center justify-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 animate-pulse text-teal-200" />
          <span>Interactive Preview & Client Storefront Active. Use footer Staff Portal to access the Admin Console.</span>
        </div>
      )}

      {/* STICKY TOP NAVIGATION BAR */}
      <header className={`sticky top-0 z-30 w-full border-b backdrop-blur-md transition-colors duration-500 ${theme === "dark" ? "border-zinc-900 bg-zinc-950/80 shadow-[0_4px_30px_rgba(0,0,0,0.5)] text-zinc-100" : "border-white/50 bg-white/40 shadow-[0_2px_15px_rgba(255,255,255,0.4)] text-slate-950"}`}>
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-8">
            {/* Title Block */}
            <div 
              onClick={() => setIsAdminView(false)} 
              className="flex items-center gap-2.5 cursor-pointer group"
            >
              <div className="flex h-14 w-14 items-center justify-center rounded-xl overflow-hidden border border-slate-700/65 dark:border-zinc-800 shadow-md">
                <img 
                  src="/src/components/Gemini_Generated_Image_vwe9a7vwe9a7vwe9.png" 
                  alt="salma-faruz logo" 
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                  loading="eager"
                  decoding="async"
                  width="56"
                  height="56"
                />
              </div>
              <div>
                <span className={`font-sans font-semibold text-base tracking-tight transition group-hover:opacity-85 ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>
                  salma-faruz
                </span>
                <span className={`font-sans text-[9px] block font-bold uppercase tracking-wider -mt-0.5 ${theme === "dark" ? "text-zinc-400" : "text-slate-450"}`}>
                  Exclusive Collection
                </span>
              </div>
            </div>

            {/* Quick module selection */}
            <nav className={`hidden md:flex items-center gap-1 backdrop-blur-sm p-1 rounded-xl border shadow-sm transition-colors ${theme === "dark" ? "bg-zinc-900/40 border-zinc-800" : "bg-white/30 border-white/50"}`}>
              <button
                onClick={() => setIsAdminView(false)}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                  !isAdminView 
                    ? theme === "dark" ? "bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm" : "bg-slate-900/10 text-slate-800 border border-white/40 shadow-sm"
                    : theme === "dark" ? "text-zinc-400 hover:text-zinc-100" : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <ShoppingBag className="h-4 w-4" />
                Storefront
              </button>
              
              {isAuthorizedAdmin && (
                <button
                  onClick={() => setIsAdminView(true)}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    isAdminView 
                      ? theme === "dark" ? "bg-zinc-800 text-zinc-100 border border-zinc-700 shadow-sm" : "bg-slate-900/10 text-slate-800 border border-white/40 shadow-sm"
                      : theme === "dark" ? "text-indigo-400 hover:bg-zinc-800/40 hover:text-indigo-300" : "text-indigo-650 hover:bg-white/40"
                  }`}
                >
                  <ShieldCheck className="h-4 w-4 text-indigo-500" />
                  Admin Dashboard
                </button>
              )}
            </nav>
          </div>

          {/* Right utility items */}
          <div className="flex items-center gap-4">
            {/* Cart summary preview */}
            {!isAdminView && cartItems.length > 0 && (
              <div className={`font-mono text-[10px] font-bold px-2.5 py-1 rounded-full border shadow-sm transition-colors ${theme === "dark" ? "text-indigo-400 bg-zinc-900/60 border-zinc-800" : "text-indigo-600 bg-white/60 border-white/60"}`}>
                Cart: {cartItems.reduce((acc, i) => acc + i.quantity, 0)} items
              </div>
            )}

            {/* Global Theme Toggle Button */}
            <button
              onClick={toggleTheme}
              className={`rounded-full border p-2 transition-all cursor-pointer shadow-sm ${
                theme === "dark"
                  ? "border-zinc-800 bg-zinc-900 text-amber-400 hover:bg-zinc-800"
                  : "border-slate-200 bg-white text-slate-500 hover:text-slate-800 hover:bg-slate-50"
              }`}
              title={theme === "dark" ? "Switch to Light Mode" : "Switch to Dark Mode"}
            >
              {theme === "dark" ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-slate-600" />}
            </button>

            {/* User Profile / Auth Toggle Controls */}
            {isAuthLoading ? (
              <div className="h-8 w-8 rounded-full bg-slate-100 animate-pulse" />
            ) : currentUser ? (
              <div className="flex items-center gap-3">
                <div className="hidden lg:block text-right">
                  <span className={`font-sans text-xs font-medium block leading-tight ${theme === "dark" ? "text-zinc-300" : "text-slate-750"}`}>
                    {currentUser.displayName || "Aesthetics Curator"}
                  </span>
                  <span className={`font-mono text-[9px] block leading-none font-bold ${theme === "dark" ? "text-indigo-400" : "text-indigo-600"}`}>
                    {isAuthorizedAdmin ? "Store Administrator" : "Customer Client"}
                  </span>
                </div>

                {currentUser.photoURL ? (
                  <img
                    src={currentUser.photoURL}
                    alt="User profile photo avatar"
                    className="h-8 w-8 rounded-full ring-2 ring-slate-200 object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-900 border border-slate-700 text-slate-100">
                    <User className="h-4 w-4" />
                  </div>
                )}

                <button
                  onClick={handleLogout}
                  className={`rounded-full border p-1.5 transition-all cursor-pointer shadow-sm ${
                    theme === "dark"
                      ? "border-zinc-800 bg-zinc-900 text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800"
                      : "border-slate-200 bg-white text-slate-400 hover:text-slate-700 hover:bg-slate-50"
                  }`}
                  title="Sign Out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={handleLogin}
                className={`flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-xs font-semibold transition-all shadow-md cursor-pointer ${
                  theme === "dark"
                    ? "bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-bold"
                    : "bg-slate-950 hover:bg-slate-805 text-white"
                }`}
              >
                <LogIn className="h-4 w-4" />
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      {/* MAIN LAYOUT WRAPPER */}
      <main className="flex-1 flex flex-col">
        {isAdminView && isAuthorizedAdmin ? (
          <AdminDashboard
            products={products}
            categories={allCategories}
            onAddCategory={handleAddCategory}
            orders={orders}
            onAddProduct={handleAddProduct}
            onUpdateProduct={handleUpdateProduct}
            onDeleteProduct={handleDeleteProduct}
            onUpdateOrder={handleUpdateOrder}
            theme={theme}
          />
        ) : (
          <Storefront
            products={products}
            categories={allCategories}
            cartItems={cartItems}
            onPurchaseComplete={handlePurchaseComplete}
            currentUser={currentUser}
            onRegisterCustomer={handleRegisterCustomer}
            orders={orders}
            theme={theme}
          />
        )}
      </main>

      {/* FLOATING GEMINI CHAT BOT PANEL */}
      <AIChatBot products={products} onAddProductToCart={(p) => addToCart(p, 1)} />

      {/* FOOTER */}
      <footer className={`border-t py-6 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900 bg-zinc-950 text-zinc-500" : "border-slate-200 bg-white text-slate-400"}`}>
        <div className="mx-auto w-full max-w-7xl px-4 flex flex-col sm:flex-row items-center justify-between gap-4 sm:px-6">
          <p className="font-sans text-[11px] font-medium">
            &copy; 2026 salma-faruz. All rights reserved.
          </p>
          <div className="flex items-center gap-3">
            {!isAuthorizedAdmin && (
              <button
                onClick={() => setIsAdminLoginOpen(true)}
                className={`font-sans text-[10px] font-semibold uppercase tracking-wider cursor-pointer ${
                  theme === "dark" ? "text-zinc-400 hover:text-indigo-400" : "text-slate-450 hover:text-indigo-600"
                }`}
              >
                Staff Portal
              </button>
            )}
          </div>
        </div>
      </footer>

      {/* STAFF PORTAL LOGIN MODAL (CONFORMING TO DESIGN INTEGRITY) */}
      <AnimatePresence>
        {isAdminLoginOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="absolute inset-0" onClick={() => setIsAdminLoginOpen(false)} />
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`relative w-full max-w-sm rounded-3xl p-6 shadow-2xl border flex flex-col z-50 transition-colors duration-500 ${
                theme === "dark" ? "bg-zinc-950 border-zinc-900 text-zinc-100" : "bg-white border-slate-100 text-slate-850"
              }`}
            >
              <div className={`flex items-center justify-between mb-4 pb-2 border-b transition-colors ${
                theme === "dark" ? "border-zinc-900" : "border-slate-100"
              }`}>
                <h4 className={`font-sans font-semibold text-sm ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>Staff Authentication Portal</h4>
                <button
                  onClick={() => setIsAdminLoginOpen(false)}
                  className={`rounded p-1 cursor-pointer transition-colors ${
                    theme === "dark" ? "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200" : "text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                  }`}
                >
                  <LogIn className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4">
                <p className={`text-xs leading-relaxed font-sans ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                  Authorized store staff and administrators can access the ledger controls using the secure key.
                </p>

                {isFirebaseConfigured ? (
                  <button
                    onClick={async () => {
                      setIsAdminLoginOpen(false);
                      await handleLogin();
                    }}
                    className={`w-full rounded-xl py-2.5 text-xs text-center font-semibold uppercase tracking-wider cursor-pointer shadow transition-all ${
                      theme === "dark" ? "bg-zinc-100 hover:bg-zinc-200 text-zinc-950" : "bg-slate-900 text-white hover:bg-slate-800"
                    }`}
                  >
                    Google Owner Sign In
                  </button>
                ) : (
                  <div>
                    <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Enter Admin Password</label>
                    <input
                      type="password"
                      placeholder="Enter 'admin' to test"
                      value={adminPasswordInput}
                      onChange={(e) => setAdminPasswordInput(e.target.value)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-xs outline-none mb-4 font-sans transition-all ${
                        theme === "dark" 
                          ? "border-zinc-800 bg-zinc-900 text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-700 focus:ring-1 focus:ring-zinc-700" 
                          : "border-slate-200 bg-white text-slate-800 placeholder:text-slate-400 focus:border-slate-800 focus:ring-1 focus:ring-slate-800"
                      }`}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          if (adminPasswordInput === "admin") {
                            handleAdminMockLogin();
                            setIsAdminLoginOpen(false);
                            setAdminPasswordInput("");
                          } else {
                            alert("Invalid Admin credentials.");
                          }
                        }
                      }}
                    />
                    <button
                      onClick={() => {
                        if (adminPasswordInput === "admin") {
                          handleAdminMockLogin();
                          setIsAdminLoginOpen(false);
                          setAdminPasswordInput("");
                        } else {
                          alert("Invalid Admin credentials.");
                        }
                      }}
                      className={`w-full rounded-xl py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-all ${
                        theme === "dark" ? "bg-zinc-100 hover:bg-zinc-200 text-zinc-950" : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      Verify & Access Admin
                    </button>
                  </div>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
