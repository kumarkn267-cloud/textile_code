import { storage } from "@/src/utils/storage";

const BASE_URL = process.env.EXPO_PUBLIC_BACKEND_URL;
const TOKEN_KEY = "tt_access_token";

export const tokenStore = {
  get: () => storage.secureGet<string | null>(TOKEN_KEY, null),
  set: (token: string) => storage.secureSet(TOKEN_KEY, token),
  clear: () => storage.secureRemove(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function request<T>(
  path: string,
  options: { method?: string; body?: unknown; auth?: boolean } = {},
): Promise<T> {
  const { method = "GET", body, auth = true } = options;
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (auth) {
    const token = await tokenStore.get();
    if (token) headers.Authorization = `Bearer ${token}`;
  }
  const res = await fetch(`${BASE_URL}/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    let message = "Something went wrong. Please try again.";
    if (data?.detail) {
      message =
        typeof data.detail === "string"
          ? data.detail
          : data.detail[0]?.msg || message;
    }
    throw new ApiError(res.status, message);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body: unknown, auth = true) =>
    request<T>(path, { method: "POST", body, auth }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: "PUT", body }),
  delete: <T>(path: string) => request<T>(path, { method: "DELETE" }),
};

// ---------- Types ----------
export interface User {
  id: string;
  name: string;
  mobile_number: string;
  created_at: string;
}

export interface TokenResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PurchaseOrder {
  id: string;
  po_number: string;
  product_name: string;
  supplier_name: string;
  customer_name: string | null;
  quantity: number;
  mrp_price: number;
  actual_price: number;
  sold_price: number | null;
  purchase_date: string;
  sale_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface POPayload {
  product_name: string;
  supplier_name: string;
  customer_name: string | null;
  quantity: number;
  mrp_price: number;
  actual_price: number;
  sold_price: number | null;
  purchase_date: string;
  sale_date: string | null;
}

export interface MonthlyStat {
  month: string;
  label: string;
  investment: number;
  sold_amount: number;
  profit: number;
  loss: number;
  net: number;
}

export interface DashboardStats {
  total_orders: number;
  total_purchase_value: number;
  total_sales_value: number;
  net_profit: number;
  sold_orders: number;
  in_stock_orders: number;
  total_quantity: number;
}
