import type { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";

export function runMigrations(db: DatabaseSync): void {
  db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    real_name TEXT NOT NULL,
    email TEXT UNIQUE,
    phone TEXT,
    role TEXT NOT NULL DEFAULT 'advisor' CHECK (role IN ('admin','advisor','client_manager')),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','disabled')),
    refresh_token TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    gender TEXT CHECK (gender IN ('male','female','other')),
    birth_date TEXT,
    phone TEXT,
    email TEXT,
    relationship TEXT,
    occupation TEXT,
    annual_income REAL,
    net_worth REAL,
    family_size INTEGER DEFAULT 1,
    health_status TEXT,
    advisor_id INTEGER NOT NULL,
    tags TEXT,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (advisor_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_clients_advisor ON clients(advisor_id);

  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    category TEXT NOT NULL CHECK (category IN ('life','health','wealth','pension','education','comprehensive')),
    insurer TEXT,
    product_name TEXT,
    coverage_amount REAL,
    premium REAL,
    coverage_years INTEGER,
    start_date TEXT,
    end_date TEXT,
    description TEXT,
    created_by INTEGER NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_plans_client ON plans(client_id);
  CREATE INDEX IF NOT EXISTS idx_plans_category ON plans(category);

  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER,
    source TEXT NOT NULL CHECK (source IN ('referral','social','event','outbound','inbound','other')),
    channel TEXT,
    amount REAL,
    status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','contacted','qualifying','proposal','closed_won','closed_lost','nurturing')),
    expected_close_date TEXT,
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high','urgent')),
    owner_id INTEGER NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_leads_owner ON leads(owner_id);
  CREATE INDEX IF NOT EXISTS idx_leads_status ON leads(status);
  CREATE INDEX IF NOT EXISTS idx_leads_client ON leads(client_id);

  CREATE TABLE IF NOT EXISTS lead_activities (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    lead_id INTEGER NOT NULL,
    advisor_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('note','call','meeting','email','wechat','status_change','task')),
    content TEXT,
    next_action TEXT,
    remind_at TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (lead_id) REFERENCES leads(id) ON DELETE CASCADE,
    FOREIGN KEY (advisor_id) REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_activity_lead ON lead_activities(lead_id);

  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    action TEXT NOT NULL,
    resource TEXT,
    resource_id TEXT,
    detail TEXT,
    ip TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_log(user_id);
  `);

  seedAdmin(db);
}

function seedAdmin(db: DatabaseSync): void {
  const exists = db.prepare("SELECT id FROM users WHERE username = ?").get("admin");
  if (!exists) {
    const hash = bcrypt.hashSync("Admin@123", 10);
    db.prepare(
      "INSERT INTO users (username, password_hash, real_name, role, status, email) VALUES (?, ?, ?, 'admin', 'active', ?)"
    ).run("admin", hash, "系统管理员", "admin@wealth.local");
    console.log("[db] seeded default admin (admin / Admin@123)");
  }
}
