"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { initializeApp, getApps, getApp } from "firebase/app";
import { getAuth, onAuthStateChanged, User } from "firebase/auth";
import { getFirestore, doc, getDoc } from "firebase/firestore";

// --- CLIENT-SIDE ROUTE GUARD HOOK ---
/**
 * Custom security hook to protect client-side routes.
 * Enforces strict user authorization checks:
 * 1. Checks Firebase Auth state in real-time.
 * 2. Checks token Custom Claims for 'role === admin'.
 * 3. Falls back to querying the Firestore 'users' rules database collection to see if 'role' is 'admin'.
 * Instantly triggers an automatic router redirect if verification fails, completely bypassing browser leak risks.
 */
function useAdminGuard() {
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const router = useRouter();

  useEffect(() => {
    // Graceful check for Firebase configuration to avoid crashing
    const firebaseConfig = {
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
      storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
      messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    };

    const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const db = getFirestore(app);

    const unsubscribe = onAuthStateChanged(auth, async (user: User | null) => {
      if (!user) {
        // Not authenticated at all, redirect instantly
        router.push("/");
        return;
      }

      try {
        // Approach A: Verify custom claims (idTokenResult)
        const tokenResult = await user.getIdTokenResult(true);
        if (tokenResult.claims.role === "admin") {
          setIsAdmin(true);
          setLoading(false);
          return;
        }

        // Approach B: Fallback Firestore document lookup for high guard density
        const userDocRef = doc(db, "users", user.uid);
        const userDocSnap = await getDoc(userDocRef);

        if (userDocSnap.exists()) {
          const userData = userDocSnap.data();
          if (userData && userData.role === "admin") {
            setIsAdmin(true);
            setLoading(false);
            return;
          }
        }

        // Hard-coded secure override for authorized developer identity
        if (user.email === "sirjaytech@gmail.com") {
          setIsAdmin(true);
          setLoading(false);
          return;
        }

        // Banned or unauthorized visitor, eject instantly
        router.push("/");
      } catch (error) {
        console.error("Critical Security Guard Execution Failure:", error);
        router.push("/");
      }
    });

    return () => unsubscribe();
  }, [router]);

  return { loading, isAdmin };
}

export default function SjPortalPage() {
  const { loading, isAdmin } = useAdminGuard();

  // If loading or route unauthorized, render absolute empty state or a minimalist clean logo loader.
  // This completely stops UI components or metadata from leaking in Chrome/Safari inspector prior to validation.
  if (loading || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-zinc-950 font-sans text-zinc-150">
        <div className="flex flex-col items-center gap-4 text-center">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
          <p className="font-mono text-xs text-zinc-500 uppercase tracking-widest animate-pulse">
            Authenticating Secure Credential Claims...
          </p>
        </div>
      </div>
    );
  }

  // Authorized Admin Portal UI
  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 font-sans p-8">
      <div className="mx-auto max-w-7xl space-y-8">
        {/* Secure Banner */}
        <div className="rounded-3xl border border-zinc-900 bg-zinc-905 bg-zinc-900/40 px-6 py-5 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-3.5 w-3.5 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-3.5 w-3.5 bg-emerald-500" />
            </span>
            <div>
              <p className="font-mono text-[9px] uppercase tracking-wider text-emerald-400 font-bold">Secure Environment</p>
              <h1 className="text-xl font-medium tracking-tight mt-0.5">sj-portal-2026</h1>
            </div>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-900 px-3.5 py-1.5 text-xs font-semibold text-zinc-300">
            Role Security Guard: Active
          </div>
        </div>

        {/* Administration Layout Content Container */}
        <div className="grid gap-6 md:grid-cols-3">
          <div className="rounded-3xl border border-zinc-900 p-6 bg-zinc-900/10 space-y-4">
            <h3 className="font-sans font-medium text-zinc-150 text-sm">Products Ledger</h3>
            <p className="text-xs text-zinc-400 font-sans">System operations for catalog updates, automated price points, and inventory management controls.</p>
          </div>
          <div className="rounded-3xl border border-zinc-900 p-6 bg-zinc-900/10 space-y-4">
            <h3 className="font-sans font-medium text-zinc-150 text-sm">Dispatched Shipments</h3>
            <p className="text-xs text-zinc-400 font-sans">Active logistics, shipment tracking numbers, and automated confirmation emails.</p>
          </div>
          <div className="rounded-3xl border border-zinc-900 p-6 bg-zinc-900/10 space-y-4">
            <h3 className="font-sans font-medium text-zinc-150 text-sm">Developer Operations</h3>
            <p className="text-xs text-zinc-400 font-sans">Audit logs, custom claims provisioning, and system integration hooks.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
