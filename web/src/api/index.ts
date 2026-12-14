import axios from "axios";
import type { User, LoginResult, Client, Plan, Lead, Funnel, LeadActivity, StatsOverview, ReminderItem, StatsFilterOptions } from "../types";

const api = axios.create({ baseURL: "/api", timeout: 15000 });

let refreshing: Promise<string> | null = null;

api.interceptors.request.use((cfg) => {
  const t = localStorage.getItem("accessToken");
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem("refreshToken");
      if (refreshToken) {
        try {
          if (!refreshing) {
            refreshing = axios
              .post("/api/auth/refresh", { refreshToken })
              .then((r) => r.data.data.accessToken as string)
              .finally(() => { refreshing = null; });
          }
          const accessToken = await refreshing;
          localStorage.setItem("accessToken", accessToken);
          original.headers.Authorization = `Bearer ${accessToken}`;
          return api(original);
        } catch {
          localStorage.clear();
          window.location.href = "/login";
          return Promise.reject(error);
        }
      }
    }
    return Promise.reject(error);
  }
);

export default api;

// 认证
export const authApi = {
  login: (username: string, password: string) =>
    api.post("/auth/login", { username, password }).then((r) => r.data.data as LoginResult),
  register: (body: { username: string; password: string; realName: string }) =>
    api.post("/auth/register", body).then((r) => r.data),
  me: () => api.get("/auth/me").then((r) => r.data.data.user as User),
  logout: () => api.post("/auth/logout").then((r) => r.data),
};

// 客户
export const clientApi = {
  list: (params: { page?: number; pageSize?: number; keyword?: string; tag?: string }) =>
    api.get("/clients", { params }).then((r) => r.data.data as { list: Client[]; total: number; page: number; pageSize: number }),
  get: (id: number) => api.get(`/clients/${id}`).then((r) => r.data.data as { client: Client; plans: Plan[] }),
  create: (body: Partial<Client> & { name: string }) => api.post("/clients", body).then((r) => r.data.data),
  update: (id: number, body: Partial<Client>) => api.put(`/clients/${id}`, body).then((r) => r.data.data),
  remove: (id: number) => api.delete(`/clients/${id}`).then((r) => r.data.data),
};

// 方案
export const planApi = {
  list: (params: { clientId?: number; category?: string }) =>
    api.get("/plans", { params }).then((r) => r.data.data as { list: Plan[]; total: number }),
  create: (body: { clientId: number; title: string; category: string } & Partial<Plan>) =>
    api.post("/plans", body).then((r) => r.data.data),
  update: (id: number, body: Partial<Plan>) => api.put(`/plans/${id}`, body).then((r) => r.data.data),
  remove: (id: number) => api.delete(`/plans/${id}`).then((r) => r.data.data),
};

// 线索
export const leadApi = {
  list: (params: { page?: number; pageSize?: number; status?: string; priority?: string }) =>
    api.get("/leads", { params }).then((r) => r.data.data as { list: Lead[]; total: number; page: number; pageSize: number }),
  create: (body: { source: string } & Partial<Lead>) => api.post("/leads", body).then((r) => r.data.data),
  update: (id: number, body: Partial<Lead>) => api.put(`/leads/${id}`, body).then((r) => r.data.data),
  remove: (id: number) => api.delete(`/leads/${id}`).then((r) => r.data.data),
  funnel: () => api.get("/leads/funnel").then((r) => r.data.data as Funnel),
  activities: (id: number) => api.get(`/leads/${id}/activities`).then((r) => r.data.data as { list: LeadActivity[] }),
  addActivity: (id: number, body: { type: string; content?: string; nextAction?: string; remindAt?: string }) =>
    api.post(`/leads/${id}/activities`, body).then((r) => r.data.data),
  reminders: () =>
    api.get("/leads/reminders/upcoming").then((r) => r.data.data as { list: ReminderItem[]; horizon: string }),
};

// 看板统计
export const statsApi = {
  overview: (params?: { source?: string; tag?: string }) =>
    api.get("/stats/overview", { params }).then((r) => r.data.data as StatsOverview),
  filters: () => api.get("/stats/filters").then((r) => r.data.data as StatsFilterOptions),
};

// 管理（admin）
export const adminApi = {
  users: () => api.get("/admin/users").then((r) => r.data.data as { list: User[]; total: number }),
  createUser: (body: { username: string; password: string; realName: string; role: string }) =>
    api.post("/admin/users", body).then((r) => r.data.data),
  updateUser: (id: number, body: { status?: string; role?: string }) =>
    api.put(`/admin/users/${id}`, body).then((r) => r.data.data),
  audit: (params: { page?: number; pageSize?: number }) =>
    api.get("/admin/audit", { params }).then((r) => r.data.data as { list: unknown[]; total: number; page: number; pageSize: number }),
};
