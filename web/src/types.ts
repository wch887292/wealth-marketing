export interface User {
  id: number;
  username: string;
  realName: string;
  role: "admin" | "advisor" | "client_manager";
  email?: string;
  phone?: string;
  status?: string;
}

export interface LoginResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface Client {
  id: number;
  code: string;
  name: string;
  gender?: string;
  birth_date?: string;
  phone?: string;
  email?: string;
  relationship?: string;
  occupation?: string;
  annual_income?: number;
  net_worth?: number;
  family_size?: number;
  health_status?: string;
  source?: string;
  advisor_id?: number;
  tags?: string[];
  notes?: string;
  created_at?: string;
}

export interface Plan {
  id: number;
  client_id: number;
  title: string;
  category: string;
  insurer?: string;
  product_name?: string;
  coverage_amount?: number;
  premium?: number;
  coverage_years?: number;
  start_date?: string;
  end_date?: string;
  description?: string;
  created_by?: number;
  client_name?: string;
  created_at?: string;
}

export interface Lead {
  id: number;
  client_id: number | null;
  source: string;
  channel?: string;
  amount?: number;
  status: string;
  expected_close_date?: string;
  priority: string;
  owner_id: number;
  notes?: string;
  client_name?: string;
  created_at?: string;
}

export interface Funnel {
  byStatus: Record<string, { count: number; amount: number }>;
  funnel: { won: number; lost: number; totalClosed: number; winRate: number };
}

export interface LeadActivity {
  id: number;
  lead_id: number;
  advisor_id: number;
  type: "note" | "call" | "meeting" | "email" | "wechat" | "status_change" | "task";
  content: string | null;
  next_action: string | null;
  remind_at: string | null;
  advisor_name: string;
  created_at: string;
}

export interface StatsOverview {
  totals: { clients: number; leads: number; plans: number; winRate: number };
  clientsByMonth: { month: string; count: number }[];
  plansByCategory: { category: string; count: number }[];
  leadByStatus: Record<string, { count: number; amount: number }>;
}

export interface ReminderItem {
  id: number;
  lead_id: number;
  type: string;
  content: string | null;
  next_action: string | null;
  remind_at: string;
  created_at: string;
  lead_status: string;
  client_name: string | null;
  advisor_name: string;
  overdue: boolean;
  daysLeft: number;
}

export interface StatsFilterOptions {
  sources: string[];
  tags: string[];
}
