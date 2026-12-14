import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../store/auth";
import { leadApi } from "../api";
import type { ReminderItem } from "../types";

const nav = [
  { to: "/", label: "概览看板", end: true },
  { to: "/clients", label: "客户管理" },
  { to: "/plans", label: "规划方案" },
  { to: "/leads", label: "营销线索" },
  { to: "/leads/funnel", label: "转化漏斗" },
  { to: "/admin", label: "系统管理", adminOnly: true },
];

const TYPE_LABEL: Record<string, string> = {
  note: "备注", call: "电话", meeting: "面谈", email: "邮件", wechat: "微信", task: "任务", status_change: "状态变更",
};

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const nav2 = useNavigate();
  const items = nav.filter((n) => !(n.adminOnly && user?.role !== "admin"));

  return (
    <div className="flex h-full">
      <aside className="w-56 bg-brand-700 text-white flex flex-col">
        <div className="px-4 py-5 text-lg font-bold border-b border-white/10">财富规划营销系统</div>
        <nav className="flex-1 p-2 space-y-1">
          {items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={"end" in i ? i.end : false}
              className={({ isActive }) =>
                `block px-3 py-2 rounded text-sm ${isActive ? "bg-white/20 font-medium" : "hover:bg-white/10"}`
              }
            >
              {i.label}
            </NavLink>
          ))}
        </nav>
        <div className="p-3 text-xs text-white/70 border-t border-white/10">
          <div>{user?.realName}（{roleLabel(user?.role)}）</div>
          <button
            className="mt-2 w-full text-left hover:underline"
            onClick={() => {
              logout();
              nav2("/login");
            }}
          >
            退出登录
          </button>
        </div>
      </aside>
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-12 flex items-center justify-end px-5 bg-white border-b border-gray-200 shrink-0">
          <ReminderBell onGoLead={() => nav2("/leads")} />
        </header>
        <main className="flex-1 overflow-auto p-6">{children}</main>
      </div>
    </div>
  );
}

// 顶栏跟进提醒铃铛：未来 7 天 + 逾期未结线索
function ReminderBell({ onGoLead }: { onGoLead: () => void }) {
  const [list, setList] = useState<ReminderItem[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  async function load() {
    try {
      const r = await leadApi.reminders();
      setList(r.list);
    } catch {
      /* 静默：铃铛属增强功能 */
    }
  }
  useEffect(() => {
    load();
    const timer = setInterval(load, 5 * 60 * 1000); // 5 分钟轮询
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const overdueCount = list.filter((r) => r.overdue).length;

  return (
    <div className="relative" ref={boxRef}>
      <button
        className="relative text-xl leading-none px-1 hover:opacity-70"
        title="跟进提醒"
        onClick={() => setOpen((o) => !o)}
      >
        🔔
        {list.length > 0 && (
          <span className={`absolute -top-1.5 -right-2 text-[10px] text-white rounded-full px-1.5 py-0.5 ${overdueCount ? "bg-red-600" : "bg-brand-700"}`}>
            {list.length}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 top-9 w-[380px] max-w-[90vw] bg-white rounded shadow-lg border border-gray-100 z-50">
          <div className="px-4 py-2.5 border-b border-gray-100 flex items-center justify-between">
            <span className="font-bold text-sm">跟进提醒（7 天内 / 逾期）</span>
            <button className="text-xs text-gray-400 hover:text-brand-700" onClick={load}>刷新</button>
          </div>
          <div className="max-h-[360px] overflow-auto divide-y divide-gray-50">
            {list.length === 0 && <div className="p-6 text-center text-gray-400 text-sm">暂无待跟进提醒 🎉</div>}
            {list.map((r) => (
              <button
                key={r.id}
                className="w-full text-left px-4 py-2.5 hover:bg-gray-50"
                onClick={() => { setOpen(false); onGoLead(); }}
              >
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {r.client_name || `线索 #${r.lead_id}`} · {TYPE_LABEL[r.type] || r.type}
                  </span>
                  <span className={`text-xs px-1.5 py-0.5 rounded ${r.overdue ? "bg-red-50 text-red-600" : "bg-blue-50 text-brand-700"}`}>
                    {r.overdue ? `逾期 ${-r.daysLeft} 天` : `还剩 ${r.daysLeft} 天`}
                  </span>
                </div>
                <div className="text-xs text-gray-500 mt-0.5">
                  {r.remind_at}{r.next_action ? ` · 下一步：${r.next_action}` : ""}{r.content ? ` · ${r.content}` : ""}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function roleLabel(r?: string) {
  return r === "admin" ? "系统管理员" : r === "advisor" ? "规划顾问" : "客户经理";
}
