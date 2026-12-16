export type Role = 'admin' | 'thu_ngan' | 'pha_che' | 'kho' | 'khach_hang';

export interface User {
  id: number;
  username: string;
  full_name: string;
  phone?: string | null;
  role: Role;
  active?: number;
  shop_name?: string;
  ai?: boolean;
  demo?: boolean;
}

export interface MenuSize {
  size: string;
  price: number;
  cost?: number;
  margin?: number | null;
}

export interface MenuItem {
  id: number;
  name: string;
  category: string;
  description: string;
  image_url?: string | null;
  active: number;
  sizes: MenuSize[];
}

export interface RecipeLine {
  id?: number;
  ingredient_id: number;
  name?: string;
  unit?: string;
  qty: number;
  last_cost?: number;
}

export interface Ingredient {
  id: number;
  name: string;
  unit: string;
  min_stock: number;
  last_cost: number;
  stock: number;
  next_expiry?: string | null;
  expiring_qty?: number;
  low?: boolean;
  expiring?: boolean;
  expired?: boolean;
}

export interface Supplier {
  id: number;
  name: string;
  phone?: string | null;
}

export interface CafeTable {
  id: number;
  table_no: string;
  name: string;
  area: string;
  seats: number;
  active: number;
  occupied?: boolean;
  current_order?: {
    code: string;
    status: string;
    prep_status: string;
    total: number;
    discount: number;
  } | null;
}

export interface Promotion {
  id: number;
  code: string;
  name: string;
  type: 'PERCENT' | 'FIXED';
  value: number;
  min_order: number;
  max_discount: number;
  start_date?: string | null;
  end_date?: string | null;
  active: number;
  discount?: number;
}

export interface OrderItem {
  id?: number;
  item_id: number;
  name: string;
  size: string;
  qty: number;
  unit_price: number;
  note?: string | null;
}

export interface Order {
  id: number;
  code: string;
  source: string;
  table_no?: string | null;
  status: 'CHO_THANH_TOAN' | 'DA_THANH_TOAN' | 'DA_HUY';
  prep_status: 'MOI' | 'DANG_LAM' | 'XONG';
  total: number;
  discount: number;
  paid_cash: number;
  paid_qr: number;
  amount_due: number;
  note?: string | null;
  created_at: string;
  paid_at?: string | null;
  items: OrderItem[];
}

export interface Feedback {
  id: number;
  order_id?: number | null;
  order_code?: string | null;
  table_no?: string | null;
  rating: number;
  comment?: string | null;
  created_at: string;
}

export interface Customer {
  id: number;
  phone: string;
  name?: string | null;
  points: number;
  created_at: string;
}

export interface Shift {
  id: number;
  user_id: number;
  full_name?: string;
  opened_at: string;
  closed_at?: string | null;
  opening_cash: number;
  counted_cash?: number | null;
  expected_cash?: number | null;
  expected_cash_now?: number;
  sales_cash?: number;
  sales_qr?: number;
  orders?: number;
  note?: string | null;
}
