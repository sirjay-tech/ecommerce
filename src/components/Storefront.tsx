import React, { useState, useEffect } from "react";
import { 
  Search, SlidersHorizontal, Plus, Minus, Trash2, X, ShoppingBag, 
  ChevronRight, Sparkles, Check, AlertCircle, ShoppingCart, HelpCircle,
  Heart, Loader2, ArrowLeft, Clock, History, Tag, ChevronLeft, User
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Product, CartItem, Order } from "../types";
import { useCart } from "../context/CartContext";

interface StorefrontProps {
  products: Product[];
  categories: string[];
  cartItems: CartItem[];
  onPurchaseComplete: (order: Order) => void;
  currentUser: any;
  onRegisterCustomer: (name: string, email: string) => void;
  orders: Order[];
  theme?: "light" | "dark";
}

const LOCALITIES_MAP: Record<string, string[]> = {
  "Western Area Urban (Freetown)": ["Aberdeen", "Brookfields", "Calaba Town", "Central", "Juba", "Kissy", "Lumley", "Wellington"],
  "Western Area Rural": ["Adonkia", "Benguema", "Goderich", "Hastings", "Tombo", "Waterloo"]
};

const CATEGORIES_FALLBACK = ["All", "Workspace", "Audio", "Living", "Apparel"];

export default function Storefront({
  products,
  categories,
  cartItems,
  onPurchaseComplete,
  currentUser,
  onRegisterCustomer,
  orders,
  theme = "light"
}: StorefrontProps) {
  const { 
    addToCart, 
    removeFromCart, 
    updateCartQuantity, 
    clearCart, 
    wishlist, 
    toggleWishlist 
  } = useCart();

  const finalCategories = ["All", ...categories.filter(c => c !== "All")];

  // Storefront tab system: catalog, wishlist, orders
  const [activeTab, setActiveTab] = useState<"catalog" | "wishlist" | "orders">("catalog");

  // Storefront Filtering/Sorting State
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [sortBy, setSortBy] = useState("default"); // default, price-asc, price-desc, popularity

  // UI Drawer/Modal Opening states
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  
  // Checkout Multi-Step Modal variables
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [checkoutStep, setCheckoutStep] = useState(1); // 1: Shipping, 2: Payment, 3: Order Review, 4: Success
  const [shippingInfo, setShippingInfo] = useState({
    name: currentUser?.displayName || "",
    email: currentUser?.email || "",
    phone: "",
    region: "",
    locality: "",
    streetAddress: ""
  });
  const [paymentInfo, setPaymentInfo] = useState({
    orangeMoneyTxId: ""
  });
  const [placedOrderId, setPlacedOrderId] = useState("");
  const [lastSupplierPayload, setLastSupplierPayload] = useState<any>(null);

  // Customer registration state
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [signupName, setSignupName] = useState("");
  const [signupEmail, setSignupEmail] = useState("");

  // Prefill details once user authenticates
  useEffect(() => {
    if (currentUser) {
      setShippingInfo((prev) => ({
        ...prev,
        name: currentUser.displayName || prev.name,
        email: currentUser.email || prev.email,
      }));
    }
  }, [currentUser]);

  // Product detail customization preferences
  const [selectedSize, setSelectedSize] = useState("Medium");
  const [selectedColor, setSelectedColor] = useState("Graphite");

  // Live filter computation
  const filteredProducts = products.filter((p) => {
    const matchesCategory = selectedCategory === "All" || p.category === selectedCategory;
    const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
                          p.description.toLowerCase().includes(searchTerm.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === "price-asc") return a.price - b.price;
    if (sortBy === "price-desc") return b.price - a.price;
    if (sortBy === "popularity") return b.popularity - a.popularity;
    return 0; // default (nature index)
  });

  // Calculate Cart Financial Summaries
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const estimatedTax = subtotal * 0.1; // 10% tax rate
  const shippingCost = subtotal > 150 ? 0 : subtotal === 0 ? 0 : 15.00; // Free shipping over $150
  const orderTotal = subtotal + estimatedTax + shippingCost;

  // Filter products that exist inside the wishlist set
  const wishlistProducts = products.filter((p) => wishlist.includes(p.id));

  // Shopping Cart Management
  const handleAddToCart = (product: Product, quantity = 1) => {
    if (product.stock <= 0) {
      alert("This item is currently out of stock.");
      return;
    }

    const existingItem = cartItems.find((item) => item.productId === product.id);
    const newQuantity = existingItem ? existingItem.quantity + quantity : quantity;

    if (newQuantity > product.stock) {
      alert(`Cannot add more. Limit exceeded. Only ${product.stock} items are in stock.`);
      return;
    }

    addToCart(product, quantity);

    if ("vibrate" in navigator) {
      navigator.vibrate(50);
    }
  };

  const handleUpdateQuantity = (productId: string, delta: number) => {
    const item = cartItems.find((i) => i.productId === productId);
    if (item) {
      const newQty = item.quantity + delta;
      if (newQty <= 0) {
        removeFromCart(productId);
      } else if (newQty > item.stock) {
        alert(`Sorry, only ${item.stock} items are available in stock.`);
      } else {
        updateCartQuantity(productId, newQty);
      }
    }
  };

  const removeCartItem = (productId: string) => {
    removeFromCart(productId);
  };

  // Function to serialize and prepare Dropshipping Supplier Payload
  const getPreparedSupplierPayload = (orderId: string, currentItems: CartItem[]) => {
    const suppliers: { [url: string]: any } = {};

    currentItems.forEach((item) => {
      // Look up full product details to fetch supplier_source_url and supplier_cost_price
      const realP = products.find((prod) => prod.id === item.productId);
      const supplierUrl = realP?.supplier_source_url || "https://api.dropship-supplier.com/v1/fulfill";
      const costPrice = realP?.supplier_cost_price || Math.max(1, item.price * 0.6); // Fallback: 60% of retail price

      if (!suppliers[supplierUrl]) {
        suppliers[supplierUrl] = {
          items: []
        };
      }

      suppliers[supplierUrl].items.push({
        sku: item.productId,
        name: item.name,
        quantity: item.quantity,
        cost: costPrice
      });
    });

    const payload = {
      orderRef: orderId,
      shippingInfo: {
        recipient_name: shippingInfo.name,
        shipping_address_line1: shippingInfo.streetAddress,
        shipping_city: shippingInfo.locality,
        shipping_zip: "Sierra Leone",
        recipient_email: shippingInfo.email
      },
      suppliers: suppliers
    };

    return payload;
  };

  // Submit actual checkouts to dashboard state
  const handlePlaceOrder = () => {
    if (!shippingInfo.name || !shippingInfo.email || !shippingInfo.streetAddress || !shippingInfo.region || !shippingInfo.locality || !shippingInfo.phone) {
      alert("Please provide the complete shipping details, including region, locality, street address, and phone.");
      return;
    }

    if (!paymentInfo.orangeMoneyTxId) {
      alert("Please enter your Orange Money Transaction ID (TxID) to complete the order.");
      return;
    }

    const orderId = `ORD-${Math.floor(Math.random() * 900000) + 100000}`;
    const newOrder: Order = {
      id: orderId,
      userId: currentUser?.uid || "anonymous-customer",
      customerName: shippingInfo.name,
      customerEmail: shippingInfo.email,
      shippingAddress: `${shippingInfo.streetAddress}, ${shippingInfo.locality}, ${shippingInfo.region}, Sierra Leone`,
      phone: shippingInfo.phone,
      shipping_address: {
        region: shippingInfo.region,
        locality: shippingInfo.locality,
        streetAddress: shippingInfo.streetAddress,
      },
      orangeMoneyTxId: paymentInfo.orangeMoneyTxId,
      paymentStatus: "Pending Verification",
      orderStatus: "Pending Payment Review",
      items: [...cartItems],
      subtotal,
      tax: estimatedTax,
      total: orderTotal,
      status: "pending",
      createdAt: new Date().toISOString()
    };

    setPlacedOrderId(orderId);
    
    // Generate and store supplier payload
    const payload = getPreparedSupplierPayload(orderId, [...cartItems]);
    setLastSupplierPayload(payload);

    onPurchaseComplete(newOrder);
    setCheckoutStep(4); // Advance to Success Screen

    // Clear active cart persistent list
    clearCart();
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 pointer-events-auto">
      {/* Dynamic Storefront Premium Tab Switchers */}
      <div className={`mb-10 flex justify-center border-b transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-slate-100/80"}`}>
        <div className="flex gap-8">
          <button
            onClick={() => setActiveTab("catalog")}
            className={`relative pb-3 text-xs font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer ${
              activeTab === "catalog"
                ? theme === "dark" ? "text-zinc-100 border-b-2 border-zinc-100" : "text-slate-900 border-b-2 border-slate-900"
                : theme === "dark" ? "text-zinc-500 hover:text-zinc-300" : "text-slate-400 hover:text-slate-600"
            }`}
          >
            Explore Store
          </button>
          
          <button
            onClick={() => setActiveTab("wishlist")}
            className={`relative pb-3 text-xs font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer flex items-center gap-1.5 ${
              activeTab === "wishlist"
                ? "text-rose-500 border-b-2 border-rose-500"
                : theme === "dark" ? "text-zinc-500 hover:text-zinc-300" : "text-slate-400 hover:text-slate-605"
            }`}
          >
            <Heart className={`h-3.5 w-3.5 ${wishlist.length > 0 ? "fill-rose-500 text-rose-500" : ""}`} />
            Wishlist
            {wishlist.length > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${theme === "dark" ? "bg-rose-950/40 text-rose-400 border border-rose-900/30" : "bg-rose-50 text-rose-600"}`}>
                {wishlist.length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab("orders")}
            className={`relative pb-3 text-xs font-bold uppercase tracking-wider transition-all duration-300 cursor-pointer flex items-center gap-1.5 ${
              activeTab === "orders"
                ? "text-indigo-500 border-b-2 border-indigo-500"
                : theme === "dark" ? "text-zinc-500 hover:text-zinc-300" : "text-slate-400 hover:text-slate-650"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            Order Tracker
            {currentUser && orders.filter(o => o.userId === currentUser.uid).length > 0 && (
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${theme === "dark" ? "bg-indigo-950/40 text-indigo-400 border border-indigo-900/30" : "bg-indigo-50 text-indigo-650"}`}>
                {orders.filter(o => o.userId === currentUser.uid).length}
              </span>
            )}
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === "catalog" && (
          <motion.div
            key="catalog-view"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.2 }}
          >
            {/* Search and Filters Section */}
            <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              {/* Search Block */}
              <div className="relative flex-1 max-w-md">
                <Search className={`absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`} />
                <input
                  type="text"
                  placeholder="Search catalog entries..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className={`w-full rounded-full border backdrop-blur-sm py-2.5 pl-11 pr-4 font-sans text-sm outline-none shadow-sm transition-all focus:ring-1 focus:ring-indigo-500 ${
                    theme === "dark" 
                      ? "border-zinc-800 bg-zinc-900/60 text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-700" 
                      : "border-white/40 bg-white/40 text-slate-800 placeholder:text-slate-400 focus:border-indigo-500"
                  }`}
                />
              </div>

              {/* Categories Pills Bar & Sorter */}
              <div className="flex flex-wrap items-center gap-3">
                <div className={`flex items-center gap-1 overflow-x-auto rounded-full p-1 border backdrop-blur-sm shadow-sm transition-colors ${
                  theme === "dark" ? "bg-zinc-900/40 border-zinc-800" : "bg-white/30 border-white/60"
                }`}>
                  {finalCategories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold cursor-pointer transition-all ${
                        selectedCategory === cat
                          ? theme === "dark" ? "bg-zinc-100 text-zinc-950 shadow-md border border-zinc-100" : "bg-slate-900 text-white shadow-md border border-slate-900"
                          : theme === "dark" ? "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/40" : "text-slate-600 hover:text-slate-900 hover:bg-white/40"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                <div className={`flex items-center gap-2 rounded-full border backdrop-blur-sm px-3 py-1.5 shadow-sm transition-colors ${
                  theme === "dark" ? "border-zinc-805 bg-zinc-900/60" : "border-white/60 bg-white/40"
                }`}>
                  <SlidersHorizontal className={`h-3.5 w-3.5 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`} />
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                    className={`bg-transparent font-sans text-xs font-semibold outline-none cursor-pointer ${
                      theme === "dark" ? "text-zinc-300" : "text-slate-700"
                    }`}
                  >
                    <option value="default" className={theme === "dark" ? "bg-zinc-900 text-zinc-100" : ""}>Default Sort</option>
                    <option value="price-asc" className={theme === "dark" ? "bg-zinc-900 text-zinc-100" : ""}>Price: Low to High</option>
                    <option value="price-desc" className={theme === "dark" ? "bg-zinc-900 text-zinc-100" : ""}>Price: High to Low</option>
                    <option value="popularity" className={theme === "dark" ? "bg-zinc-900 text-zinc-100" : ""}>Popularity Score</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Product Catalog Grid Layout */}
            {sortedProducts.length === 0 ? (
              <div className={`flex flex-col items-center justify-center rounded-2xl border border-dashed py-16 text-center ${
                theme === "dark" ? "border-zinc-800 text-zinc-500" : "border-slate-300 text-slate-700"
              }`}>
                <AlertCircle className="mb-4 h-10 w-10 text-slate-300" />
                <h3 className={`text-base font-semibold ${theme === "dark" ? "text-zinc-300" : "text-slate-700"}`}>No products match search criteria</h3>
                <p className="max-w-xs text-xs text-slate-400 mt-1">Try resetting your filter categories or adjust search parameters.</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {sortedProducts.map((p) => {
                  const isLowStock = p.stock > 0 && p.stock <= 5;
                  const isOutOfStock = p.stock === 0;
                  const isLiked = wishlist.includes(p.id);

                  return (
                    <motion.div
                      layout
                      key={p.id}
                      initial={{ opacity: 0, scale: 0.98 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.2 }}
                      className={`group relative flex flex-col overflow-hidden rounded-3xl border transition-all duration-300 hover:-translate-y-1.5 shadow-sm p-4 ${
                        theme === "dark" 
                          ? "border-zinc-900 bg-zinc-900/30 hover:bg-zinc-900/50 hover:shadow-[0_8px_32px_rgba(0,0,0,0.4)]"
                          : "border-white/60 bg-white/45 hover:bg-white/65 hover:shadow-[0_8px_32px_rgba(31,38,135,0.06)]"
                      }`}
                    >
                      {/* Photo / Image container */}
                      <div className={`relative aspect-square w-full overflow-hidden rounded-2xl border shadow-inner ${
                        theme === "dark" ? "bg-zinc-950/45 border-zinc-850" : "bg-white/30 border-white/45"
                      }`}>
                        <img
                          src={p.imageUrl || "https://images.unsplash.com/photo-1531403009284-440f080d1e12?auto=format&fit=crop&q=80&w=800"}
                          alt={p.name}
                          onClick={() => setSelectedProduct(p)}
                          referrerPolicy="no-referrer"
                          className={`h-full w-full object-cover object-center group-hover:scale-105 transition duration-500 cursor-pointer ${isOutOfStock ? "opacity-35 grayscale" : ""}`}
                        />

                        {/* Interactive Wishlist Heart Button Overlay */}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            e.preventDefault();
                            toggleWishlist(p.id);
                          }}
                          className={`absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full shadow-[0_2px_10px_rgba(0,0,0,0.05)] border hover:scale-110 active:scale-95 transition-all cursor-pointer ${
                            theme === "dark" ? "bg-zinc-900/90 border-zinc-800 text-rose-500" : "bg-white/80 border-white/90 text-rose-500"
                          }`}
                        >
                          <Heart className={`h-4.5 w-4.5 transition-all ${isLiked ? "fill-rose-500 text-rose-500 scale-110 animate-pulse" : theme === "dark" ? "text-zinc-500 hover:text-zinc-300" : "text-slate-400 hover:text-slate-600"}`} />
                        </button>

                        {/* Stock level tags overlay */}
                        {isOutOfStock ? (
                          <div className="absolute top-3 left-3 rounded-full bg-slate-900 border border-slate-800 px-3 py-1 text-[9px] uppercase tracking-wider text-slate-100 font-bold font-mono">
                            Sold Out
                          </div>
                        ) : isLowStock ? (
                          <div className="absolute top-3 left-3 rounded-full bg-red-500 border border-red-650 px-2.5 py-0.5 text-[9px] uppercase tracking-wider text-white font-bold font-mono animate-pulse shadow-sm shadow-red-500/20">
                            🔥 Only {p.stock} left
                          </div>
                        ) : null}

                        <div className={`absolute bottom-3 left-3 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold font-mono ${
                          theme === "dark" ? "bg-zinc-900/90 border-zinc-800 text-zinc-350" : "bg-white/70 border-white/85 text-slate-600"
                        }`}>
                          {p.category}
                        </div>
                      </div>

                      {/* Name and pricing labels */}
                      <div className="mt-4 flex-1">
                        <div className="flex items-start justify-between">
                          <h4
                            onClick={() => setSelectedProduct(p)}
                            className={`font-sans font-medium group-hover:text-indigo-500 transition cursor-pointer text-sm truncate pr-2 ${
                              theme === "dark" ? "text-zinc-100" : "text-slate-900"
                            }`}
                          >
                            {p.name}
                          </h4>
                          <p className={`font-mono text-sm font-semibold ${theme === "dark" ? "text-zinc-300" : "text-slate-800"}`}>${p.price.toFixed(2)}</p>
                        </div>
                        <p className={`mt-1 line-clamp-2 text-xs leading-relaxed font-sans ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>{p.description}</p>
                        
                        {/* Dynamic view counters and low stock notices */}
                        {isLowStock && (
                          <p className="mt-2 text-[10px] font-bold font-mono text-red-550">
                            🔥 Only {p.stock} left in stock - order soon!
                          </p>
                        )}
                        
                        {p.popularity && p.popularity > 1 && (
                          <div className={`mt-2 flex items-center gap-1 text-[10px] font-bold font-mono ${theme === "dark" ? "text-indigo-400" : "text-indigo-500"}`}>
                            <Sparkles className={`h-3 w-3 animate-pulse ${theme === "dark" ? "text-indigo-400" : "text-indigo-500"}`} />
                            <span>{p.popularity * 14} shoppers viewed this today</span>
                          </div>
                        )}
                      </div>

                      {/* User interactive drawer trigger */}
                      <div className="mt-4">
                        <button
                          onClick={() => handleAddToCart(p, 1)}
                          disabled={isOutOfStock}
                          className={`w-full flex items-center justify-center gap-2 rounded-2xl border py-2.5 text-xs font-bold uppercase tracking-wider cursor-pointer shadow-[0_2px_10px_rgba(0,0,0,0.02)] transition-all duration-300 ${
                            theme === "dark"
                              ? "border-zinc-800 bg-zinc-900/90 text-zinc-100 hover:bg-zinc-100 hover:text-zinc-950 hover:border-zinc-100 shadow-md disabled:bg-zinc-900/40 disabled:text-zinc-600 disabled:border-zinc-900/45 disabled:cursor-not-allowed"
                              : "border-white/50 bg-white/60 text-slate-800 backdrop-blur-sm hover:bg-slate-900 hover:text-white hover:shadow-md disabled:bg-slate-100/40 disabled:text-slate-400 disabled:border-slate-100/40 disabled:cursor-not-allowed"
                          }`}
                        >
                          {isOutOfStock ? (
                            <>Out of Stock</>
                          ) : (
                            <>
                              <Plus className="h-3.5 w-3.5" />
                              Add to Cart
                            </>
                          )}
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* WISHLIST TAB SCREEN */}
        {activeTab === "wishlist" && (
          <motion.div
            key="wishlist-view"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
            <div className={`border-b pb-4 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-indigo-50"}`}>
              <h2 className={`font-sans font-semibold text-lg ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>Saved Wishlist</h2>
              <p className="text-xs text-slate-400 mt-1">Interactive wishlist synced with your local session and cloud profile.</p>
            </div>

            {wishlistProducts.length === 0 ? (
              <div className={`flex flex-col items-center justify-center rounded-3xl border border-dashed py-20 text-center transition-all ${
                theme === "dark" ? "border-zinc-850 bg-zinc-900/10" : "border-slate-200 bg-white/30"
              }`}>
                <Heart className={`mb-4 h-12 w-12 stroke-1 ${theme === "dark" ? "text-zinc-700" : "text-slate-300"}`} />
                <h3 className={`text-sm font-semibold ${theme === "dark" ? "text-zinc-300" : "text-slate-700"}`}>Your wishlist is empty</h3>
                <p className="max-w-xs text-xs text-slate-400 mt-1">Click the heart button on any product card in the catalog to save it for later.</p>
                <button
                  onClick={() => setActiveTab("catalog")}
                  className={`mt-6 rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer shadow-sm transition-all ${
                    theme === "dark" ? "bg-zinc-100 text-zinc-950 hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-850"
                  }`}
                >
                  Explore Store
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
                {wishlistProducts.map((p) => {
                  const isOutOfStock = p.stock === 0;
                  return (
                    <motion.div
                      layout
                      key={`wish-${p.id}`}
                      className="group relative flex flex-col overflow-hidden rounded-3xl border border-white/60 bg-white/45 backdrop-blur-md p-4 shadow-sm"
                    >
                      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-white/30 border border-white/40">
                        <img
                          src={p.imageUrl}
                          alt={p.name}
                          className={`h-full w-full object-cover object-center ${isOutOfStock ? "opacity-35 grayscale" : ""}`}
                        />
                        <button
                          onClick={() => toggleWishlist(p.id)}
                          className="absolute top-3 right-3 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/80 backdrop-blur-md shadow border border-white/90 text-rose-500 cursor-pointer"
                        >
                          <X className="h-4 w-4 text-slate-500" />
                        </button>
                      </div>

                      <div className="mt-4 flex-1">
                        <div className="flex items-start justify-between">
                          <h4 className="font-sans font-medium text-slate-900 text-sm truncate pr-2">{p.name}</h4>
                          <p className="font-mono text-sm font-semibold text-slate-800">${p.price.toFixed(2)}</p>
                        </div>
                        <p className="mt-1 line-clamp-2 text-xs text-slate-400 font-sans">{p.description}</p>
                      </div>

                      <div className="mt-4 flex gap-2">
                        <button
                          onClick={() => {
                            if (p.stock > 0) {
                              addToCart(p, 1);
                              toggleWishlist(p.id); // Remove from wishlist on move to cart
                            } else {
                              alert("Sorry, this item is depleted from stock catalog.");
                            }
                          }}
                          disabled={isOutOfStock}
                          className="flex-1 flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2 text-xs font-semibold text-white tracking-wider hover:bg-slate-800 cursor-pointer disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                        >
                          <ShoppingCart className="h-3.5 w-3.5" />
                          Move to Cart
                        </button>
                        <button
                          onClick={() => toggleWishlist(p.id)}
                          className="rounded-xl border border-rose-100 p-2.5 text-rose-550 hover:bg-rose-50 cursor-pointer"
                          title="Remove from wishlist"
                        >
                          <Trash2 className="h-4 w-4 text-rose-500" />
                        </button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* CUSTOMER ORDER TRACKER TAB */}
        {activeTab === "orders" && (
          <motion.div
            key="orders-view"
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -15 }}
            transition={{ duration: 0.2 }}
            className="space-y-6"
          >
            <div className={`border-b pb-4 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-indigo-50"}`}>
              <h2 className={`font-sans font-semibold text-lg ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>Order Dispatch Ledger</h2>
              <p className="text-xs text-slate-400 mt-1">Track pending transactions and dispatch timelines in real-time.</p>
            </div>

            {!currentUser ? (
              <div className={`flex flex-col items-center justify-center rounded-3xl border border-dashed p-16 text-center shadow-sm transition-all duration-550 ${
                theme === "dark" ? "border-zinc-850 bg-zinc-900/15" : "border-slate-200 bg-white/45"
              }`}>
                <div className={`mb-4 flex h-14 w-14 items-center justify-center rounded-full border transition-colors ${
                  theme === "dark" ? "bg-zinc-900 border-zinc-800 text-indigo-400" : "bg-slate-50 border-slate-100 text-indigo-500"
                }`}>
                  <User className="h-6 w-6" />
                </div>
                <h3 className={`text-sm font-sans font-semibold ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Secure Purchase Order Tracking</h3>
                <p className="max-w-xs text-xs text-slate-400 mt-2 font-sans leading-relaxed">
                  Please register or log in to access secure history features and view active shipments.
                </p>
                <button
                  onClick={() => setIsAuthModalOpen(true)}
                  className={`mt-6 rounded-xl px-6 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer shadow transition-all ${
                    theme === "dark" ? "bg-zinc-100 text-zinc-950 hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-800"
                  }`}
                >
                  Register Profile
                </button>
              </div>
            ) : orders.filter(o => o.userId === currentUser.uid).length === 0 ? (
              <div className={`flex flex-col items-center justify-center rounded-3xl border border-dashed p-16 text-center transition-all ${
                theme === "dark" ? "border-zinc-850 bg-zinc-900/15" : "border-slate-200 bg-white/40"
              }`}>
                <ShoppingBag className={`mb-4 h-12 w-12 stroke-1 ${theme === "dark" ? "text-zinc-700" : "text-slate-300"}`} />
                <h3 className={`text-sm font-semibold text-slate-750 ${theme === "dark" ? "text-zinc-300" : "text-slate-755 text-slate-700"}`}>No shipments found</h3>
                <p className="max-w-xs text-xs text-slate-400 mt-1">You haven't generated any customer checkout invoices yet.</p>
                <button
                  onClick={() => setActiveTab("catalog")}
                  className={`mt-6 rounded-full px-5 py-2 text-xs font-semibold uppercase tracking-wider cursor-pointer transition-all ${
                    theme === "dark" ? "bg-zinc-100 text-zinc-950 hover:bg-zinc-200" : "bg-slate-900 text-white hover:bg-slate-850"
                  }`}
                >
                  Explore Store
                </button>
              </div>
            ) : (
              <div className="space-y-6">
                {orders
                  .filter((o) => o.userId === currentUser.uid)
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                  .map((order) => {
                    const statusOrder = ["pending", "processing", "shipped", "delivered"];
                    const currentStatusIdx = statusOrder.indexOf(order.status || "pending");

                    const steps = [
                      { label: "Ordered Placed", key: "pending", desc: "Awaiting confirmation" },
                      { label: "Preparing Store", key: "processing", desc: "Packaging items" },
                      { label: "Transit Dispatch", key: "shipped", desc: "Out for delivery" },
                      { label: "Arrived Safely", key: "delivered", desc: "Package delivered" }
                    ];

                    return (
                      <div
                        key={order.id}
                        className="rounded-3xl border border-white/60 bg-white/50 backdrop-blur-md p-6 shadow-sm hover:shadow-md transition-all duration-300"
                      >
                        {/* Header Details */}
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
                          <div className="space-y-1">
                            <span className="text-[10px] uppercase font-mono tracking-wider font-bold text-slate-400">Order Reference</span>
                            <h4 className="font-mono text-sm font-bold text-slate-800">{order.id}</h4>
                          </div>
                          
                          <div className="flex flex-wrap gap-4 text-xs">
                            <div className="space-y-1">
                              <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block text-left sm:text-right">Transaction Total</span>
                              <span className="font-mono font-bold text-slate-900 block">${order.total.toFixed(2)}</span>
                            </div>
                            <div className="space-y-1">
                              <span className="text-[10px] uppercase font-mono tracking-wider text-slate-400 block text-left sm:text-right">Placed On</span>
                              <span className="text-slate-600 block">{new Date(order.createdAt).toLocaleDateString()}</span>
                            </div>
                          </div>
                        </div>

                        {/* Shipment Items Snapshot Summary */}
                        <div className="my-4 space-y-2">
                          <span className="text-[10px] uppercase font-mono tracking-wider font-bold text-slate-400 block">Package Contents</span>
                          <div className="flex flex-wrap gap-2">
                            {order.items.map((item, idx) => (
                              <div
                                key={idx}
                                className="flex items-center gap-2 rounded-xl bg-white/80 border border-slate-100 px-3 py-1.5 text-xs text-slate-700 shadow-sm"
                              >
                                {item.imageUrl && (
                                  <img
                                    src={item.imageUrl}
                                    alt={item.name}
                                    className="h-5 w-5 rounded object-cover"
                                  />
                                )}
                                <span className="font-medium">{item.name}</span>
                                <span className="font-mono text-slate-400">x{item.quantity}</span>
                              </div>
                            ))}
                          </div>
                        </div>

                        {/* Order Status Tracking Indicator Stepper Line */}
                        <div className="mt-8">
                          <span className="text-[10px] uppercase font-mono tracking-wider font-bold text-slate-400 block mb-6">Delivery Dispatch Timeline</span>
                          
                          <div className="relative flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 sm:gap-4 px-2">
                            {/* Connector horizontal line background for wide screens */}
                            <div className="absolute top-[15px] left-8 right-8 h-0.5 bg-slate-100 hidden sm:block -z-10" />
                            
                            {steps.map((step, idx) => {
                              const isCompleted = idx <= currentStatusIdx;
                              const isCurrent = idx === currentStatusIdx;
                              
                              return (
                                <div key={step.key} className="flex sm:flex-col items-center gap-4 sm:gap-2 flex-1 w-full text-left sm:text-center">
                                  {/* Step Circle Indicator */}
                                  <div
                                    className={`h-8 w-8 rounded-full flex items-center justify-center border-2 transition-all duration-350 shadow-sm ${
                                      isCompleted
                                        ? isCurrent
                                          ? "bg-slate-900 border-slate-900 text-white animate-pulse"
                                          : "bg-emerald-500 border-emerald-500 text-white"
                                        : "bg-white border-slate-200 text-slate-300"
                                    }`}
                                  >
                                    {isCompleted && !isCurrent ? (
                                      <Check className="h-4.5 w-4.5" />
                                    ) : (
                                      <span className="text-xs font-bold font-mono">{idx + 1}</span>
                                    )}
                                  </div>

                                  {/* Label and Sub/Desc Descriptions */}
                                  <div className="space-y-0.5">
                                    <span
                                      className={`text-xs font-bold block ${
                                        isCompleted ? "text-slate-800" : "text-slate-400"
                                      }`}
                                    >
                                      {step.label}
                                    </span>
                                    <span className="text-[10px] text-slate-400 block leading-none">{step.desc}</span>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Checkout Drawer Access Button */}
      {cartItems.length > 0 && !isCartOpen && (
        <button
          onClick={() => setIsCartOpen(true)}
          className="fixed bottom-6 left-6 z-40 flex items-center gap-2 rounded-full bg-slate-900/90 backdrop-blur-md px-5 py-3.5 text-white shadow-2xl hover:scale-105 active:scale-95 transition-all text-sm border border-slate-800 cursor-pointer animate-none"
        >
          <ShoppingCart className="h-4.5 w-4.5 text-indigo-400" />
          <span className="font-bold">{cartItems.reduce((acc, i) => acc + i.quantity, 0)}</span>
          <span className="border-l border-slate-800 pl-2 text-xs text-slate-200">View Cart (${subtotal.toFixed(2)})</span>
        </button>
      )}

      {/* PRODUCT DETAILS DIALOG/MODAL */}
      <AnimatePresence>
        {selectedProduct && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md">
            {/* Click backdrop to exit */}
            <div className="absolute inset-0" onClick={() => setSelectedProduct(null)} />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`relative w-full max-w-2xl overflow-hidden rounded-3xl border shadow-2xl md:grid md:grid-cols-2 transition-colors duration-500 ${
                theme === "dark" ? "bg-zinc-950/90 border-zinc-900 text-zinc-100" : "bg-white/85 border-white/50 text-slate-850"
              }`}
            >
              {/* Image Column */}
              <div className={`relative aspect-square md:aspect-auto md:h-full border-r transition-colors duration-500 ${
                theme === "dark" ? "bg-zinc-900 border-zinc-900" : "bg-slate-50 border-slate-100"
              }`}>
                <img
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center"
                />
                <button
                  onClick={() => setSelectedProduct(null)}
                  className={`absolute top-4 left-4 rounded-full p-1.5 shadow-md cursor-pointer block md:hidden transition-colors ${
                    theme === "dark" ? "bg-zinc-900 text-zinc-200 hover:bg-zinc-800" : "bg-white text-slate-700 hover:bg-slate-100"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Information Column */}
              <div className="p-6 flex flex-col justify-between">
                <div>
                  <div className="hidden md:flex justify-end">
                    <button
                      onClick={() => setSelectedProduct(null)}
                      className={`rounded p-1 cursor-pointer transition-colors ${
                        theme === "dark" ? "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200" : "text-slate-440 hover:bg-slate-50 hover:text-slate-700"
                      }`}
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <span className={`font-mono text-[10px] uppercase font-bold tracking-wider ${theme === "dark" ? "text-emerald-450 text-emerald-400" : "text-emerald-600"}`}>
                    {selectedProduct.category}
                  </span>
                  <h3 className={`font-sans font-medium text-lg mt-1 leading-snug ${theme === "dark" ? "text-zinc-50" : "text-slate-900"}`}>{selectedProduct.name}</h3>
                  <p className={`font-mono text-base font-bold mt-1 ${theme === "dark" ? "text-zinc-350" : "text-slate-800"}`}>${selectedProduct.price.toFixed(2)}</p>

                  <div className={`my-4 border-t pt-3 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-slate-100"}`}>
                    <p className={`text-xs leading-relaxed font-sans ${theme === "dark" ? "text-zinc-400" : "text-slate-505 text-slate-500"}`}>{selectedProduct.description}</p>
                  </div>

                  {/* Size Selectors Mock */}
                  <div className="mb-3">
                    <span className={`text-[10px] uppercase tracking-wider font-semibold font-sans ${theme === "dark" ? "text-zinc-550 text-zinc-500" : "text-slate-400"}`}>Select Size</span>
                    <div className="mt-1 flex gap-2">
                      {["Small", "Medium", "Large"].map((size) => (
                        <button
                          key={size}
                          onClick={() => setSelectedSize(size)}
                          className={`rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer transition ${
                            selectedSize === size
                              ? theme === "dark" ? "bg-zinc-100 text-zinc-950 border-zinc-100" : "bg-slate-900 text-white border-slate-900"
                              : theme === "dark" ? "bg-zinc-900 text-zinc-300 border-zinc-800 hover:text-zinc-105 hover:bg-zinc-850" : "bg-white text-slate-600 border-slate-200 hover:text-slate-900"
                          }`}
                        >
                          {size}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Color Selectors Mock */}
                  <div className="mb-4">
                    <span className={`text-[10px] uppercase tracking-wider font-semibold font-sans ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Select Outline Color</span>
                    <div className="mt-1 flex gap-2">
                      {["Graphite", "Alpine White", "Obsidian"].map((color) => (
                        <button
                          key={color}
                          onClick={() => setSelectedColor(color)}
                          className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold cursor-pointer transition ${
                            selectedColor === color
                              ? theme === "dark" ? "bg-zinc-200 text-zinc-950 border-zinc-200 font-bold" : "bg-slate-905 text-slate-900 border-slate-900 bg-slate-100"
                              : theme === "dark" ? "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-205" : "bg-white text-slate-505 text-slate-500 border-slate-205 border-slate-200 hover:text-slate-805 text-slate-800"
                          }`}
                        >
                          {color}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Confirm additions */}
                <div>
                  <div className={`flex items-center justify-between py-2 border-t transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-slate-100"}`}>
                    <span className={`text-xs ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>Stock Availability:</span>
                    {selectedProduct.stock === 0 ? (
                      <span className="text-xs font-bold font-mono text-red-650 uppercase text-red-650 text-red-500">Unavailable</span>
                    ) : (
                      <span className={`text-xs font-mono ${theme === "dark" ? "text-zinc-500" : "text-slate-500"}`}>{selectedProduct.stock} items remaining</span>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      handleAddToCart(selectedProduct, 1);
                      setSelectedProduct(null);
                    }}
                    disabled={selectedProduct.stock === 0}
                    className={`w-full rounded-xl py-2.5 text-xs font-semibold uppercase tracking-wider shadow cursor-pointer transition ${
                      theme === "dark"
                        ? "bg-zinc-100 text-zinc-950 hover:bg-zinc-200 disabled:bg-zinc-900 disabled:text-zinc-650 disabled:cursor-not-allowed"
                        : "bg-slate-900 text-white hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed"
                    }`}
                  >
                    {selectedProduct.stock === 0 ? "Out of Stock" : "Add to Shopping Bag"}
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SHOPPING CARTPERSISTENT SIDE DRAWER */}
      <AnimatePresence>
        {isCartOpen && (
          <div className="fixed inset-0 z-50 overflow-hidden">
            {/* Backdrop click to close */}
            <div className="absolute inset-0 bg-black/40 backdrop-blur-md" onClick={() => setIsCartOpen(false)} />

            <div className="fixed inset-y-0 right-0 flex max-w-full pl-10">
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ type: "spring", damping: 25, stiffness: 220 }}
                className={`w-screen max-w-md backdrop-blur-xl border-l shadow-2xl flex flex-col h-full overflow-hidden transition-colors duration-500 ${
                  theme === "dark" ? "bg-zinc-950/95 border-zinc-900 text-zinc-100" : "bg-white/75 border-white/50 text-slate-850"
                }`}
              >
                {/* Header Container */}
                <div className={`flex items-center justify-between border-b px-4 py-5 transition-colors duration-500 ${
                  theme === "dark" ? "border-zinc-900 bg-zinc-900/40" : "border-slate-150 bg-slate-50"
                }`}>
                  <div className="flex items-center gap-2">
                    <ShoppingBag className={`h-5 w-5 ${theme === "dark" ? "text-indigo-400" : "text-indigo-600"}`} />
                    <h2 className={`font-sans font-medium ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>Your Shopping Bag</h2>
                  </div>
                  <button
                    onClick={() => setIsCartOpen(false)}
                    className={`rounded p-1 cursor-pointer transition-colors ${
                      theme === "dark" ? "text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200" : "text-slate-400 hover:bg-slate-205 hover:text-slate-705"
                    }`}
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                {/* Items Scrolling Module */}
                <div className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
                  {cartItems.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-center">
                      <ShoppingBag className={`h-10 w-10 mb-2 ${theme === "dark" ? "text-zinc-800" : "text-slate-200"}`} />
                      <p className={`text-xs font-sans ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Your shopping cart is currently empty.</p>
                      <button
                        onClick={() => setIsCartOpen(false)}
                        className={`mt-4 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer transition ${
                          theme === "dark" ? "border-zinc-800 text-zinc-300 hover:bg-zinc-900" : "border-slate-300 px-4 py-2 text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        Start Discovering
                      </button>
                    </div>
                  ) : (
                    cartItems.map((item) => (
                      <div key={item.productId} className={`flex gap-4 border-b pb-4 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900" : "border-slate-100"}`}>
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className={`h-16 w-16 rounded-xl object-cover transition-colors ${theme === "dark" ? "bg-zinc-900/60 border border-zinc-805" : "bg-slate-50 border border-slate-100"}`}
                        />
                        <div className="flex-1 flex flex-col justify-between">
                           <div>
                            <div className="flex items-start justify-between">
                              <h5 className={`font-sans font-medium text-xs line-clamp-1 ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>{item.name}</h5>
                              <button
                                onClick={() => removeCartItem(item.productId)}
                                className={`rounded p-0.5 cursor-pointer transition ${theme === "dark" ? "text-zinc-500 hover:text-red-400" : "text-slate-350 hover:text-red-500"}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <span className={`font-mono text-xs font-bold mt-1 block ${theme === "dark" ? "text-zinc-3500 text-zinc-300" : "text-slate-705 text-slate-700"}`}>${(item.price * item.quantity).toFixed(2)}</span>
                          </div>

                          {/* Control adjustments */}
                          <div className="flex items-center justify-between">
                            <span className={`font-sans text-[10px] ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Qty ({item.quantity})</span>
                            <div className={`flex items-center gap-2 rounded-lg border px-1.5 py-0.5 transition ${
                              theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-slate-200 bg-slate-50"
                            }`}>
                              <button
                                onClick={() => handleUpdateQuantity(item.productId, -1)}
                                className={`rounded p-0.5 cursor-pointer transition ${theme === "dark" ? "hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200" : "hover:bg-slate-200 text-slate-500"}`}
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className={`font-mono text-xs w-4 text-center ${theme === "dark" ? "text-zinc-300" : "text-slate-700"}`}>{item.quantity}</span>
                              <button
                                onClick={() => handleUpdateQuantity(item.productId, 1)}
                                className={`rounded p-0.5 cursor-pointer transition ${theme === "dark" ? "hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200" : "hover:bg-slate-200 text-slate-500"}`}
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Sub-totals fixed summary card */}
                {cartItems.length > 0 && (
                  <div className={`border-t p-4 transition-colors duration-500 ${theme === "dark" ? "border-zinc-900 bg-zinc-900/30" : "border-slate-200 bg-slate-50"}`}>
                    <div className="space-y-2">
                      <div className={`flex justify-between text-xs transition ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                        <span>Cart Subtotal</span>
                        <span className="font-mono">${subtotal.toFixed(2)}</span>
                      </div>
                      <div className={`flex justify-between text-xs transition ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                        <span>Estimated Sales Tax (10%)</span>
                        <span className="font-mono">${estimatedTax.toFixed(2)}</span>
                      </div>
                      <div className={`flex justify-between text-xs transition ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                        <span>Delivery & Shipping</span>
                        <span className="font-mono">{shippingCost === 0 ? "FREE" : `$${shippingCost.toFixed(2)}`}</span>
                      </div>
                      {shippingCost > 0 && (
                        <p className={`font-sans text-[10px] inline-block font-medium px-2 py-0.5 rounded border transition ${
                          theme === "dark" ? "bg-indigo-950/20 text-indigo-400 border-indigo-900/30" : "bg-indigo-50 text-indigo-600 border-indigo-100"
                        }`}>
                          Add ${(150 - subtotal).toFixed(2)} more for free shipping!
                        </p>
                      )}
                      <div className={`flex justify-between border-t pt-3 text-sm font-semibold transition duration-500 ${
                        theme === "dark" ? "border-zinc-800 text-zinc-100" : "border-slate-200 text-slate-900"
                      }`}>
                        <span>Estimated Total</span>
                        <span className="font-mono">${orderTotal.toFixed(2)}</span>
                      </div>
                    </div>

                    <button
                      onClick={() => {
                        if (!currentUser) {
                          setIsCartOpen(false);
                          setIsAuthModalOpen(true);
                        } else {
                          setIsCartOpen(false);
                          setIsCheckoutOpen(true);
                          setCheckoutStep(1);
                        }
                      }}
                      className={`w-full mt-4 flex items-center justify-center gap-2 rounded-xl py-3 text-xs font-semibold uppercase tracking-wider shadow cursor-pointer transition ${
                        theme === "dark"
                          ? "bg-zinc-100 text-zinc-950 hover:bg-zinc-200"
                          : "bg-slate-900 text-white hover:bg-slate-800"
                      }`}
                    >
                      Checkout Safely
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* CUSTOMER REGISTRATION / SIGNUP MODAL REQUIRED PRIOR TO CHECKOUT */}
      <AnimatePresence>
        {isAuthModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-md">
            <div className="absolute inset-0" onClick={() => setIsAuthModalOpen(false)} />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-sm overflow-hidden rounded-3xl bg-white/90 backdrop-blur-xl border border-slate-100 shadow-2xl p-6 flex flex-col z-50"
            >
              <div className="flex items-center justify-between pb-3 border-b border-indigo-50 mb-4">
                <div className="flex items-center gap-1.5">
                  <ShoppingBag className="h-4 w-4 text-indigo-600" />
                  <h3 className="font-sans font-semibold text-slate-800 text-sm">Customer Profile Sign-Up</h3>
                </div>
                <button
                  onClick={() => setIsAuthModalOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-50 hover:text-slate-700 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-4 font-sans text-xs">
                <p className="text-slate-505 leading-relaxed font-sans">
                  To secure your cart transaction and generate invoice details, please set up a quick customer profile.
                </p>

                <div className="space-y-3">
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Full Name</label>
                    <input
                      type="text"
                      placeholder="Jane Doe"
                      required
                      value={signupName}
                      onChange={(e) => setSignupName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none font-sans text-slate-800 bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>

                  <div>
                    <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Email Address</label>
                    <input
                      type="email"
                      placeholder="jane@example.com"
                      required
                      value={signupEmail}
                      onChange={(e) => setSignupEmail(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none font-sans text-slate-800 bg-white focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div className="space-y-2.5 pt-2">
                  <button
                    onClick={() => {
                      if (!signupName.trim() || !signupEmail.trim()) {
                        alert("Please fill in both name and email fields.");
                        return;
                      }
                      onRegisterCustomer(signupName, signupEmail);
                      setIsAuthModalOpen(false);
                      // Instantly transition to checkout with step 1
                      setIsCheckoutOpen(true);
                      setCheckoutStep(1);
                    }}
                    className="w-full rounded-xl bg-slate-900 py-3 text-center text-xs font-semibold text-white uppercase tracking-wider hover:bg-slate-800 cursor-pointer shadow-sm transition-all"
                  >
                    Register & Continue
                  </button>

                  <div className="flex items-center my-2 text-[10px] text-slate-400 font-bold uppercase tracking-wider justify-center gap-2">
                    <span className="h-[1px] bg-slate-100 flex-1" />
                    <span>Or</span>
                    <span className="h-[1px] bg-slate-100 flex-1" />
                  </div>

                  <button
                    onClick={async () => {
                      setIsAuthModalOpen(false);
                      const el = document.getElementById("aura-main-login-btn");
                      if (el) {
                        (el as any).click();
                      } else {
                        // Fallback mock customer
                        onRegisterCustomer("Aesthetics Guest", "customer@aura.studio");
                        // Instantly transition to checkout with step 1
                        setIsCheckoutOpen(true);
                        setCheckoutStep(1);
                      }
                    }}
                    className="w-full rounded-xl border border-slate-200 py-2.5 text-center text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    <Sparkles className="h-4 w-4 text-indigo-500 animate-pulse" />
                    Register with Google
                  </button>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SEAMLESS checkout INTEGRATED FLOW MODAL */}
      <AnimatePresence>
        {isCheckoutOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-md">
            {/* Click backdrop to exit */}
            <div className="absolute inset-0" onClick={() => checkoutStep !== 4 && setIsCheckoutOpen(false)} />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-xl overflow-hidden rounded-3xl bg-white/80 backdrop-blur-xl border border-white/50 shadow-2xl flex flex-col"
            >
              {/* Header */}
              <div className="flex items-center justify-between bg-slate-900 text-white p-4">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-indigo-400" />
                  <h3 className="font-sans font-medium text-sm">Secure Payment Gateway</h3>
                </div>
                {checkoutStep !== 4 && (
                  <button
                    onClick={() => setIsCheckoutOpen(false)}
                    className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Progress Indicator Steps */}
              {checkoutStep !== 4 && (
                <div className="flex border-b border-slate-100 bg-slate-50 px-6 py-3 justify-between">
                  {["Shipping Info", "Payment Method", "Order Summary"].map((label, idx) => {
                    const stepNum = idx + 1;
                    return (
                      <div key={label} className="flex items-center gap-2">
                        <div
                          className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold ${
                            checkoutStep >= stepNum
                              ? "bg-slate-900 text-white"
                              : "bg-slate-200 text-slate-500"
                          }`}
                        >
                          {stepNum}
                        </div>
                        <span
                          className={`font-sans text-[11px] font-semibold ${
                            checkoutStep === stepNum ? "text-slate-800" : "text-slate-400"
                          }`}
                        >
                          {label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="p-6 overflow-y-auto max-h-[400px]">
                {/* STEP 1: SHIPPING INFORMATION */}
                {checkoutStep === 1 && (
                  <div className="space-y-4">
                    {/* Sierra Leone Exclusive Delivery Policy Alert Banner */}
                    <div className={`p-3.5 rounded-2xl border flex gap-3 text-xs leading-relaxed transition-all ${
                      theme === "dark"
                        ? "bg-amber-950/10 border-amber-900/30 text-amber-300"
                        : "bg-amber-50 border-amber-200 text-amber-850"
                    }`}>
                      <AlertCircle className="h-5 w-5 shrink-0 text-amber-500" />
                      <div>
                        <span className="font-bold block tracking-tight">Delivery Policy Notice</span>
                        We exclusively fulfill orders inside <span className="font-semibold underline">Freetown (Urban)</span> and <span className="font-semibold underline">Western Area Rural</span>. Orders slated for locations outside these boundaries will be automatically blocked.
                      </div>
                    </div>

                    <h4 className={`font-sans font-medium text-sm mb-2 ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Sierra Leone Delivery Address Detail</h4>
                    <div>
                      <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Full Name</label>
                      <input
                        type="text"
                        value={shippingInfo.name}
                        onChange={(e) => setShippingInfo({ ...shippingInfo, name: e.target.value })}
                        placeholder="e.g. Samuel Bengu"
                        className={`w-full rounded-xl border px-3.5 py-2 text-xs outline-none focus:ring-1 ${
                          theme === "dark"
                            ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500 focus:ring-indigo-500"
                            : "border-slate-200 bg-white text-slate-850 focus:border-slate-800 focus:ring-slate-800"
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Email Address</label>
                      <input
                        type="email"
                        value={shippingInfo.email}
                        onChange={(e) => setShippingInfo({ ...shippingInfo, email: e.target.value })}
                        placeholder="samuel@example.com"
                        className={`w-full rounded-xl border px-3.5 py-2 text-xs outline-none focus:ring-1 ${
                          theme === "dark"
                            ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500 focus:ring-indigo-500"
                            : "border-slate-200 bg-white text-slate-850 focus:border-slate-800 focus:ring-slate-800"
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Mobile Telephone (SL Phone)</label>
                      <input
                        type="tel"
                        value={shippingInfo.phone}
                        onChange={(e) => setShippingInfo({ ...shippingInfo, phone: e.target.value })}
                        placeholder="e.g. +232 76 543210"
                        className={`w-full rounded-xl border px-3.5 py-2 text-xs outline-none focus:ring-1 ${
                          theme === "dark"
                            ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500 focus:ring-indigo-500"
                            : "border-slate-200 bg-white text-slate-850 focus:border-slate-800 focus:ring-slate-800"
                        }`}
                      />
                    </div>
                    <div>
                      <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Street Address / Landmark</label>
                      <input
                        type="text"
                        value={shippingInfo.streetAddress}
                        onChange={(e) => setShippingInfo({ ...shippingInfo, streetAddress: e.target.value })}
                        placeholder="e.g. 45 Wilkinson Road, near Lumley Roundabout"
                        className={`w-full rounded-xl border px-3.5 py-2 text-xs outline-none focus:ring-1 ${
                          theme === "dark"
                            ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500 focus:ring-indigo-500"
                            : "border-slate-200 bg-white text-slate-850 focus:border-slate-800 focus:ring-slate-800"
                        }`}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Region/District</label>
                        <select
                          value={shippingInfo.region}
                          onChange={(e) => setShippingInfo({ ...shippingInfo, region: e.target.value, locality: "" })}
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none focus:ring-1 ${
                            theme === "dark"
                              ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500"
                              : "border-slate-200 bg-white text-slate-850 focus:border-slate-800"
                          }`}
                        >
                          <option value="">-- Select Region --</option>
                          <option value="Western Area Urban (Freetown)">Western Area Urban (Freetown)</option>
                          <option value="Western Area Rural">Western Area Rural</option>
                        </select>
                      </div>
                      <div>
                        <label className={`text-[10px] uppercase font-bold block mb-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Locality/Neighborhood</label>
                        <select
                          value={shippingInfo.locality}
                          onChange={(e) => setShippingInfo({ ...shippingInfo, locality: e.target.value })}
                          disabled={!shippingInfo.region}
                          className={`w-full rounded-xl border px-3 py-2 text-xs outline-none focus:ring-1 ${
                            theme === "dark"
                              ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:border-indigo-500 disabled:opacity-40"
                              : "border-slate-200 bg-white text-slate-850 focus:border-slate-800 disabled:opacity-40"
                          }`}
                        >
                          <option value="">{shippingInfo.region ? "-- Choose Locality --" : "Select Region First"}</option>
                          {shippingInfo.region &&
                            (LOCALITIES_MAP[shippingInfo.region] || []).map((loc) => (
                              <option key={loc} value={loc}>{loc}</option>
                            ))
                          }
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: PAYMENT METHOD SUMMARY */}
                {checkoutStep === 2 && (
                  <div className="space-y-4">
                    <div className={`p-4 rounded-2xl border flex items-center gap-3.5 ${
                      theme === "dark" ? "border-orange-500/10 bg-orange-500/5 text-zinc-100" : "border-orange-500/20 bg-orange-500/5 text-slate-800"
                    }`}>
                      <div className="h-10 w-10 shrink-0 bg-[#FF6600] rounded-xl flex items-center justify-center font-bold text-white text-sm shadow-md font-mono tracking-wider">OM</div>
                      <div>
                        <h4 className="font-sans font-bold text-[#FF6600] text-sm">Orange Money Mobile Wallet</h4>
                        <p className={`text-[10px] ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>Fast offline USSD payments for Sierra Leone client assets.</p>
                      </div>
                    </div>

                    <div className={`flex items-center justify-between border-b border-dashed py-2.5 ${theme === "dark" ? "border-zinc-800" : "border-slate-200"}`}>
                       <span className={`text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Total Leone Amount</span>
                       <span className="font-mono text-base font-extrabold text-[#FF6600]">
                         Le {Math.round(orderTotal * 22500).toLocaleString()} <span className={`text-[10.5px] font-medium font-sans ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>(${orderTotal.toFixed(2)} USD)</span>
                       </span>
                    </div>

                    <div className={`rounded-xl border p-4 space-y-2 font-sans ${
                      theme === "dark" ? "border-zinc-800 bg-zinc-900 text-zinc-300" : "border-slate-200 bg-slate-50 text-slate-700"
                    }`}>
                       <span className={`text-[10px] uppercase font-bold block ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>USSD Payment Instructions</span>
                       <ol className="text-xs list-decimal list-inside space-y-1.5 leading-relaxed">
                          <li>Dial <span className={`font-mono font-bold ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>*144#</span> on your Orange SL mobile line.</li>
                          <li>Choose options: <span className="font-bold">Merchant Payment / Pay with Cash Code</span>.</li>
                          <li>Enter Merchant Code: <span className="font-mono font-bold text-[#FF6600]">076-543-210</span></li>
                          <li>Enter Exact Amount: <span className="font-mono font-bold">Le {Math.round(orderTotal * 22500).toLocaleString()}</span></li>
                       </ol>
                    </div>

                    <div>
                      <label className="text-[10px] uppercase text-[#FF6600] font-bold block mb-1">Orange Money Transaction ID (TxID)</label>
                      <input
                        type="text"
                        value={paymentInfo.orangeMoneyTxId}
                        onChange={(e) => setPaymentInfo({ orangeMoneyTxId: e.target.value.toUpperCase().trim() })}
                        placeholder="e.g. TXN-552617-SL"
                        className={`w-full rounded-xl border px-3.5 py-2.5 text-xs outline-none font-mono focus:border-[#FF6600] focus:ring-1 focus:ring-[#FF6600] ${
                          theme === "dark" ? "border-zinc-700 bg-zinc-800 text-zinc-100" : "border-slate-200 bg-white text-slate-800"
                        }`}
                      />
                      <span className={`text-[9px] block mt-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>
                        Copy and paste the exact reference code from your Orange Money receipt SMS here.
                      </span>
                    </div>
                  </div>
                )}

                {/* STEP 3: TRANSACTION REVIEW */}
                {checkoutStep === 3 && (
                  <div className="space-y-4">
                    <h4 className={`font-sans font-medium text-sm mb-2 ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Final Review & Complete</h4>
                    <div className={`rounded-xl border p-3.5 text-xs space-y-2 ${
                      theme === "dark" ? "border-zinc-800 bg-zinc-900 text-zinc-200" : "border-slate-200 bg-slate-50 text-slate-800"
                    }`}>
                      <p>
                        <span className={`font-semibold ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>Deliver To: </span>
                        {shippingInfo.name} ({shippingInfo.email}) — <span className="font-mono font-semibold">{shippingInfo.phone}</span>
                      </p>
                      <p>
                        <span className={`font-semibold ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>Address: </span>
                        {shippingInfo.streetAddress}, {shippingInfo.locality}, {shippingInfo.region}, Sierra Leone
                      </p>
                      <div className="flex items-center gap-2 pt-1 border-t border-dashed border-zinc-700 mt-2">
                        <span className={`font-semibold ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>Wallet: </span>
                        <span className="bg-orange-500/15 border border-orange-500/25 text-[#FF6600] px-2 py-0.5 rounded font-bold font-mono text-[10.5px]">
                          Orange Money (TxID: {paymentInfo.orangeMoneyTxId})
                        </span>
                      </div>
                    </div>

                    <div className={`rounded-xl border p-3 ${theme === "dark" ? "border-zinc-800 bg-zinc-950" : "border-slate-200 bg-white"}`}>
                      <span className={`text-[10px] uppercase tracking-wider font-semibold font-sans ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>Shopping List</span>
                      <div className="mt-2 space-y-2 max-h-[140px] overflow-y-auto">
                        {cartItems.map((item) => (
                          <div key={item.productId} className={`flex justify-between text-xs ${theme === "dark" ? "text-zinc-300" : "text-slate-705"}`}>
                            <span>{item.name} (x{item.quantity})</span>
                            <span className="font-mono">${(item.price * item.quantity).toFixed(2)}</span>
                          </div>
                        ))}
                      </div>

                      <div className={`border-t pt-3 mt-3 space-y-1 ${theme === "dark" ? "border-zinc-800" : "border-slate-150"}`}>
                        <div className={`flex justify-between text-xs ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                          <span>Subtotal</span>
                          <span className="font-mono">${subtotal.toFixed(2)}</span>
                        </div>
                        <div className={`flex justify-between text-xs ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                          <span>Tax (10%)</span>
                          <span className="font-mono">${estimatedTax.toFixed(2)}</span>
                        </div>
                        <div className={`flex justify-between text-xs ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                          <span>Shipping</span>
                          <span className="font-mono">${shippingCost.toFixed(2)}</span>
                        </div>
                        <div className={`flex justify-between text-sm font-semibold pt-2 border-t border-dashed ${
                          theme === "dark" ? "border-zinc-800 text-zinc-100" : "border-slate-200 text-slate-800"
                        }`}>
                          <span>Equivalent Sierra Leone Price</span>
                          <span className="font-mono text-[#FF6600]">Le {Math.round(orderTotal * 22500).toLocaleString()}</span>
                        </div>
                        <div className={`flex justify-between text-[11px] font-medium pt-1 ${
                          theme === "dark" ? "text-zinc-400" : "text-slate-500"
                        }`}>
                          <span>Standard Valuation USD</span>
                          <span className="font-mono shadow-sm">${orderTotal.toFixed(2)}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: TRANSACTION COMPLETED */}
                {checkoutStep === 4 && (
                  <div className="flex flex-col items-center justify-center py-8 text-center">
                    <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                      <Check className="h-8 w-8" />
                    </div>
                    <h3 className={`font-sans font-semibold text-lg ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>Order Successfully Placed</h3>
                    <p className={`max-w-xs text-xs mt-1 ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                      Your Orange Money payment has been registered with pending validation. Our team will verify your transaction code immediately.
                    </p>
                    
                    <div className={`mt-6 rounded-xl border px-4 py-2.5 ${theme === "dark" ? "border-zinc-800 bg-zinc-900" : "border-slate-200 bg-slate-50"}`}>
                      <span className={`text-[10px] uppercase block font-mono ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>Your Local Order ID</span>
                      <span className={`font-mono text-sm font-bold mt-0.5 inline-block ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>{placedOrderId}</span>
                    </div>

                    {lastSupplierPayload && (
                      <div className={`mt-6 w-full text-left rounded-2xl p-4 border font-mono shadow-inner overflow-hidden ${
                        theme === "dark" ? "bg-zinc-950 border-zinc-900" : "bg-slate-900 border-slate-800"
                      }`}>
                        <div className="flex items-center justify-between border-b border-slate-700 pb-2 mb-2 text-slate-400">
                          <span className="text-[9px] uppercase font-bold tracking-wider">📦 Prepared Supplier Order Payload (Automated)</span>
                          <span className="text-[8px] bg-indigo-500/20 text-indigo-400 px-2 py-0.5 rounded-full font-bold font-mono">Pending API</span>
                        </div>
                        <pre className="text-[9px] text-indigo-200 overflow-x-auto whitespace-pre-wrap max-h-36 font-mono leading-relaxed select-all">
                          {JSON.stringify(lastSupplierPayload, null, 2)}
                        </pre>
                        <p className="text-[8px] text-zinc-500 mt-2 font-sans leading-relaxed">
                          This structured payload aggregates customer info, supplier URL registries, and cost margin metrics.
                        </p>
                      </div>
                    )}

                    <button
                      onClick={() => {
                        setIsCheckoutOpen(false);
                        setCheckoutStep(1);
                      }}
                      className={`mt-8 rounded-xl px-6 py-2.5 text-xs font-semibold uppercase tracking-wider cursor-pointer ${
                        theme === "dark" ? "bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-bold" : "bg-slate-900 hover:bg-slate-800 text-white"
                      }`}
                    >
                      Continue Shopping
                    </button>
                  </div>
                )}
              </div>

              {/* Footers for steer panels */}
              {checkoutStep !== 4 && (
                <div className={`border-t p-4 flex justify-between items-center transition-colors ${
                  theme === "dark" ? "border-zinc-800 bg-zinc-900" : "border-slate-150 bg-slate-50"
                }`}>
                  <button
                    onClick={() => {
                      if (checkoutStep === 1) {
                        setIsCheckoutOpen(false);
                      } else {
                        setCheckoutStep((prev) => prev - 1);
                      }
                    }}
                    className={`rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer ${
                      theme === "dark" 
                        ? "border-zinc-700 text-zinc-305 hover:bg-zinc-800" 
                        : "border-slate-250 text-slate-600 hover:bg-white"
                    }`}
                  >
                    Back
                  </button>
                  
                  {checkoutStep < 3 ? (
                    <button
                      onClick={() => {
                        if (checkoutStep === 1) {
                          if (!shippingInfo.name || !shippingInfo.email || !shippingInfo.streetAddress || !shippingInfo.region || !shippingInfo.locality || !shippingInfo.phone) {
                            alert("Complete all shipping and delivery fields (Name, Email, Phone, Street Address, Region, Locality).");
                            return;
                          }
                        }
                        if (checkoutStep === 2) {
                          if (!paymentInfo.orangeMoneyTxId) {
                            alert("Please paste your Orange Money SMS Transaction ID (TxID) receipt code to proceed.");
                            return;
                          }
                        }
                        setCheckoutStep((prev) => prev + 1);
                      }}
                      className={`rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer ${
                        theme === "dark" 
                          ? "bg-zinc-100 hover:bg-zinc-200 text-zinc-950 font-bold" 
                          : "bg-slate-900 hover:bg-slate-850 text-white"
                      }`}
                    >
                      Next Step
                    </button>
                  ) : (
                    <button
                      onClick={handlePlaceOrder}
                      className="rounded-xl bg-orange-600 px-6 py-2.5 text-xs font-semibold text-white hover:bg-orange-500 shadow cursor-pointer"
                    >
                      Verify TxID & Submit
                    </button>
                  )}
                </div>
              )}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
