import React, { createContext, useContext, useState, useEffect } from "react";
import { Product, CartItem } from "../types";
import { isFirebaseConfigured, db, handleFirestoreError, OperationType } from "../lib/firebase";
import { doc, setDoc, onSnapshot, getDoc } from "firebase/firestore";

interface CartContextType {
  cartItems: CartItem[];
  wishlist: string[];
  addToCart: (product: Product, quantity?: number) => void;
  removeFromCart: (productId: string) => void;
  updateCartQuantity: (productId: string, quantity: number) => void;
  clearCart: () => void;
  toggleWishlist: (productId: string) => void;
  syncCartAndWishlistToCloud: (userId: string) => Promise<void>;
}

const CartContext = createContext<CartContextType | undefined>(undefined);

export const useCart = () => {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
};

export const CartProvider: React.FC<{ children: React.ReactNode; currentUser: any }> = ({
  children,
  currentUser,
}) => {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [wishlist, setWishlist] = useState<string[]>([]);

  // 1. Initial Load and Firestore Sync
  useEffect(() => {
    if (!currentUser) {
      // Load local-first values for guests
      const cachedCart = localStorage.getItem("aura_guest_cart");
      const cachedWishlist = localStorage.getItem("guest_wishlist");
      setCartItems(cachedCart ? JSON.parse(cachedCart) : []);
      setWishlist(cachedWishlist ? JSON.parse(cachedWishlist) : []);
    } else {
      if (isFirebaseConfigured && db) {
        // Subscribe to real-time cart for logged-in user
        const cartRef = doc(db, "carts", currentUser.uid);
        const unsubscribeCart = onSnapshot(cartRef, (docSnap) => {
          if (docSnap.exists()) {
            setCartItems(docSnap.data().items || []);
          } else {
            setCartItems([]);
          }
        }, (err) => {
          handleFirestoreError(err, OperationType.GET, `carts/${currentUser.uid}`);
        });

        // Subscribe to real-time wishlist for logged-in user
        const wishlistRef = doc(db, "wishlists", currentUser.uid);
        const unsubscribeWishlist = onSnapshot(wishlistRef, (docSnap) => {
          if (docSnap.exists()) {
            setWishlist(docSnap.data().items || []);
          } else {
            setWishlist([]);
          }
        }, (err) => {
          handleFirestoreError(err, OperationType.GET, `wishlists/${currentUser.uid}`);
        });

        return () => {
          unsubscribeCart();
          unsubscribeWishlist();
        };
      } else {
        // Fallback for mock users when Firebase is not configured
        const cachedUserCart = localStorage.getItem(`aura_user_cart_${currentUser.uid}`);
        const cachedUserWishlist = localStorage.getItem(`user_wishlist_${currentUser.uid}`);
        setCartItems(cachedUserCart ? JSON.parse(cachedUserCart) : []);
        setWishlist(cachedUserWishlist ? JSON.parse(cachedUserWishlist) : []);
      }
    }
  }, [currentUser]);

  // 2. Persist Guest Changes to LocalStorage or update Firestore directly if logged-in
  const syncLocalOrStore = async (updatedCart: CartItem[], updatedWishlist?: string[]) => {
    const currentCart = updatedCart;
    const currentWishlist = updatedWishlist !== undefined ? updatedWishlist : wishlist;

    if (!currentUser) {
      localStorage.setItem("aura_guest_cart", JSON.stringify(currentCart));
      if (updatedWishlist !== undefined) {
        localStorage.setItem("guest_wishlist", JSON.stringify(currentWishlist));
      }
    } else {
      if (isFirebaseConfigured && db) {
        try {
          const cartRef = doc(db, "carts", currentUser.uid);
          await setDoc(cartRef, {
            userId: currentUser.uid,
            items: currentCart,
            updatedAt: new Date().toISOString()
          }, { merge: true });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `carts/${currentUser.uid}`);
        }

        if (updatedWishlist !== undefined) {
          try {
            const wishlistRef = doc(db, "wishlists", currentUser.uid);
            await setDoc(wishlistRef, {
              userId: currentUser.uid,
              items: currentWishlist,
              updatedAt: new Date().toISOString()
            }, { merge: true });
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `wishlists/${currentUser.uid}`);
          }
        }
      } else {
        localStorage.setItem(`aura_user_cart_${currentUser.uid}`, JSON.stringify(currentCart));
        if (updatedWishlist !== undefined) {
          localStorage.setItem(`user_wishlist_${currentUser.uid}`, JSON.stringify(currentWishlist));
        }
      }
    }
  };

  const addToCart = (product: Product, quantity = 1) => {
    setCartItems((prev) => {
      const existingIdx = prev.findIndex((item) => item.productId === product.id);
      let updated: CartItem[];

      if (existingIdx > -1) {
        const item = prev[existingIdx];
        const newQty = Math.min(product.stock, item.quantity + quantity);
        updated = [...prev];
        updated[existingIdx] = { ...item, quantity: newQty };
      } else {
        updated = [
          ...prev,
          {
            productId: product.id,
            name: product.name,
            price: product.price,
            imageUrl: product.imageUrl,
            quantity: Math.min(product.stock, quantity),
            stock: product.stock,
          },
        ];
      }
      syncLocalOrStore(updated);
      return updated;
    });
  };

  const removeFromCart = (productId: string) => {
    setCartItems((prev) => {
      const updated = prev.filter((item) => item.productId !== productId);
      syncLocalOrStore(updated);
      return updated;
    });
  };

  const updateCartQuantity = (productId: string, quantity: number) => {
    setCartItems((prev) => {
      const updated = prev.map((item) => {
        if (item.productId === productId) {
          return { ...item, quantity: Math.min(item.stock, Math.max(1, quantity)) };
        }
        return item;
      });
      syncLocalOrStore(updated);
      return updated;
    });
  };

  const clearCart = () => {
    setCartItems([]);
    syncLocalOrStore([]);
  };

  const toggleWishlist = (productId: string) => {
    setWishlist((prev) => {
      let updated: string[];
      if (prev.includes(productId)) {
        updated = prev.filter((id) => id !== productId);
      } else {
        updated = [...prev, productId];
      }
      syncLocalOrStore(cartItems, updated);
      return updated;
    });
  };

  // 3. CART & WISHLIST CLOUD MERGE FUNCTION (TRIGGERS POST-LOGIN)
  const syncCartAndWishlistToCloud = async (userId: string) => {
    if (!userId) return;

    // Load guest storage values
    const cachedCartStr = localStorage.getItem("aura_guest_cart");
    const cachedWishlistStr = localStorage.getItem("guest_wishlist");

    const guestCart: CartItem[] = cachedCartStr ? JSON.parse(cachedCartStr) : [];
    const guestWishlist: string[] = cachedWishlistStr ? JSON.parse(cachedWishlistStr) : [];

    if (isFirebaseConfigured && db) {
      try {
        // Move Guest Cart to Database with dynamic merging
        const cartRef = doc(db, "carts", userId);
        let dbCartDoc;
        try {
          dbCartDoc = await getDoc(cartRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `carts/${userId}`);
        }
        let finalCart = [...guestCart];

        if (dbCartDoc.exists()) {
          const dbCartItems: CartItem[] = dbCartDoc.data().items || [];
          // Smart merge: Append or average/integrate quantities
          dbCartItems.forEach((dbItem) => {
            const guestIdx = finalCart.findIndex((i) => i.productId === dbItem.productId);
            if (guestIdx > -1) {
              finalCart[guestIdx].quantity = Math.min(
                guestIdx > -1 ? finalCart[guestIdx].stock : 99,
                finalCart[guestIdx].quantity + dbItem.quantity
              );
            } else {
              finalCart.push(dbItem);
            }
          });
        }

        try {
          await setDoc(cartRef, {
            userId,
            items: finalCart,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `carts/${userId}`);
        }

        // Move Guest Wishlist to Database with dynamic merging
        const wishlistRef = doc(db, "wishlists", userId);
        let dbWishlistDoc;
        try {
          dbWishlistDoc = await getDoc(wishlistRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `wishlists/${userId}`);
        }
        let finalWishlist = [...guestWishlist];

        if (dbWishlistDoc.exists()) {
          const dbWishlistItems: string[] = dbWishlistDoc.data().items || [];
          dbWishlistItems.forEach((id) => {
            if (!finalWishlist.includes(id)) {
              finalWishlist.push(id);
            }
          });
        }

        try {
          await setDoc(wishlistRef, {
            userId,
            items: finalWishlist,
            updatedAt: new Date().toISOString()
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `wishlists/${userId}`);
        }

        // Set React States
        setCartItems(finalCart);
        setWishlist(finalWishlist);

        // Clear local credentials
        localStorage.removeItem("aura_guest_cart");
        localStorage.removeItem("guest_wishlist");
      } catch (err) {
        console.error("Error during cloud cart/wishlist sync merge:", err);
      }
    } else {
      // Mock cloud merge for offline view
      const userCartKey = `aura_user_cart_${userId}`;
      const userWishlistKey = `user_wishlist_${userId}`;

      const savedUserCartStr = localStorage.getItem(userCartKey);
      const savedUserWishlistStr = localStorage.getItem(userWishlistKey);

      let finalCart = [...guestCart];
      if (savedUserCartStr) {
        const dbCartItems: CartItem[] = JSON.parse(savedUserCartStr);
        dbCartItems.forEach((dbItem) => {
          const guestIdx = finalCart.findIndex((i) => i.productId === dbItem.productId);
          if (guestIdx > -1) {
            finalCart[guestIdx].quantity = Math.min(finalCart[guestIdx].stock, finalCart[guestIdx].quantity + dbItem.quantity);
          } else {
            finalCart.push(dbItem);
          }
        });
      }

      let finalWishlist = [...guestWishlist];
      if (savedUserWishlistStr) {
        const dbWishlistItems: string[] = JSON.parse(savedUserWishlistStr);
        dbWishlistItems.forEach((id) => {
          if (!finalWishlist.includes(id)) {
            finalWishlist.push(id);
          }
        });
      }

      localStorage.setItem(userCartKey, JSON.stringify(finalCart));
      localStorage.setItem(userWishlistKey, JSON.stringify(finalWishlist));

      setCartItems(finalCart);
      setWishlist(finalWishlist);

      localStorage.removeItem("aura_guest_cart");
      localStorage.removeItem("guest_wishlist");
    }
  };

  return (
    <CartContext.Provider
      value={{
        cartItems,
        wishlist,
        addToCart,
        removeFromCart,
        updateCartQuantity,
        clearCart,
        toggleWishlist,
        syncCartAndWishlistToCloud,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};
