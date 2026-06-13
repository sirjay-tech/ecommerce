import React, { useState } from "react";
import { 
  Package, TrendingUp, AlertTriangle, Layers, Plus, Edit2, Trash2, 
  Sparkles, Check, X, RefreshCw, Loader2, DollarSign, Calendar, Eye,
  Search, Users, CheckCircle, XCircle, Truck, FileText, Phone, ShieldCheck
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Product, Order } from "../types";

interface AdminDashboardProps {
  products: Product[];
  categories: string[];
  onAddCategory: (cat: string) => void;
  orders: Order[];
  onAddProduct: (p: Product) => void;
  onUpdateProduct: (p: Product) => void;
  onDeleteProduct: (id: string) => void;
  onUpdateOrder: (order: Order) => void;
  theme?: "light" | "dark";
}

export default function AdminDashboard({
  products,
  categories,
  onAddCategory,
  orders,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrder,
  theme = "light"
}: AdminDashboardProps) {
  // TAB CONTROLS
  const [adminTab, setAdminTab] = useState<"products" | "orders" | "customers">("products");

  // CUSTOMER DETAIL MODAL STATE
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  
  // CUSTOMER & ORDER SEARCH FILTER
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [orderSearchQuery, setOrderSearchQuery] = useState("");

  // CRUDS status configurations
  const [isCrudOpen, setIsCrudOpen] = useState(false);
  const [crudMode, setCrudMode] = useState<"add" | "edit">("add");
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);

  // Form State Values
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    price: 0,
    category: "Workspace",
    stock: 10,
    imageUrl: "",
    imagePrompt: "", // Input text for Gemini image creator
    supplier_cost_price: 0,
    price_multiplier: 1.5,
    supplier_source_url: ""
  });

  // AI Generation State Managers
  const [isGeneratingImage, setIsGeneratingImage] = useState(false);

  // Deep Thinking Report Section State
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisReport, setAnalysisReport] = useState("");
  const [selectedAnalysisType, setSelectedAnalysisType] = useState<"pricing" | "stock" | "growth">("stock");

  // Deletion confirm modal
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);

  // Stats Counters computations
  const totalProductsCount = products.length;
  const lowStockCount = products.filter((p) => p.stock <= 5).length;
  
  // Sierra Leone custom stats computations
  const pendingOrdersCount = orders.filter((o) => o.paymentStatus === "Pending Verification").length;
  const outForDeliveryCount = orders.filter((o) => o.orderStatus === "Out for Delivery with Rider").length;

  const approvedOrders = orders.filter((o) => o.paymentStatus === "Paid");
  const grossRevenueUSD = approvedOrders.reduce((acc, o) => acc + o.total, 0);
  const grossRevenueSLL = Math.round(grossRevenueUSD * 22500);

  const todayStr = "2026-06-12";
  const todayOrders = approvedOrders.filter((o) => o.createdAt && o.createdAt.startsWith(todayStr));
  const totalRevenueTodayUSD = todayOrders.reduce((acc, o) => acc + o.total, 0);
  const totalRevenueTodaySLL = Math.round(totalRevenueTodayUSD * 22500);

  // MEMOIZED LOYALTY CUSTOMER DIRECTORY
  const customersList = React.useMemo(() => {
    const map: Record<string, {
      id: string;
      name: string;
      email: string;
      phone: string;
      primaryNeighborhood: string;
      orders: Order[];
      lastOrderDate: string;
      cumulativeSpending: number;
    }> = {};

    orders.forEach((o) => {
      const customerKey = o.phone || o.customerEmail || o.userId || "anonymous";
      if (!map[customerKey]) {
        map[customerKey] = {
          id: customerKey,
          name: o.customerName || "Sierra Leone Patron",
          email: o.customerEmail || "",
          phone: o.phone || "No Phone",
          primaryNeighborhood: o.shipping_address?.locality || "Freetown Central",
          orders: [],
          lastOrderDate: o.createdAt || "N/A",
          cumulativeSpending: 0
        };
      }
      map[customerKey].orders.push(o);
      if (o.paymentStatus === "Paid") {
        map[customerKey].cumulativeSpending += o.total;
      }
    });

    return Object.values(map).filter((c) => {
      const q = customerSearchQuery.toLowerCase();
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q)
      );
    });
  }, [orders, customerSearchQuery]);

  const selectedCustomer = selectedCustomerId ? customersList.find(c => c.id === selectedCustomerId) : null;

  // Stock fast increment-decrement adjustment
  const handleStockAdjust = (product: Product, amount: number) => {
    const updatedStock = Math.max(0, product.stock + amount);
    onUpdateProduct({
      ...product,
      stock: updatedStock
    });
  };

  // Trigger Gemini AI Image Creator
  const generateAiImage = async () => {
    if (!formData.imagePrompt.trim()) {
      alert("Please provide an image prompt description for the model.");
      return;
    }

    setIsGeneratingImage(true);
    try {
      const response = await fetch("/api/gemini/generate-image", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          prompt: formData.imagePrompt,
          aspectRatio: "1:1"
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to create base64 image representation with Gemini API.");
      }

      const data = await response.json();
      if (data.imageUrl) {
        setFormData((prev) => ({ ...prev, imageUrl: data.imageUrl }));
      } else {
        alert("Image was not returned successfully. Verify your API Credentials.");
      }
    } catch (error: any) {
      console.error("Image prompt call failing:", error);
      alert(`AI Image generation failed: ${error.message || "Error reaching server route."}`);
    } finally {
      setIsGeneratingImage(false);
    }
  };

  // Trigger Gemini Pro Deep Thinking Analyser
  const runDeepInventoryAnalysis = async (type: "pricing" | "stock" | "growth") => {
    setSelectedAnalysisType(type);
    setIsAnalyzing(true);
    setAnalysisReport("");

    try {
      const response = await fetch("/api/gemini/analyze", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          inventory: products,
          queryType: type
        })
      });

      if (!response.ok) {
        throw new Error("Analysis failed: Gemini AI could not compile report.");
      }

      const data = await response.json();
      setAnalysisReport(data.text || "Report generated is empty.");
    } catch (error: any) {
      console.error("Deep reasoning failure:", error);
      setAnalysisReport(`### Analysis Error\n\nFailed to compile the deep structural reasoning study. Could not reach server optimization nodes.\n\n**Cause**: ${error.message || "No secret key found."}`);
    } finally {
      setIsAnalyzing(false);
    }
  };

  // Submit active CRUD form
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.name || formData.price <= 0 || formData.stock < 0) {
      alert("Please enter valid name, postive price, and stock levels.");
      return;
    }

    // Default stock image fallback
    const defaultImg = "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&q=80&w=800";
    
    if (crudMode === "add") {
      const newP: Product = {
        id: `prod-${Date.now()}`,
        name: formData.name,
        description: formData.description || "A clean, minimalist workspace addition styled with structural finishes.",
        price: Number(formData.price),
        category: formData.category,
        stock: Number(formData.stock),
        imageUrl: formData.imageUrl || defaultImg,
        popularity: Math.floor(Math.random() * 40) + 60, // Default popularity multiplier
        createdAt: new Date().toISOString(),
        supplier_cost_price: Number(formData.supplier_cost_price) || 0,
        supplier_source_url: formData.supplier_source_url || ""
      };
      onAddProduct(newP);
    } else {
      if (editingProduct) {
        const updatedP: Product = {
          ...editingProduct,
          name: formData.name,
          description: formData.description,
          price: Number(formData.price),
          category: formData.category,
          stock: Number(formData.stock),
          imageUrl: formData.imageUrl || defaultImg,
          supplier_cost_price: Number(formData.supplier_cost_price) || 0,
          supplier_source_url: formData.supplier_source_url || ""
        };
        onUpdateProduct(updatedP);
      }
    }

    // Reset fields
    setIsCrudOpen(false);
    setFormData({
      name: "",
      description: "",
      price: 0,
      category: "Workspace",
      stock: 10,
      imageUrl: "",
      imagePrompt: "",
      supplier_cost_price: 0,
      price_multiplier: 1.5,
      supplier_source_url: ""
    });
    setEditingProduct(null);
  };

  const openAddForm = () => {
    setCrudMode("add");
    setFormData({
      name: "",
      description: "",
      price: 0,
      category: "Workspace",
      stock: 10,
      imageUrl: "",
      imagePrompt: "",
      supplier_cost_price: 0,
      price_multiplier: 1.5,
      supplier_source_url: ""
    });
    setEditingProduct(null);
    setIsCrudOpen(true);
  };

  const openEditForm = (p: Product) => {
    setCrudMode("edit");
    setEditingProduct(p);
    
    const cost = p.supplier_cost_price || 0;
    const mult = cost > 0 ? Number((p.price / cost).toFixed(2)) : 1.5;

    setFormData({
      name: p.name,
      description: p.description,
      price: p.price,
      category: p.category,
      stock: p.stock,
      imageUrl: p.imageUrl,
      imagePrompt: "",
      supplier_cost_price: cost,
      price_multiplier: mult,
      supplier_source_url: p.supplier_source_url || ""
    });
    setIsCrudOpen(true);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 py-8 pointer-events-auto">
      {/* Bento-Style Stats Cards Panel */}
      <h2 className={`font-sans font-medium text-base mb-6 ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Sierra Leone Merchant Operations Dashboard</h2>
      
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4 mb-8">
        {/* Gross Revenue Card */}
        <div className={`rounded-3xl border p-5 shadow-sm hover:shadow-md duration-300 transition-all ${
          theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/60 bg-white/45 backdrop-blur-md"
        }`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Verified Gross Revenue</span>
            <DollarSign className="h-5 w-5 text-[#FF6600]" />
          </div>
          <p className={`font-mono text-xl font-bold mt-2 ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>
            Le {grossRevenueSLL.toLocaleString()}
          </p>
          <span className={`font-sans text-[10px] block mt-1 font-semibold ${theme === "dark" ? "text-zinc-500" : "text-emerald-600"}`}>
            Equivalent to ${grossRevenueUSD.toLocaleString()} USD
          </span>
        </div>

        {/* Unified Catalog Entities */}
        <div className={`rounded-3xl border p-5 shadow-sm hover:shadow-md duration-300 transition-all ${
          theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/60 bg-white/45 backdrop-blur-md"
        }`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Catalog Entities</span>
            <Package className="h-5 w-5 text-indigo-500" />
          </div>
          <p className={`font-mono text-xl font-bold mt-2 ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>
            {totalProductsCount} Products
          </p>
          <span className={`font-sans text-[10px] block mt-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>
            Active Sierra Leone listings
          </span>
        </div>

        {/* Today's Revenue */}
        <div className={`rounded-3xl border p-5 shadow-sm hover:shadow-md duration-300 transition-all ${
          theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/60 bg-white/45 backdrop-blur-md"
        }`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Today's verified Revenue</span>
            <Calendar className="h-5 w-5 text-emerald-500" />
          </div>
          <p className={`font-mono text-xl font-bold mt-2 ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>
            Le {totalRevenueTodaySLL.toLocaleString()}
          </p>
          <span className={`font-sans text-[10px] block mt-1 font-semibold ${theme === "dark" ? "text-zinc-500" : "text-emerald-600"}`}>
            From ${totalRevenueTodayUSD.toLocaleString()} today
          </span>
        </div>

        {/* Out For Delivery queue */}
        <div className={`rounded-3xl border p-5 shadow-sm hover:shadow-md duration-300 transition-all ${
          theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/60 bg-white/45 backdrop-blur-md"
        }`}>
          <div className="flex items-center justify-between">
            <span className={`text-xs font-semibold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Out for Delivery</span>
            <Truck className="h-5 w-5 text-sky-500" />
          </div>
          <p className={`font-mono text-xl font-bold mt-2 ${theme === "dark" ? "text-zinc-100" : "text-slate-800"}`}>
            {outForDeliveryCount} Shipments
          </p>
          <span className={`font-sans text-[10px] block mt-1 ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>
            In active dispatch loop
          </span>
        </div>
      </div>

      {/* COGNITIVE REASONING / AI REPORT COMPONENT */}
      <div className="rounded-3xl border border-white/60 bg-white/40 backdrop-blur-md p-6 mb-10 shadow-lg">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-indigo-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-indigo-500"></span>
              </span>
              <h3 className="font-sans font-medium text-sm text-slate-900">Gemini 3.1 Pro Intelligence Audit</h3>
            </div>
            <p className="text-xs text-slate-500 font-sans mt-0.5">Invoke high cognitive reasoning constraints to audit prices, restock risk, or growth vectors.</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {(["stock", "pricing", "growth"] as const).map((type) => (
              <button
                key={type}
                onClick={() => runDeepInventoryAnalysis(type)}
                disabled={isAnalyzing}
                className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold uppercase tracking-wider transition cursor-pointer ${
                  selectedAnalysisType === type && analysisReport
                    ? "bg-indigo-600 text-white border-indigo-600"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                {type === "stock" ? "Replenish Audit" : type === "pricing" ? "Dynamic Pricing" : "Growth Audit"}
              </button>
            ))}
          </div>
        </div>

        {/* Loading Skeleton */}
        {isAnalyzing && (
          <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 animate-pulse">
            <div className="h-4 bg-slate-200 rounded w-1/4" />
            <div className="h-3 bg-slate-200 rounded w-full" />
            <div className="h-3 bg-slate-200 rounded w-5/6" />
            <div className="h-3 bg-slate-200 rounded w-2/3" />
            <div className="flex items-center gap-2 text-indigo-600 font-sans text-xs pt-2">
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Engaging High Thinking Limits (Computing mathematical structures and market matrix)...</span>
            </div>
          </div>
        )}

        {/* Display Analysis Output */}
        {!isAnalyzing && analysisReport && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-xl border border-slate-200 bg-white p-5 overflow-x-auto max-h-[350px] shadow-sm font-sans"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
              <span className="text-[10px] uppercase font-bold text-indigo-600 font-mono flex items-center gap-1">
                <Sparkles className="h-3.5 w-3.5" /> Reasoning Complete
              </span>
              <button
                onClick={() => setAnalysisReport("")}
                className="text-slate-400 hover:text-slate-600 text-[10px] uppercase tracking-wider font-semibold"
              >
                Dismiss
              </button>
            </div>
            <div className="text-xs text-slate-650 space-y-3 leading-relaxed whitespace-pre-line">
              {analysisReport}
            </div>
          </motion.div>
        )}
      </div>

      {/* TAB NAVIGATION SELECTORS */}
      <div className="flex border-b border-zinc-700/10 mb-6 gap-1 overflow-x-auto">
        <button
          onClick={() => setAdminTab("products")}
          className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            adminTab === "products"
              ? "border-[#FF6600] text-[#FF6600] font-bold"
              : theme === "dark" ? "border-transparent text-zinc-500 hover:text-zinc-300" : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          📦 Product Inventory Listing ({totalProductsCount})
        </button>
        <button
          onClick={() => setAdminTab("orders")}
          className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            adminTab === "orders"
              ? "border-[#FF6600] text-[#FF6600] font-bold"
              : theme === "dark" ? "border-transparent text-zinc-500 hover:text-zinc-300" : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          📋 Orange Money Order Review ({orders.length})
        </button>
        <button
          onClick={() => setAdminTab("customers")}
          className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider border-b-2 transition-all cursor-pointer whitespace-nowrap ${
            adminTab === "customers"
              ? "border-[#FF6600] text-[#FF6600] font-bold"
              : theme === "dark" ? "border-transparent text-zinc-500 hover:text-zinc-300" : "border-transparent text-slate-400 hover:text-slate-600"
          }`}
        >
          👥 Customer loyalty directory ({customersList.length})
        </button>
      </div>

      {/* VIEW PANEL 1: PRODUCTS INVENTORY LEDGER */}
      {adminTab === "products" && (
        <div className={`rounded-3xl border shadow-lg overflow-hidden transition-colors ${
          theme === "dark" ? "border-zinc-800 bg-zinc-900/40" : "border-white/60 bg-white/40 backdrop-blur-md"
        }`}>
          {/* Actions header */}
          <div className={`flex items-center justify-between border-b p-5 ${
            theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/30 bg-white/20"
          }`}>
            <div className="flex items-center gap-2">
              <Layers className="h-5 w-5 text-indigo-600" />
              <h3 className={`font-sans font-medium text-sm ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Unified Warehouse Ledger</h3>
            </div>
            <button
              onClick={openAddForm}
              className="flex items-center gap-1.5 rounded-2xl bg-slate-900 text-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider hover:bg-slate-800 hover:shadow-lg transition-all cursor-pointer border border-slate-800 shadow-md"
            >
              <Plus className="h-3.5 w-3.5" /> Add Product
            </button>
          </div>

          {/* Ledger Table */}
          <div className="overflow-x-auto animate-fadeIn">
            <table className="min-w-full divide-y divide-zinc-700/10">
              <thead className={theme === "dark" ? "bg-zinc-900/70" : "bg-slate-50"}>
                <tr>
                  <th className={`px-6 py-4.5 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Product Info</th>
                  <th className={`px-6 py-4.5 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Category</th>
                  <th className={`px-6 py-4.5 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Price</th>
                  <th className={`px-6 py-4.5 text-center text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Live Stock</th>
                  <th className={`px-6 py-4.5 text-right text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Actions</th>
                </tr>
              </thead>
              <tbody className={`divide-y ${theme === "dark" ? "divide-zinc-800 bg-zinc-950/25" : "divide-slate-150 bg-white"}`}>
                {products.map((p) => {
                  const isLowStock = p.stock > 0 && p.stock < 5;
                  const isOutOfStock = p.stock === 0;

                  return (
                    <tr key={p.id} className={`transition-colors ${theme === "dark" ? "hover:bg-zinc-800/20" : "hover:bg-slate-50/60"}`}>
                      {/* Item block detail */}
                      <td className="whitespace-nowrap px-6 py-4">
                        <div className="flex items-center gap-3">
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            className={`h-10 w-10 rounded-lg object-cover ${theme === "dark" ? "bg-zinc-900 border-zinc-800" : "bg-slate-100 border border-slate-150"}`}
                          />
                          <div>
                            <p className={`font-sans font-medium text-xs ${theme === "dark" ? "text-zinc-200" : "text-slate-900"}`}>{p.name}</p>
                            <p className="font-mono text-[9px] text-slate-400">{p.id}</p>
                          </div>
                        </div>
                      </td>

                      <td className={`whitespace-nowrap px-6 py-4 text-xs font-medium ${theme === "dark" ? "text-zinc-400" : "text-slate-600"}`}>
                        {p.category}
                      </td>

                      <td className={`whitespace-nowrap px-6 py-4 font-mono text-xs font-semibold ${theme === "dark" ? "text-zinc-300" : "text-slate-800"}`}>
                        ${p.price.toFixed(2)}
                      </td>

                      {/* Stock tracker dynamic column */}
                      <td className="whitespace-nowrap px-6 py-4 text-center">
                        <div className="inline-flex flex-col items-center">
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleStockAdjust(p, -1)}
                              className={`rounded p-1 cursor-pointer border ${theme === "dark" ? "border-zinc-700 hover:bg-zinc-800 text-zinc-300" : "hover:bg-slate-200 text-slate-500 border-slate-200"}`}
                              title="Decrease Stock"
                            >
                              <span className="text-xs font-extrabold">-</span>
                            </button>
                            
                            <span className={`font-mono text-xs font-bold w-8 ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>{p.stock}</span>
                            
                            <button
                              onClick={() => handleStockAdjust(p, 1)}
                              className={`rounded p-1 cursor-pointer border ${theme === "dark" ? "border-zinc-700 hover:bg-zinc-800 text-zinc-300" : "hover:bg-slate-200 text-slate-500 border-slate-200"}`}
                              title="Increase Stock"
                            >
                              <span className="text-xs font-extrabold">+</span>
                            </button>
                          </div>

                          {/* Low stock badges */}
                          {isOutOfStock ? (
                            <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider border shadow-sm ${
                              theme === "dark" 
                                ? "bg-red-500/15 text-red-400 border-red-500/25" 
                                : "bg-red-50 text-red-650 border-red-100"
                            }`}>
                              Out of Stock
                            </span>
                          ) : isLowStock ? (
                            <span className={`mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider border shadow-sm ${
                              theme === "dark" 
                                ? "bg-amber-500/15 text-amber-400 border-amber-500/25" 
                                : "bg-amber-50 text-amber-600 border-amber-200"
                            }`}>
                              Low Stock
                            </span>
                          ) : null}
                        </div>
                      </td>

                      {/* Options buttons */}
                      <td className="whitespace-nowrap px-6 py-4 text-right text-xs">
                        <div className="flex items-center justify-end gap-2.5">
                          <button
                            onClick={() => openEditForm(p)}
                            className="text-slate-400 hover:text-slate-805 p-1 cursor-pointer"
                            title="Edit Product"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setDeletingProductId(p.id)}
                            className="text-slate-300 hover:text-red-500 p-1 cursor-pointer"
                            title="Delete Product"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* VIEW PANEL 2: ORANGE MONEY VERIFICATION & STATUS MANAGEMENT */}
      {adminTab === "orders" && (
        <div className="space-y-4 animate-fadeIn">
          {/* Search filters bar */}
          <div className="flex items-center gap-2 p-1">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={orderSearchQuery}
                onChange={(e) => setOrderSearchQuery(e.target.value)}
                placeholder="Search orders by Phone, Order ID, customer, or Orange Money TxID..."
                className={`w-full text-xs rounded-xl pl-10 pr-4 py-2.5 border outline-none focus:ring-1 ${
                  theme === "dark" 
                    ? "border-zinc-800 bg-zinc-900 text-zinc-100 focus:border-orange-500 focus:ring-[#FF6600]" 
                    : "border-slate-200 bg-white text-slate-800 focus:border-[#FF6600] focus:ring-[#FF6600]"
                }`}
              />
            </div>
            {orderSearchQuery && (
              <button 
                onClick={() => setOrderSearchQuery("")}
                className="text-xs text-slate-400 font-semibold px-2 hover:text-slate-650"
              >
                Clear
              </button>
            )}
          </div>

          <div className={`rounded-3xl border shadow-lg overflow-hidden ${
            theme === "dark" ? "border-zinc-800 bg-zinc-900/40" : "border-white/60 bg-white/40 backdrop-blur-md"
          }`}>
            <div className={`border-b p-5 flex items-center justify-between ${
              theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/30 bg-white/20"
            }`}>
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-[#FF6600]" />
                <h3 className={`font-sans font-medium text-sm ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Orange Money Audit Register</h3>
              </div>
              <span className={`text-[10px] uppercase font-mono px-3 py-1 bg-orange-500/10 text-[#FF6600] border border-orange-500/20 rounded-full font-bold`}>
                SLL / USD Active Rate (22,500 LLE)
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-700/10">
                <thead className={theme === "dark" ? "bg-zinc-900/70" : "bg-slate-50"}>
                  <tr>
                    <th className={`px-4 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Order Ref / Date</th>
                    <th className={`px-4 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Customer Contacts</th>
                    <th className={`px-4 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Neighborhood</th>
                    <th className={`px-4 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Total (Leones)</th>
                    <th className={`px-4 py-4 text-center text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Orange Money Ref</th>
                    <th className={`px-4 py-4 text-center text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Verification status</th>
                    <th className={`px-4 py-4 text-right text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Fulfillment pipeline</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${theme === "dark" ? "divide-zinc-800 bg-zinc-950/25" : "divide-slate-150 bg-white"}`}>
                  {orders
                    .filter((o) => {
                      const q = orderSearchQuery.toLowerCase();
                      return (
                        o.id.toLowerCase().includes(q) ||
                        (o.phone && o.phone.toLowerCase().includes(q)) ||
                        (o.customerName && o.customerName.toLowerCase().includes(q)) ||
                        (o.orangeMoneyTxId && o.orangeMoneyTxId.toLowerCase().includes(q))
                      );
                    })
                    .map((o) => {
                      const totalSLL = Math.round(o.total * 22500);
                      const isPendingPay = o.paymentStatus === "Pending Verification";
                      const isApprovedPay = o.paymentStatus === "Paid";
                      const isRejectedPay = o.paymentStatus === "Rejected";

                      return (
                        <tr key={o.id} className={`transition-colors text-xs ${theme === "dark" ? "hover:bg-zinc-800/25" : "hover:bg-slate-50/50"}`}>
                          {/* Order Ref & Created Date */}
                          <td className="px-4 py-3.5 space-y-0.5">
                            <span className={`font-mono font-bold block ${theme === "dark" ? "text-zinc-200" : "text-slate-850"}`}>{o.id}</span>
                            <span className={`text-[10px] block ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>
                              {o.createdAt ? o.createdAt.replace("T", " ").substring(0, 16) : "Legacy Order"}
                            </span>
                          </td>

                          {/* Customer info */}
                          <td className="px-4 py-3.5">
                            <div className="font-sans font-medium text-slate-800 text-xs shadow-none">
                              <span className={`block font-semibold ${theme === "dark" ? "text-zinc-200" : "text-slate-850"}`}>{o.customerName || "Patron guest"}</span>
                              <span className="font-mono text-[10.5px] text-[#FF6600] tracking-tight block">{o.phone || "No Mobile"}</span>
                            </div>
                          </td>

                          {/* Locality */}
                          <td className={`px-4 py-3.5 ${theme === "dark" ? "text-zinc-400" : "text-slate-650"}`}>
                            {o.shipping_address ? (
                              <div>
                                <span className="font-bold text-[10.5px] block">{o.shipping_address.locality}</span>
                                <span className="text-[10px] block opacity-85">{o.shipping_address.streetAddress}</span>
                              </div>
                            ) : (
                              <span className="opacity-40">Digital Delivery</span>
                            )}
                          </td>

                          {/* Amount Leones */}
                          <td className="px-4 py-3.5 font-mono">
                            <div className="flex flex-col">
                              <span className="font-bold text-[#FF6600]">Le {totalSLL.toLocaleString()}</span>
                              <span className={`text-[9.5px] ${theme === "dark" ? "text-zinc-500" : "text-slate-400"}`}>(${o.total.toFixed(2)} USD)</span>
                            </div>
                          </td>

                          {/* Orange Money TxID */}
                          <td className="px-4 py-3.5 text-center">
                            {o.orangeMoneyTxId ? (
                              <span className={`rounded-lg font-mono text-[10.5px] font-extrabold px-2 py-1 select-all border ${
                                theme === "dark" 
                                  ? "bg-zinc-800 text-zinc-100 border-zinc-700" 
                                  : "bg-orange-50 text-[#FF6600] border-orange-200"
                              }`}>
                                {o.orangeMoneyTxId}
                              </span>
                            ) : (
                              <span className="text-zinc-400 text-[10px] font-sans">USSD Not Set</span>
                            )}
                          </td>

                          {/* Payment Actions and States */}
                          <td className="px-4 py-3.5">
                            <div className="flex flex-col items-center gap-1.5">
                              {isPendingPay && (
                                <div className="space-y-1.5">
                                  <div className="flex items-center gap-1 text-[10.5px] font-semibold text-amber-500 animate-pulse justify-center">
                                    <span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />
                                    <span>Pending USSD Check</span>
                                  </div>
                                  <div className="flex gap-1 justify-center">
                                    <button
                                      onClick={() => {
                                        const approved = {
                                          ...o,
                                          paymentStatus: "Paid" as const,
                                          orderStatus: "Processing/Packaging" as const
                                        };
                                        onUpdateOrder(approved);
                                      }}
                                      className="rounded bg-emerald-600 text-white px-2 py-0.5 text-[10px] font-bold hover:bg-emerald-500 shadow-sm transition-all cursor-pointer"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => {
                                        const rejected = {
                                          ...o,
                                          paymentStatus: "Rejected" as const,
                                          orderStatus: "Cancelled" as const,
                                          status: "cancelled" as const
                                        };
                                        onUpdateOrder(rejected);
                                      }}
                                      className="rounded bg-red-650 text-white px-2 py-0.5 text-[10px] font-bold hover:bg-red-500 shadow-sm transition-all cursor-pointer"
                                    >
                                      Reject
                                    </button>
                                  </div>
                                </div>
                              )}

                              {isApprovedPay && (
                                <div className="flex items-center gap-1.5 text-emerald-600 font-bold font-sans">
                                  <CheckCircle className="h-4 w-4 shrink-0" />
                                  <span>TxID Approved</span>
                                </div>
                              )}

                              {isRejectedPay && (
                                <div className="flex items-center gap-1.5 text-red-650 font-bold font-sans">
                                  <XCircle className="h-4 w-4 shrink-0" />
                                  <span>Rejected / Blocked</span>
                                </div>
                              )}
                            </div>
                          </td>

                          {/* Fulfillment status dropdown pipeline */}
                          <td className="px-4 py-3.5 text-right">
                            <select
                              value={o.orderStatus || "Pending Payment Review"}
                              onChange={(e) => {
                                const val = e.target.value as any;
                                const updated = { ...o, orderStatus: val, status: (val === "Cancelled" ? "cancelled" : "processing") as any };
                                onUpdateOrder(updated);
                              }}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-medium outline-none focus:ring-1 ${
                                theme === "dark" 
                                  ? "border-zinc-700 bg-zinc-800 text-zinc-100 focus:ring-[#FF6600]" 
                                  : "border-slate-250 bg-white text-slate-800 focus:ring-[#FF6600]"
                              }`}
                            >
                              <option value="Pending Payment Review">Pending Payment Review</option>
                              <option value="Processing/Packaging">Processing/Packaging</option>
                              <option value="Out for Delivery with Rider">Out for Delivery with Rider</option>
                              <option value="Delivered">Delivered</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                          </td>
                        </tr>
                      );
                    })}
                  {orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="text-center py-8 text-slate-400">
                        No purchase transactions recorded on this backend ledger.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW PANEL 3: USER CUSTOMERS DIRECTORY */}
      {adminTab === "customers" && (
        <div className="space-y-4 animate-fadeIn">
          {/* Customers database search filter header bar */}
          <div className="flex items-center justify-between gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                placeholder="Search database directory by customer name, email address, or mobile line..."
                className={`w-full text-xs rounded-xl pl-10 pr-4 py-2.5 border outline-none focus:ring-1 ${
                  theme === "dark" 
                    ? "border-zinc-800 bg-zinc-900 text-zinc-100 focus:border-emerald-500 focus:ring-emerald-500" 
                    : "border-slate-200 bg-white text-slate-800 focus:border-emerald-500 focus:ring-emerald-500"
                }`}
              />
            </div>
            {customerSearchQuery && (
              <button 
                onClick={() => setCustomerSearchQuery("")}
                className="text-xs text-slate-400 font-semibold px-2 hover:text-slate-650"
              >
                Reset Search
              </button>
            )}
          </div>

          <div className={`rounded-3xl border shadow-lg overflow-hidden ${
            theme === "dark" ? "border-zinc-800 bg-zinc-900/40" : "border-white/60 bg-white/40 backdrop-blur-md"
          }`}>
            <div className={`border-b p-5 flex items-center justify-between ${
              theme === "dark" ? "border-zinc-800 bg-zinc-900/60" : "border-white/30 bg-white/20"
            }`}>
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-emerald-500" />
                <h3 className={`font-sans font-medium text-sm ${theme === "dark" ? "text-zinc-200" : "text-slate-800"}`}>Sierra Leone Patron Directory</h3>
              </div>
              <span className={`text-[10px] uppercase font-mono px-3 py-1 bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 rounded-full font-bold`}>
                Freetown Loyalty Network
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-zinc-700/10">
                <thead className={theme === "dark" ? "bg-zinc-900/70" : "bg-slate-50"}>
                  <tr>
                    <th className={`px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Customer Name</th>
                    <th className={`px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Phone Connection</th>
                    <th className={`px-6 py-4 text-left text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Primary Locality</th>
                    <th className={`px-6 py-4 text-center text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Total orders</th>
                    <th className={`px-6 py-4 text-right text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Cumulative Spent</th>
                    <th className={`px-6 py-4 text-right text-[10px] font-bold uppercase tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-400"}`}>Action</th>
                  </tr>
                </thead>
                <tbody className={`divide-y ${theme === "dark" ? "divide-zinc-800 bg-zinc-950/25" : "divide-slate-150 bg-white"}`}>
                  {customersList.map((c) => {
                    const cumulativeSpendingSLL = Math.round(c.cumulativeSpending * 22500);

                    return (
                      <tr key={c.id} className={`transition-colors text-xs ${theme === "dark" ? "hover:bg-zinc-800/25" : "hover:bg-slate-50/50"}`}>
                        <td className="px-6 py-4">
                          <div>
                            <span className={`font-semibold block ${theme === "dark" ? "text-zinc-200" : "text-slate-850"}`}>{c.name}</span>
                            <span className="text-[10.5px] text-slate-400 block">{c.email || "No Email Provided"}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 font-mono font-medium text-indigo-500">
                          {c.phone}
                        </td>
                        <td className={`px-6 py-4 font-bold ${theme === "dark" ? "text-zinc-300" : "text-slate-700"}`}>
                          {c.primaryNeighborhood}
                        </td>
                        <td className="px-6 py-4 text-center font-mono font-bold">
                          {c.orders.length}
                        </td>
                        <td className="px-6 py-4 text-right font-mono text-emerald-600 font-extrabold text-xs">
                          Le {cumulativeSpendingSLL.toLocaleString()}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => setSelectedCustomerId(c.id)}
                            className="rounded-xl border border-[#FF6600]/30 text-[#FF6600] px-3.5 py-1.5 font-sans font-semibold text-[10px] uppercase tracking-wider hover:bg-[#FF6600]/10 transition-all cursor-pointer"
                          >
                            View history
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {customersList.length === 0 && (
                    <tr>
                      <td colSpan={6} className="text-center py-8 text-zinc-400">
                        No customer registrations located in the directory register.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* DYNAMIC CRUD MODAL WITH GEMINI ARTWORK PROMPT GENERATION */}
      <AnimatePresence>
        {isCrudOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="absolute inset-0" onClick={() => setIsCrudOpen(false)} />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="flex items-center justify-between bg-slate-900 text-white p-4">
                <h3 className="font-sans font-medium text-sm">
                  {crudMode === "add" ? "Create New Warehouse Asset" : `Modify Entity Details`}
                </h3>
                <button
                  onClick={() => setIsCrudOpen(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-805 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Form elements Scroll body */}
              <form onSubmit={handleFormSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Product Name</label>
                    <input
                      type="text"
                      required
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                      placeholder="e.g. Aligned Leather Deskpad"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800"
                    />
                  </div>
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10px] uppercase text-slate-400 font-bold block">Category</label>
                      <button
                        type="button"
                        onClick={() => {
                          const name = prompt("Enter new category name:");
                          if (name && name.trim()) {
                            onAddCategory(name.trim());
                            setFormData(prev => ({ ...prev, category: name.trim() }));
                          }
                        }}
                        className="text-[10px] uppercase text-indigo-600 font-bold cursor-pointer hover:underline"
                      >
                        + Add Custom
                      </button>
                    </div>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800 bg-white"
                    >
                      {categories.map((cat) => (
                        <option key={cat} value={cat}>{cat}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    placeholder="Provide elegant product specifications..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800 resize-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] uppercase text-indigo-500 font-bold block mb-1">Supplier Cost Price ($)</label>
                    <input
                      type="number"
                      step="0.01"
                      value={formData.supplier_cost_price || ""}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const computed = Number((val * formData.price_multiplier).toFixed(2));
                        setFormData({
                          ...formData,
                          supplier_cost_price: val,
                          price: computed
                        });
                      }}
                      placeholder="80.00"
                      className="w-full rounded-xl border border-indigo-100 bg-indigo-50/10 px-3.5 py-2 text-xs outline-none focus:border-indigo-400"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase text-indigo-500 font-bold block mb-1">Price Multiplier (x)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={formData.price_multiplier || ""}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        const computed = Number((formData.supplier_cost_price * val).toFixed(2));
                        setFormData({
                          ...formData,
                          price_multiplier: val,
                          price: computed
                        });
                      }}
                      placeholder="1.5"
                      className="w-full rounded-xl border border-indigo-100 bg-indigo-50/10 px-3.5 py-2 text-xs outline-none focus:border-indigo-400"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Base Price ($) (Suggested)</label>
                    <input
                      type="number"
                      step="0.01"
                      required
                      value={formData.price || ""}
                      onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                      placeholder="120.00"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Initial Stock Ledger</label>
                    <input
                      type="number"
                      required
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: Number(e.target.value) })}
                      placeholder="15"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Supplier Source URL (Registry Path)</label>
                  <input
                    type="url"
                    value={formData.supplier_source_url || ""}
                    onChange={(e) => setFormData({ ...formData, supplier_source_url: e.target.value })}
                    placeholder="https://example-supplier.com/item/1829"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800"
                  />
                </div>

                {/* AI PICTURE GENERATOR INTEGRATION WITH PROMPT */}
                <div className="rounded-xl border border-indigo-150 bg-indigo-50/40 p-3.5">
                  <span className="text-[9px] uppercase tracking-wider font-bold text-indigo-600 block mb-1">
                    🎨 Gemini 3.1 Flash Image Engine
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={formData.imagePrompt}
                      onChange={(e) => setFormData({ ...formData, imagePrompt: e.target.value })}
                      placeholder="Describe photo: Minimal marble sculpture clock..."
                      className="flex-1 rounded-xl bg-white border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-indigo-650"
                    />
                    <button
                      type="button"
                      disabled={isGeneratingImage}
                      onClick={generateAiImage}
                      className="rounded-xl bg-indigo-600 text-white px-3 py-2 text-xs font-semibold hover:bg-indigo-500 disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      {isGeneratingImage ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="h-3.5 w-3.5 text-indigo-200" />
                      )}
                      Envision
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1">Conceives premium white-studio lighting ecommerce photos in real-time.</p>
                </div>

                {/* IMAGE PREVIEW AND SOURCE INPUT */}
                <div>
                  <label className="text-[10px] uppercase text-slate-400 font-bold block mb-1">Product Photo URL</label>
                  <div className="flex gap-4">
                    <input
                      type="text"
                      value={formData.imageUrl}
                      onChange={(e) => setFormData({ ...formData, imageUrl: e.target.value })}
                      placeholder="Enter HTTP picture URL, or use prompt above..."
                      className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2 text-xs outline-none focus:border-slate-800"
                    />
                    {formData.imageUrl && (
                      <img
                        src={formData.imageUrl}
                        alt="Aesthetic preview"
                        className="h-9 w-9 rounded object-cover border border-slate-200 bg-slate-50"
                      />
                    )}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-4 flex justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => setIsCrudOpen(false)}
                    className="rounded-xl border border-slate-250 px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
                  >
                    {crudMode === "add" ? "Save New Asset" : "Commit Edits"}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* REACTION TO DELETIONS DIRECT CONFIRMATION */}
      <AnimatePresence>
        {deletingProductId && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl space-y-4"
            >
              <h4 className="font-sans font-semibold text-slate-900 text-sm">Remove Product Entry?</h4>
              <p className="text-xs text-slate-500 leading-relaxed">This action cannot be undone. All active storefront listings for this product will lose connection.</p>
              
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={() => setDeletingProductId(null)}
                  className="rounded-xl border border-slate-250 px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={() => {
                    onDeleteProduct(deletingProductId);
                    setDeletingProductId(null);
                  }}
                  className="rounded-xl bg-red-650 text-white px-4 py-2 text-xs font-semibold hover:bg-red-500 cursor-pointer animate-pulse"
                >
                  Confirm Delete
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* CUSTOMER DETAIL MODAL / DRAWER */}
      <AnimatePresence>
        {selectedCustomer && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
            <div className="absolute inset-0" onClick={() => setSelectedCustomerId(null)} />

            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className={`relative w-full max-w-2xl overflow-hidden rounded-3xl shadow-2xl flex flex-col max-h-[85vh] border ${
                theme === "dark" ? "border-zinc-800 bg-zinc-900 text-zinc-200" : "border-slate-100 bg-white text-slate-800"
              }`}
            >
              {/* Header */}
              <div className={`p-5 flex items-center justify-between border-b ${
                theme === "dark" ? "bg-zinc-950/60 border-zinc-800" : "bg-slate-50 border-slate-100"
              }`}>
                <div>
                  <h3 className={`font-sans font-bold text-sm ${theme === "dark" ? "text-zinc-100" : "text-slate-900"}`}>
                    Patron Profile: {selectedCustomer.name}
                  </h3>
                  <p className="font-mono text-[10.5px] text-[#FF6600] mt-0.5">{selectedCustomer.phone}</p>
                </div>
                <button
                  onClick={() => setSelectedCustomerId(null)}
                  className={`rounded-full p-2 border transition-colors ${
                    theme === "dark" ? "border-zinc-700 hover:bg-zinc-800 text-zinc-400 hover:text-zinc-100" : "border-slate-200 hover:bg-slate-100 text-slate-400 hover:text-slate-700"
                  }`}
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="p-6 overflow-y-auto space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className={`rounded-2xl p-4 border ${
                    theme === "dark" ? "bg-zinc-950/40 border-zinc-800" : "bg-slate-50 border-slate-100"
                  }`}>
                    <span className="text-[9.5px] uppercase font-bold text-slate-400 block mb-1">Primary Locality</span>
                    <span className="font-bold text-xs block">{selectedCustomer.primaryNeighborhood}</span>
                  </div>
                  <div className={`rounded-2xl p-4 border ${
                    theme === "dark" ? "bg-zinc-950/40 border-zinc-800" : "bg-slate-50 border-slate-100"
                  }`}>
                    <span className="text-[9.5px] uppercase font-bold text-slate-400 block mb-1">Total Placed Orders</span>
                    <span className="font-mono font-bold text-xs block">{selectedCustomer.orders.length}</span>
                  </div>
                  <div className={`rounded-2xl p-4 border ${
                    theme === "dark" ? "bg-zinc-950/40 border-zinc-800" : "bg-slate-50 border-slate-100"
                  }`}>
                    <span className="text-[9.5px] uppercase font-bold text-slate-400 block mb-1">Cumulative verified Spend</span>
                    <span className="font-mono font-extrabold text-emerald-600 text-xs block">Le {Math.round(selectedCustomer.cumulativeSpending * 22500).toLocaleString()}</span>
                  </div>
                </div>

                <div className="space-y-3">
                  <h4 className={`text-[10.5px] uppercase font-extrabold tracking-wider ${theme === "dark" ? "text-zinc-400" : "text-slate-500"}`}>
                    Historical Purchase Ledger
                  </h4>
                  <div className="space-y-3">
                    {selectedCustomer.orders.map((o) => {
                      return (
                        <div key={o.id} className={`rounded-2xl p-4 border flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                          theme === "dark" ? "border-zinc-805 bg-zinc-950/20" : "border-slate-100 bg-white"
                        }`}>
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-xs text-[#FF6600]">{o.id}</span>
                              <span className="text-[10px] text-slate-400">({o.createdAt ? o.createdAt.split("T")[0] : "Legacy"})</span>
                            </div>
                            <div className="text-[11px] text-slate-500 font-sans space-y-0.5">
                              {o.items.map((item, idx) => (
                                <div key={idx} className="flex justify-between max-w-md">
                                  <span>{item.productName || item.productId}</span>
                                  <span className="font-mono">Qty: {item.quantity}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                          
                          <div className="flex md:flex-col items-end gap-1 text-right">
                            <span className="font-mono font-bold text-xs">Le {Math.round(o.total * 22500).toLocaleString()}</span>
                            <span className={`text-[9px] uppercase tracking-wider font-bold rounded-full px-2 py-0.5 ${
                              o.paymentStatus === "Approved" ? "bg-emerald-500/10 text-emerald-600" : "bg-amber-500/10 text-amber-500"
                            }`}>
                              {o.paymentStatus || "Unverified"}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
