export interface Product {
  id: string;
  name: string;
  description: string;
  price: number;
  imageUrl: string;
  category: string;
  stock: number;
  popularity: number;
  createdAt: string;
  supplier_cost_price?: number;
  supplier_source_url?: string;
}

export interface CartItem {
  productId: string;
  name: string;
  price: number;
  imageUrl: string;
  quantity: number;
  stock: number;
}

export interface Order {
  id: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  shippingAddress: string;
  items: CartItem[];
  subtotal: number;
  tax: number;
  total: number;
  status: "pending" | "processing" | "shipped" | "delivered" | "cancelled";
  createdAt: string;
  phone?: string;
  shipping_address?: {
    region: string;
    locality: string;
    streetAddress: string;
  };
  orangeMoneyTxId?: string;
  paymentStatus?: "Pending Verification" | "Paid" | "Rejected";
  orderStatus?: "Pending Payment Review" | "Processing/Packaging" | "Out for Delivery with Rider" | "Delivered" | "Cancelled";
}

export interface ChatMessage {
  id: string;
  role: "user" | "model";
  text: string;
  createdAt: string;
}
