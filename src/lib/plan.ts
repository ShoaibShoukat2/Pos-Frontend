import type { User } from "./types";

export type PlanCode = "basic" | "business" | "enterprise";

const BASIC = ["pos", "products", "customers", "invoices", "dashboard", "cash"];
const BUSINESS = [
  ...BASIC,
  "returns",
  "reports",
  "promotions",
  "purchases",
  "expenses",
  "price_check",
  "shelves",
  "customer_credit",
  "tax",
  "invoice_designs",
];
const ENTERPRISE = [...BUSINESS, "services", "roles", "currencies"];

export const PLANS: { code: PlanCode; name: string; price: number; features: string[] }[] = [
  { code: "basic", name: "Basic", price: 1000, features: BASIC },
  { code: "business", name: "Business", price: 3000, features: BUSINESS },
  { code: "enterprise", name: "Enterprise", price: 5000, features: ENTERPRISE },
];

export const FEATURE_LABELS: Record<string, string> = {
  pos: "POS counter",
  products: "Products and stock",
  customers: "Customers",
  invoices: "Invoices",
  dashboard: "Dashboard",
  cash: "Cash drawer",
  returns: "Returns",
  reports: "Reports",
  promotions: "Promotions",
  purchases: "Purchases and suppliers",
  expenses: "Expenses",
  price_check: "Public price checker",
  shelves: "Pharmacy shelves",
  customer_credit: "Customer credit",
  tax: "Tax rates",
  invoice_designs: "All invoice designs",
  services: "Services",
  roles: "Roles and extra users",
  currencies: "Extra currencies",
};

const ROUTES: { match: (path: string) => boolean; feature: string; title: string }[] = [
  { match: (path) => path === "/returns" || path.startsWith("/returns/"), feature: "returns", title: "Returns" },
  { match: (path) => path === "/reports" || path.startsWith("/reports/"), feature: "reports", title: "Reports" },
  { match: (path) => path === "/promotions" || path.startsWith("/promotions/"), feature: "promotions", title: "Promotions" },
  { match: (path) => path === "/purchases" || path.startsWith("/purchases/"), feature: "purchases", title: "Purchases" },
  { match: (path) => path === "/suppliers" || path.startsWith("/suppliers/"), feature: "purchases", title: "Suppliers" },
  { match: (path) => path === "/expenses" || path.startsWith("/expenses/"), feature: "expenses", title: "Expenses" },
  { match: (path) => path === "/price-check" || path.startsWith("/price-check/"), feature: "price_check", title: "Price check" },
  { match: (path) => path === "/services" || path.startsWith("/services/"), feature: "services", title: "Services" },
  { match: (path) => path === "/pharmacy/shelves" || path.startsWith("/pharmacy/shelves/"), feature: "shelves", title: "Shelves" },
  { match: (path) => path === "/settings/roles" || path.startsWith("/settings/roles/"), feature: "roles", title: "Roles" },
  { match: (path) => path === "/settings/users" || path.startsWith("/settings/users/"), feature: "roles", title: "Users" },
  { match: (path) => path === "/settings/currency" || path.startsWith("/settings/currency/"), feature: "currencies", title: "Currencies" },
  { match: (path) => path === "/settings/tax" || path.startsWith("/settings/tax/"), feature: "tax", title: "Tax rates" },
];

export function hasFeature(user: User | null | undefined, feature: string) {
  const features = user?.package?.features;
  if (!features) return true;
  return features.includes(feature);
}

export function planThatUnlocks(feature: string) {
  const plan = PLANS.find((row) => row.features.includes(feature));
  if (!plan) return "a higher package";
  return `${plan.name} (Rs ${plan.price.toLocaleString("en-PK")})`;
}

export function lockedScreen(pathname: string, user: User | null | undefined) {
  if (!user?.package) return null;
  const route = ROUTES.find((row) => row.match(pathname));
  if (!route || user.package.features.includes(route.feature)) return null;
  return route;
}

export function formatCap(value: number | null) {
  return value == null ? "Unlimited" : value.toLocaleString("en-PK");
}
