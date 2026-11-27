# PJN LEADFLOW — Full-Stack Lead Outreach Platform

> **Lead Ingestion, Smart Normalization & Personalized WhatsApp Outreach Automation**

---

## ⚡ Quick Start (How to Run)

### Option 1: Double-Click Launcher (Windows)
Double-click `start.bat` in this folder. It will launch both the **Backend** and **Frontend** in dedicated terminal windows.

### Option 2: Unified Command Line
From this root directory (`D:\PJN_LEADFLOW_Project`):
```bash
npm run dev
```
*(Starts both backend and frontend simultaneously)*

### Option 3: Separate Terminals
**Terminal 1 — Backend (Port 5000):**
```bash
cd backend
npm run dev
```

**Terminal 2 — Frontend (Port 3000):**
```bash
cd frontend
npm run dev
```

---

## 🌐 Application URLs & Credentials

| Service | URL |
|---------|-----|
| **Web Application** | [http://localhost:3000](http://localhost:3000) |
| **Backend REST API** | [http://localhost:5000](http://localhost:5000) |
| **Backend Health Check** | [http://localhost:5000/health](http://localhost:5000/health) |

### Default Admin Login
- **Email:** `admin@pjntechnologies.com`
- **Password:** `admin123`

---

## 📁 Project Architecture

```
PJN_LEADFLOW_Project/
├── backend/                  # Node.js + Express + Prisma + SQLite backend
│   ├── prisma/
│   │   ├── schema.prisma     # Complete database schema
│   │   ├── dev.db            # SQLite database
│   │   └── seed.ts           # Admin user, 17 templates, sample leads
│   ├── src/
│   │   ├── controllers/      # Auth, Leads, Outreach, Import, Export, Dashboard
│   │   ├── parsers/          # CSV, JSON, XML, PDF, Excel, TXT multi-engine parsers
│   │   ├── services/         # Phone normalizer (E.164), dynamic template engine
│   │   ├── utils/            # CSV, Excel, PDF exporters
│   │   └── server.ts         # Express server entry point
│   ├── package.json
│   └── tsconfig.json
│
├── frontend/                 # React 18 + Vite + TypeScript + Tailwind CSS
│   ├── src/
│   │   ├── components/       # UI elements, Layout, Sidebar, Navbar
│   │   ├── pages/            # Dashboard, Leads, Outreach Queue, Import, Templates
│   │   ├── services/         # Axios API client (proxies /api to :5000)
│   │   └── App.tsx           # Router & navigation
│   ├── package.json
│   └── vite.config.ts
│
├── scripts/
│   └── dev.js                # Cross-platform concurrent runner
├── start.bat                 # One-click Windows starter
├── start.ps1                 # PowerShell launcher
├── package.json              # Root workspace scripts
└── README.md
```

---

## 🛠️ Diagnostics & Fixes Applied

1. **Resolved Folder Nesting Bug**: Fixed accidental double-nested folder hierarchy (`PJN_LEADFLOW_Project/PJN_LEADFLOW_Project/PJN_LEADFLOW_Project`) and raised `backend` and `frontend` cleanly to the workspace root.
2. **Generated Missing Prisma Client**: Executed `npx prisma generate` to build `@prisma/client` types and runtime, resolving 17 TypeScript compilation errors.
3. **Database Sync & Seeding**: Synchronized SQLite schema and seeded default admin credentials (`admin@pjntechnologies.com`), 17 industry templates, and sample test leads.
4. **Verified Unit Tests**: Ran the backend test suite — all 8 unit tests passed cleanly (phone normalization, WhatsApp URL generation, template rendering, and multi-format parsers).
5. **Unified Workspace Runner**: Created root `package.json`, `start.bat`, and `start.ps1` to allow one-click startup without navigating subdirectories.
