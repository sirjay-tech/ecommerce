import { redirect } from "next/navigation";

/**
 * THE /ADMIN DUMMY ROUTE:
 * This route is set up to capture curious users who speculatively typemash '/admin'.
 * Using Next.js Server Side routing redirect(), we send them back to the
 * secure storefront home page '/' before any code execution leaks.
 */
export default function AdminDummyPage() {
  redirect("/");
  return null;
}
