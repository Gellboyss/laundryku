import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { apiGet, apiPatch, apiPost, setAccessToken } from "./api";

interface Tenant {
  id: string;
  name: string;
  slug: string;
}

interface User {
  id: string;
  email: string;
  fullName: string;
}

interface Session {
  tenant: Tenant;
  user: User;
  permissions: string[];
  outletIds: string[];
}

interface Outlet {
  id: string;
  name: string;
  code: string;
}

interface Customer {
  id: string;
  code: string;
  fullName: string;
  phone: string;
  email?: string | null;
  notes?: string | null;
  outletId?: string | null;
  createdAt: string;
}

interface Service {
  id: string;
  code: string;
  name: string;
  pricingMode: "WEIGHT" | "ITEM";
  unitPrice: string | number;
  minimumWeight: string | number;
  estimatedMinutes: number;
  isAvailable: boolean;
}

interface OrderLine {
  id?: string;
  serviceNameSnapshot: string;
  pricingModeSnapshot: "WEIGHT" | "ITEM";
  quantity: string | number;
  weight: string | number;
  unitPriceSnapshot: string | number;
  lineTotal: string | number;
}

interface Order {
  id: string;
  orderNumber: string;
  status: string;
  subtotal: string | number;
  discountAmount: string | number;
  additionalChargeAmount: string | number;
  taxAmount: string | number;
  totalAmount: string | number;
  paidAmount: string | number;
  outstandingAmount: string | number;
  receivedAt: string;
  customer: Customer;
  outlet: Outlet;
  lines: OrderLine[];
  version: number;
}

interface Payment {
  id: string;
  amount: string | number;
  method: string;
  status: string;
  reference?: string | null;
  confirmedAt?: string | null;
  createdAt: string;
}

interface ReportSummary {
  totalOrders: number;
  averageOrderValue: string;
  confirmedPayments: string;
  outstandingPayments: string;
  revenue: string;
}

const navigation = [
  { path: "/dashboard", label: "Ringkasan", glyph: "◫" },
  { path: "/customers", label: "Pelanggan", glyph: "♙", permission: "customer:manage" },
  { path: "/services", label: "Layanan & Harga", glyph: "✦", permission: "service:manage" },
  { path: "/orders", label: "Pesanan", glyph: "▤", permission: "order:manage" },
  { path: "/reports", label: "Laporan", glyph: "▥", permission: "report:view" }
];

const orderTransitions: Record<string, string[]> = {
  ORDER_RECEIVED: ["SORTING", "CANCELLED"],
  SORTING: ["WASHING", "CANCELLED"],
  WASHING: ["DRYING", "SORTING", "CANCELLED"],
  DRYING: ["IRONING", "WASHING", "CANCELLED"],
  IRONING: ["QUALITY_CONTROL", "DRYING", "CANCELLED"],
  QUALITY_CONTROL: ["PACKAGING", "IRONING", "CANCELLED"],
  PACKAGING: ["READY_FOR_PICKUP", "QUALITY_CONTROL", "CANCELLED"],
  READY_FOR_PICKUP: ["COMPLETED", "PACKAGING", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: []
};

const statusNames: Record<string, string> = {
  ORDER_RECEIVED: "Pesanan diterima",
  SORTING: "Penyortiran",
  WASHING: "Pencucian",
  DRYING: "Pengeringan",
  IRONING: "Menyetrika",
  QUALITY_CONTROL: "Kontrol kualitas",
  PACKAGING: "Pengemasan",
  READY_FOR_PICKUP: "Siap diambil",
  COMPLETED: "Selesai",
  CANCELLED: "Dibatalkan"
};

function money(value: string | number) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(Number(value));
}

function dateTime(value: string) {
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(new Date(value));
}

function errorText(error: unknown) {
  return error instanceof Error ? error.message : "Terjadi kesalahan. Silakan coba kembali.";
}

function dataForm(event: FormEvent<HTMLFormElement>) {
  return new FormData(event.currentTarget);
}

function TextField({
  label,
  name,
  type = "text",
  required = false,
  defaultValue,
  min,
  minLength,
  step,
  placeholder
}: {
  label: string;
  name: string;
  type?: string;
  required?: boolean;
  defaultValue?: string | number;
  min?: number;
  minLength?: number;
  step?: number;
  placeholder?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue}
        min={min}
        minLength={minLength}
        step={step}
        placeholder={placeholder}
      />
    </label>
  );
}

function Modal({
  title,
  onClose,
  children
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <h2 id="modal-title">{title}</h2>
          <button className="icon-button" type="button" onClick={onClose} aria-label="Tutup">×</button>
        </div>
        {children}
      </section>
    </div>
  );
}

export function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [booting, setBooting] = useState(true);
  const [mode, setMode] = useState<"login" | "register">("login");
  const [authMessage, setAuthMessage] = useState<{ text: string; success: boolean } | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [pagePath, setPagePath] = useState(() => window.location.pathname || "/dashboard");
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState("");
  const [outletError, setOutletError] = useState("");
  const [notice, setNotice] = useState<{ text: string; kind: "success" | "error" } | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function restore() {
      try {
        const me = await apiGet<{
          user: User;
          tenant: Tenant;
          permissions: string[];
          outletIds: string[];
        }>("/api/v1/auth/me");
        if (active) {
          setSession({
            user: me.user,
            tenant: me.tenant,
            permissions: me.permissions,
            outletIds: me.outletIds
          });
        }
      } catch {
        setAccessToken(null);
      } finally {
        if (active) setBooting(false);
      }
    }
    void restore();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const onPopState = () => setPagePath(window.location.pathname || "/dashboard");
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  useEffect(() => {
    const onExpired = () => {
      setAccessToken(null);
      setSession(null);
      setAuthMessage({ text: "Sesi telah berakhir. Silakan masuk kembali.", success: false });
    };
    window.addEventListener("laundryku:session-expired", onExpired);
    return () => window.removeEventListener("laundryku:session-expired", onExpired);
  }, []);

  useEffect(() => {
    if (!session) return;
    let active = true;
    apiGet<Outlet[]>("/api/v1/outlets")
      .then((items) => {
        if (!active) return;
        const allowed = session.outletIds.length
          ? items.filter((item) => session.outletIds.includes(item.id))
          : items;
        setOutlets(allowed);
        setOutletError("");
        setOutletId((current) => current && allowed.some((item) => item.id === current)
          ? current
          : allowed[0]?.id ?? "");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setOutlets([]);
        setOutletError(errorText(error));
      });
    return () => { active = false; };
  }, [session]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(null), 4200);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setAuthLoading(true);
    setAuthMessage(null);
    const form = dataForm(event);
    try {
      if (mode === "register") {
        await apiPost("/api/v1/auth/register-company", {
          companyName: form.get("companyName"),
          slug: form.get("slug"),
          fullName: form.get("fullName"),
          email: form.get("email"),
          password: form.get("password")
        });
        setMode("login");
        setAuthMessage({ text: "Perusahaan berhasil dibuat. Silakan masuk.", success: true });
        return;
      }

      const login = await apiPost<{
        accessToken: string;
        tenant: Tenant;
        user: User;
      }>("/api/v1/auth/login", {
        email: form.get("email"),
        password: form.get("password"),
        tenantSlug: form.get("tenantSlug") || undefined
      });
      setAccessToken(login.accessToken);
      const me = await apiGet<{
        user: User;
        tenant: Tenant;
        permissions: string[];
        outletIds: string[];
      }>("/api/v1/auth/me");
      setSession({
        tenant: me.tenant ?? login.tenant,
        user: me.user ?? login.user,
        permissions: me.permissions ?? [],
        outletIds: me.outletIds ?? []
      });
      navigate("/dashboard");
    } catch (error) {
      setAuthMessage({ text: errorText(error), success: false });
    } finally {
      setAuthLoading(false);
    }
  }

  function navigate(path: string) {
    window.history.pushState({}, "", path);
    setPagePath(path);
    setMobileNavOpen(false);
  }

  async function logout() {
    setLogoutLoading(true);
    try {
      await apiPost<void>("/api/v1/auth/logout");
    } catch (error) {
      setAuthMessage({ text: `Sesi lokal diakhiri, tetapi pencabutan server gagal: ${errorText(error)}`, success: false });
    } finally {
      setAccessToken(null);
      setSession(null);
      setOutlets([]);
      setOutletId("");
      setLogoutLoading(false);
      navigate("/login");
    }
  }

  if (booting) {
    return <main className="auth-loading" aria-live="polite">Memulihkan sesi...</main>;
  }

  if (!session) {
    return (
      <main className="auth-page">
        <section className="auth-brand">
          <div className="brand-mark">L</div>
          <p className="eyebrow">LAUNDRYKU ERP</p>
          <h1>Operasional laundry, lebih tertata.</h1>
          <p className="muted">Kelola pelanggan, layanan, pesanan, dan pembayaran dalam satu ruang kerja.</p>
          <div className="auth-feature"><span>01</span> Proses pesanan dari penerimaan hingga siap diambil</div>
          <div className="auth-feature"><span>02</span> Ringkasan keuangan yang selalu terhubung ke data</div>
          <div className="auth-feature"><span>03</span> Akses bisnis berbasis perusahaan dan outlet</div>
        </section>
        <section className="auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Akses akun">
            <button type="button" role="tab" aria-selected={mode === "login"} className={mode === "login" ? "selected" : ""} onClick={() => { setMode("login"); setAuthMessage(null); }}>Masuk</button>
            <button type="button" role="tab" aria-selected={mode === "register"} className={mode === "register" ? "selected" : ""} onClick={() => { setMode("register"); setAuthMessage(null); }}>Daftarkan perusahaan</button>
          </div>
          <h2>{mode === "login" ? "Selamat datang kembali" : "Mulai ruang kerja Anda"}</h2>
          <p className="muted">{mode === "login" ? "Masuk dengan akun Laundryku Anda." : "Buat perusahaan baru untuk memulai."}</p>
          <form onSubmit={submitAuth} className="form-stack">
            {mode === "register" && <>
              <TextField label="Nama perusahaan" name="companyName" required />
              <TextField label="Slug perusahaan" name="slug" required placeholder="nama-perusahaan" />
              <TextField label="Nama lengkap" name="fullName" required />
            </>}
            <TextField label="Email" name="email" type="email" required />
            {mode === "login" && <TextField label="Slug perusahaan (jika diminta)" name="tenantSlug" placeholder="nama-perusahaan" />}
            <TextField label="Kata sandi" name="password" type="password" required minLength={mode === "register" ? 12 : undefined} />
            {authMessage && <p className={`inline-message ${authMessage.success ? "success" : "error"}`} role="alert">{authMessage.text}</p>}
            <button className="button primary wide" type="submit" disabled={authLoading}>
              {authLoading ? "Memproses..." : mode === "login" ? "Masuk ke aplikasi" : "Buat perusahaan"}
            </button>
          </form>
          <p className="auth-footnote">Sesi browser menggunakan access token dalam memori dan refresh cookie HttpOnly.</p>
        </section>
      </main>
    );
  }

  const pathParts = pagePath.split("/").filter(Boolean);
  const activePage = pathParts[0] || "dashboard";
  const activeOrderId = activePage === "orders" ? pathParts[1] : undefined;
  const pageTitle = navigation.find((item) => item.path === `/${activePage}`)?.label ?? "Laundryku";
  const requiredPermission = navigation.find((item) => item.path === `/${activePage}`)?.permission;
  const visibleNavigation = navigation.filter((item) =>
    !item.permission || session.permissions.includes(item.permission)
  );

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNavOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark small">L</div>
          <div><strong>Laundryku</strong><span>OPERATIONS</span></div>
          <button className="icon-button mobile-close" onClick={() => setMobileNavOpen(false)} aria-label="Tutup menu">×</button>
        </div>
        <div className="tenant-switcher">
          <span className="tiny-label">PERUSAHAAN</span>
          <strong title={session.tenant.name}>{session.tenant.name}</strong>
        </div>
        <nav className="side-nav" aria-label="Navigasi utama">
          <p className="nav-heading">WORKSPACE</p>
          {visibleNavigation.map((item) => (
            <a
              key={item.path}
              href={item.path}
              className={`nav-link ${activePage === item.path.slice(1) ? "active" : ""}`}
              onClick={(event) => { event.preventDefault(); navigate(item.path); }}
            >
              <span className="nav-glyph" aria-hidden="true">{item.glyph}</span>{item.label}
            </a>
          ))}
          <p className="nav-heading later-heading">MODUL BERIKUTNYA</p>
          <p className="sidebar-note">Inventory, purchasing, dan finance akan ditambahkan setelah alur inti tervalidasi.</p>
        </nav>
        <div className="sidebar-user">
          <div className="avatar">{session.user.fullName.charAt(0).toUpperCase()}</div>
          <div className="user-copy"><strong>{session.user.fullName}</strong><span>{session.user.email}</span></div>
          <button className="icon-button" title="Keluar" onClick={() => void logout()} disabled={logoutLoading} aria-label="Keluar">↗</button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button className="icon-button mobile-menu" onClick={() => setMobileNavOpen(true)} aria-label="Buka menu">☰</button>
          <div className="breadcrumbs"><span>Workspace</span><b>/</b><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <label className="outlet-select">
              <span>Outlet</span>
              <select aria-label="Pilih outlet" value={outletId} onChange={(event) => setOutletId(event.target.value)} disabled={!outlets.length}>
                {outlets.length === 0 && <option value="">Tidak tersedia</option>}
                {outlets.map((outlet) => <option key={outlet.id} value={outlet.id}>{outlet.name}</option>)}
              </select>
            </label>
            {outletError && <span className="topbar-hint" title={outletError}>Pilihan outlet tidak tersedia</span>}
            <div className="topbar-profile"><div className="avatar small-avatar">{session.user.fullName.charAt(0).toUpperCase()}</div><span>{session.user.fullName}</span></div>
            <button className="button ghost signout" onClick={() => void logout()} disabled={logoutLoading}>Keluar</button>
          </div>
        </header>
        <main className="page-content">
          {activePage === "dashboard" && <Dashboard onNavigate={navigate} outletId={outletId} />}
          {requiredPermission && !session.permissions.includes(requiredPermission) && <AccessDenied />}
          {activePage === "customers" && session.permissions.includes("customer:manage") && <Customers onNotice={setNotice} />}
          {activePage === "services" && session.permissions.includes("service:manage") && <Services onNotice={setNotice} />}
          {activePage === "orders" && session.permissions.includes("order:manage") && <Orders
            selectedOrderId={activeOrderId}
            outletId={outletId}
            outlets={outlets}
            onNavigate={navigate}
            onNotice={setNotice}
          />}
          {activePage === "reports" && session.permissions.includes("report:view") && <Reports outletId={outletId} />}
          {!["dashboard", "customers", "services", "orders", "reports"].includes(activePage) && (
            <section className="panel empty-state"><h2>Halaman tidak ditemukan</h2><p>Gunakan menu workspace untuk membuka modul yang tersedia.</p><button className="button primary" onClick={() => navigate("/dashboard")}>Kembali ke ringkasan</button></section>
          )}
        </main>
      </div>
      {notice && <div className={`toast ${notice.kind}`} role="status">{notice.text}<button onClick={() => setNotice(null)} aria-label="Tutup notifikasi">×</button></div>}
    </div>
  );
}

function PageHeader({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="page-header"><div><p className="eyebrow">LAUNDRYKU / WORKSPACE</p><h1>{title}</h1><p className="muted">{description}</p></div>{action}</div>;
}

function AccessDenied() {
  return <section className="panel state-box error-state"><div className="state-icon">!</div><strong>Akses tidak tersedia</strong><p>Akun Anda tidak memiliki izin untuk membuka halaman ini. Hubungi administrator perusahaan jika akses diperlukan.</p></section>;
}

function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="state-box error-state" role="alert"><div className="state-icon">!</div><strong>Data belum dapat dimuat</strong><p>{message}</p><button className="button secondary" onClick={onRetry}>Coba lagi</button></div>;
}

function Dashboard({ onNavigate, outletId }: { onNavigate: (path: string) => void; outletId: string }) {
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [reportError, setReportError] = useState("");
  const [ordersError, setOrdersError] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const outletQuery = outletId ? `?outletId=${encodeURIComponent(outletId)}` : "";
    const [reportResult, orderResult] = await Promise.allSettled([
      apiGet<ReportSummary>(`/api/v1/reports/summary${outletQuery}`),
      apiGet<Order[]>(`/api/v1/orders${outletQuery}`)
    ]);
    if (reportResult.status === "fulfilled") {
      setSummary(reportResult.value);
      setReportError("");
    } else {
      setSummary(null);
      setReportError(errorText(reportResult.reason));
    }
    if (orderResult.status === "fulfilled") {
      setOrders(orderResult.value.slice(0, 5));
      setOrdersError("");
    } else {
      setOrders([]);
      setOrdersError(errorText(orderResult.reason));
    }
    if (reportResult.status === "rejected" && orderResult.status === "rejected") {
      setError(errorText(reportResult.reason));
    }
    setLoading(false);
  }, [outletId]);
  useEffect(() => { void load(); }, [load]);

  return <>
    <PageHeader title="Ringkasan operasional" description="Pantau performa usaha dan aktivitas pesanan terbaru." action={<button className="button secondary" onClick={() => void load()}>↻ Perbarui</button>} />
    {loading ? <div className="loading-panel">Mengambil data operasional...</div> : error ? <LoadError message={error} onRetry={() => void load()} /> : <>
      <div className="metric-grid">
        <MetricCard label="Total pesanan" value={summary ? String(summary.totalOrders) : "—"} helper="Pesanan aktif di tenant" icon="▤" />
        <MetricCard label="Nilai total pesanan" value={summary ? money(summary.revenue) : "Tidak tersedia"} helper="Jumlah nilai order, termasuk belum dibayar" icon="↗" />
        <MetricCard label="Pembayaran terkonfirmasi" value={summary ? money(summary.confirmedPayments) : "Tidak tersedia"} helper="Pembayaran berstatus confirmed" icon="✓" />
        <MetricCard label="Sisa pembayaran" value={summary ? money(summary.outstandingPayments) : "Tidak tersedia"} helper="Saldo terutang pelanggan" icon="◷" />
      </div>
      {reportError && <p className="inline-message error" role="status">Ringkasan laporan tidak tersedia: {reportError}</p>}
      <section className="panel quick-actions">
        <div><p className="eyebrow">AKSI CEPAT</p><h2>Mulai pekerjaan berikutnya</h2><p className="muted">Lanjutkan alur penerimaan pelanggan hingga pencatatan pembayaran.</p></div>
        <div className="quick-action-buttons">
          <button className="button primary" onClick={() => onNavigate("/orders")}>＋ Buat pesanan</button>
          <button className="button secondary" onClick={() => onNavigate("/customers")}>＋ Tambah pelanggan</button>
        </div>
      </section>
      <section className="panel table-panel">
        <div className="section-heading"><div><h2>Pesanan terbaru</h2><p className="muted">Data langsung dari API pesanan.</p></div><button className="text-button" onClick={() => onNavigate("/orders")}>Lihat semua →</button></div>
        {ordersError ? <p className="inline-message error" role="alert">{ordersError}</p> : orders.length === 0 ? <EmptyState title="Belum ada pesanan" description="Pesanan yang dibuat akan muncul di sini." action={<button className="button secondary" onClick={() => onNavigate("/orders")}>Buka pesanan</button>} /> : <OrderTable orders={orders} onOpen={(id) => onNavigate(`/orders/${id}`)} />}
      </section>
    </>}
  </>;
}

function MetricCard({ label, value, helper, icon }: { label: string; value: string; helper: string; icon: string }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><b>{icon}</b></div><strong>{value}</strong><small>{helper}</small></article>;
}

function Customers({ onNotice }: { onNotice: (notice: { text: string; kind: "success" | "error" }) => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Customer | null | "new">(null);
  const [viewing, setViewing] = useState<Customer | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : "";
      setCustomers(await apiGet<Customer[]>(`/api/v1/customers${query}`));
    } catch (cause) {
      setError(errorText(cause));
    } finally {
      setLoading(false);
    }
  }, [search]);
  useEffect(() => { void load(); }, [load]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const form = dataForm(event);
    const payload = {
      fullName: String(form.get("fullName") ?? ""),
      phone: String(form.get("phone") ?? ""),
      email: String(form.get("email") || "") || undefined,
      notes: String(form.get("notes") || "") || undefined
    };
    try {
      if (editing && editing !== "new") {
        await apiPatch(`/api/v1/customers/${editing.id}`, payload);
        onNotice({ text: "Perubahan pelanggan berhasil disimpan.", kind: "success" });
      } else {
        await apiPost("/api/v1/customers", payload);
        onNotice({ text: "Pelanggan berhasil ditambahkan.", kind: "success" });
      }
      setEditing(null);
      setViewing(null);
      await load();
    } catch (cause) {
      onNotice({ text: errorText(cause), kind: "error" });
    } finally {
      setSaving(false);
    }
  }

  return <>
    <PageHeader title="Pelanggan" description="Kelola profil dan informasi kontak pelanggan." action={<button className="button primary" onClick={() => setEditing("new")}>＋ Pelanggan baru</button>} />
    <section className="panel table-panel">
      <div className="table-toolbar">
        <label className="search-field"><span aria-hidden="true">⌕</span><input aria-label="Cari pelanggan" placeholder="Cari nama atau nomor telepon" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <span className="result-count">{customers.length} pelanggan</span>
      </div>
      {loading ? <div className="loading-panel">Memuat daftar pelanggan...</div> : error ? <LoadError message={error} onRetry={() => void load()} /> : customers.length === 0 ? <EmptyState title={search ? "Tidak ada hasil" : "Belum ada pelanggan"} description={search ? "Coba kata kunci lain." : "Tambahkan pelanggan untuk mulai membuat pesanan."} action={!search ? <button className="button primary" onClick={() => setEditing("new")}>＋ Tambah pelanggan</button> : undefined} /> : (
        <div className="table-scroll"><table><thead><tr><th>Pelanggan</th><th>Kode</th><th>Telepon</th><th>Email</th><th>Terdaftar</th><th></th></tr></thead><tbody>
          {customers.map((customer) => <tr key={customer.id}>
            <td><button className="table-primary" onClick={() => setViewing(customer)}>{customer.fullName}</button></td>
            <td><span className="code-chip">{customer.code}</span></td><td>{customer.phone}</td><td>{customer.email || "—"}</td><td>{dateTime(customer.createdAt)}</td>
            <td><button className="text-button" onClick={() => setEditing(customer)}>Ubah</button></td>
          </tr>)}
        </tbody></table></div>
      )}
    </section>
    {editing && <Modal title={editing === "new" ? "Tambah pelanggan" : "Ubah pelanggan"} onClose={() => setEditing(null)}>
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        <TextField label="Nama lengkap" name="fullName" required defaultValue={editing === "new" ? "" : editing.fullName} />
        <TextField label="Nomor telepon" name="phone" required defaultValue={editing === "new" ? "" : editing.phone} />
        <TextField label="Email (opsional)" name="email" type="email" defaultValue={editing === "new" ? "" : editing.email ?? ""} />
        <label className="field"><span>Catatan (opsional)</span><textarea name="notes" rows={3} defaultValue={editing === "new" ? "" : editing.notes ?? ""} /></label>
        <div className="modal-actions"><button className="button secondary" type="button" onClick={() => setEditing(null)}>Batal</button><button className="button primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan pelanggan"}</button></div>
      </form>
    </Modal>}
    {viewing && <Modal title="Detail pelanggan" onClose={() => setViewing(null)}>
      <div className="detail-list"><DetailRow label="Nama" value={viewing.fullName} /><DetailRow label="Kode" value={viewing.code} /><DetailRow label="Telepon" value={viewing.phone} /><DetailRow label="Email" value={viewing.email || "—"} /><DetailRow label="Terdaftar" value={dateTime(viewing.createdAt)} /><DetailRow label="Catatan" value={viewing.notes || "—"} /></div>
      <div className="modal-actions"><button className="button secondary" onClick={() => setViewing(null)}>Tutup</button><button className="button primary" onClick={() => { setEditing(viewing); setViewing(null); }}>Ubah data</button></div>
      <p className="form-hint">Endpoint detail terpisah dan penghapusan pelanggan belum tersedia di backend.</p>
    </Modal>}
  </>;
}

function Services({ onNotice }: { onNotice: (notice: { text: string; kind: "success" | "error" }) => void }) {
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Service | null | "new">(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try { setServices(await apiGet<Service[]>("/api/v1/services")); }
    catch (cause) { setError(errorText(cause)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = services.filter((service) => `${service.name} ${service.code}`.toLowerCase().includes(search.toLowerCase()));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    const form = dataForm(event);
    const payload = {
      code: String(form.get("code") ?? "").trim().toUpperCase(),
      name: String(form.get("name") ?? "").trim(),
      pricingMode: String(form.get("pricingMode")) as Service["pricingMode"],
      unitPrice: Number(form.get("unitPrice")),
      minimumWeight: Number(form.get("minimumWeight") || 0),
      estimatedMinutes: Number(form.get("estimatedMinutes")),
      isAvailable: form.get("isAvailable") === "on"
    };
    try {
      if (editing && editing !== "new") {
        await apiPatch(`/api/v1/services/${editing.id}`, payload);
        onNotice({ text: "Layanan berhasil diperbarui.", kind: "success" });
      } else {
        await apiPost("/api/v1/services", payload);
        onNotice({ text: "Layanan berhasil ditambahkan.", kind: "success" });
      }
      setEditing(null);
      await load();
    } catch (cause) {
      onNotice({ text: errorText(cause), kind: "error" });
    } finally { setSaving(false); }
  }

  return <>
    <PageHeader title="Layanan & harga" description="Atur katalog layanan dan tarif yang digunakan saat membuat pesanan." action={<button className="button primary" onClick={() => setEditing("new")}>＋ Tambah layanan</button>} />
    <section className="panel table-panel">
      <div className="table-toolbar"><label className="search-field"><span aria-hidden="true">⌕</span><input aria-label="Cari layanan" placeholder="Cari nama atau kode layanan" value={search} onChange={(event) => setSearch(event.target.value)} /></label><span className="result-count">{filtered.length} layanan</span></div>
      {loading ? <div className="loading-panel">Memuat katalog layanan...</div> : error ? <LoadError message={error} onRetry={() => void load()} /> : filtered.length === 0 ? <EmptyState title={search ? "Tidak ada hasil" : "Belum ada layanan"} description={search ? "Coba kata kunci lain." : "Tambahkan layanan sebelum membuat pesanan."} action={!search ? <button className="button primary" onClick={() => setEditing("new")}>＋ Tambah layanan</button> : undefined} /> : (
        <div className="table-scroll"><table><thead><tr><th>Layanan</th><th>Kode</th><th>Model harga</th><th>Tarif</th><th>Estimasi</th><th>Status</th><th></th></tr></thead><tbody>
          {filtered.map((service) => <tr key={service.id}><td><strong>{service.name}</strong></td><td><span className="code-chip">{service.code}</span></td><td>{service.pricingMode === "WEIGHT" ? "Per kilogram" : "Per item"}</td><td>{money(service.unitPrice)}{service.pricingMode === "WEIGHT" ? " / kg" : " / item"}</td><td>{service.estimatedMinutes} menit</td><td><StatusBadge status={service.isAvailable ? "AVAILABLE" : "UNAVAILABLE"} /></td><td><button className="text-button" onClick={() => setEditing(service)}>Ubah</button></td></tr>)}
        </tbody></table></div>
      )}
    </section>
    {editing && <Modal title={editing === "new" ? "Tambah layanan" : "Ubah layanan"} onClose={() => setEditing(null)}>
      <form className="form-stack" onSubmit={(event) => void submit(event)}>
        <TextField label="Kode layanan" name="code" required defaultValue={editing === "new" ? "" : editing.code} />
        <TextField label="Nama layanan" name="name" required defaultValue={editing === "new" ? "" : editing.name} />
        <label className="field"><span>Model harga</span><select name="pricingMode" defaultValue={editing === "new" ? "WEIGHT" : editing.pricingMode}><option value="WEIGHT">Berdasarkan berat (kg)</option><option value="ITEM">Berdasarkan item</option></select></label>
        <TextField label="Tarif (IDR)" name="unitPrice" type="number" min={0} step={0.01} required defaultValue={editing === "new" ? undefined : editing.unitPrice} />
        <TextField label="Berat minimum (kg)" name="minimumWeight" type="number" min={0} step={0.01} defaultValue={editing === "new" ? 0 : editing.minimumWeight} />
        <TextField label="Estimasi waktu (menit)" name="estimatedMinutes" type="number" min={1} required defaultValue={editing === "new" ? 60 : editing.estimatedMinutes} />
        <label className="check-field"><input name="isAvailable" type="checkbox" defaultChecked={editing === "new" ? true : editing.isAvailable} />Layanan tersedia untuk pesanan baru</label>
        <div className="modal-actions"><button className="button secondary" type="button" onClick={() => setEditing(null)}>Batal</button><button className="button primary" type="submit" disabled={saving}>{saving ? "Menyimpan..." : "Simpan layanan"}</button></div>
      </form>
      <p className="form-hint">Harga khusus outlet dapat diatur di backend, tetapi belum tersedia melalui antarmuka ini. Penghapusan layanan tidak didukung API.</p>
    </Modal>}
  </>;
}

function Orders({
  selectedOrderId,
  outletId,
  outlets,
  onNavigate,
  onNotice
}: {
  selectedOrderId?: string;
  outletId: string;
  outlets: Outlet[];
  onNavigate: (path: string) => void;
  onNotice: (notice: { text: string; kind: "success" | "error" }) => void;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [catalogError, setCatalogError] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pageNumber, setPageNumber] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [paymentLoading, setPaymentLoading] = useState(false);
  const [transitionLoading, setTransitionLoading] = useState(false);
  const [discount, setDiscount] = useState(0);
  const [lines, setLines] = useState([{ serviceId: "", quantity: 1, weight: 1 }]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = outletId ? `?outletId=${encodeURIComponent(outletId)}` : "";
      const [orderResult, customerResult, serviceResult] = await Promise.allSettled([
        apiGet<Order[]>(`/api/v1/orders${query}`),
        apiGet<Customer[]>("/api/v1/customers"),
        apiGet<Service[]>("/api/v1/services")
      ]);
      if (orderResult.status === "rejected") throw orderResult.reason;
      setOrders(orderResult.value);
      setCustomers(customerResult.status === "fulfilled" ? customerResult.value : []);
      setServices(serviceResult.status === "fulfilled"
        ? serviceResult.value.filter((service) => service.isAvailable)
        : []);
      const missingCatalog = [
        customerResult.status === "rejected" ? errorText(customerResult.reason) : "",
        serviceResult.status === "rejected" ? errorText(serviceResult.reason) : ""
      ].filter(Boolean);
      setCatalogError(missingCatalog.join(" · "));
    } catch (cause) {
      setError(errorText(cause));
    } finally { setLoading(false); }
  }, [outletId]);
  useEffect(() => { void load(); }, [load]);

  const selectedOrder = orders.find((order) => order.id === selectedOrderId);
  useEffect(() => {
    if (!selectedOrderId) { setPayments([]); return; }
    let active = true;
    apiGet<Payment[]>(`/api/v1/payments/orders/${selectedOrderId}`)
      .then((result) => { if (active) setPayments(result); })
      .catch((cause: unknown) => { if (active) onNotice({ text: errorText(cause), kind: "error" }); });
    return () => { active = false; };
  }, [selectedOrderId, orders, onNotice]);

  const filteredOrders = orders.filter((order) =>
    `${order.orderNumber} ${order.customer.fullName} ${order.customer.phone}`.toLowerCase().includes(search.toLowerCase())
  );
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const pageOrders = filteredOrders.slice((pageNumber - 1) * pageSize, pageNumber * pageSize);
  const selectedOutlet = outlets.find((item) => item.id === outletId);

  const estimatedSubtotal = useMemo(() => lines.reduce((sum, line) => {
    const service = services.find((item) => item.id === line.serviceId);
    if (!service) return sum;
    const amount = Number(service.unitPrice) * (service.pricingMode === "WEIGHT" ? line.weight : line.quantity);
    return sum + (Number.isFinite(amount) ? amount : 0);
  }, 0), [lines, services]);

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!outletId) {
      onNotice({ text: "Pilih atau siapkan outlet yang dapat diakses sebelum membuat pesanan.", kind: "error" });
      return;
    }
    setSaving(true);
    const form = dataForm(event);
    const validLines = lines.filter((line) => line.serviceId);
    try {
      const created = await apiPost<Order>("/api/v1/orders", {
        outletId,
        customerId: form.get("customerId"),
        lines: validLines.map((line) => ({ serviceId: line.serviceId, quantity: line.quantity, weight: line.weight })),
        discountAmount: Number(form.get("discountAmount") || 0),
        notes: form.get("notes") || undefined
      });
      setCreating(false);
      setLines([{ serviceId: "", quantity: 1, weight: 1 }]);
      setDiscount(0);
      await load();
      onNavigate(`/orders/${created.id}`);
      onNotice({ text: `Pesanan ${created.orderNumber} berhasil dibuat.`, kind: "success" });
    } catch (cause) {
      onNotice({ text: errorText(cause), kind: "error" });
    } finally { setSaving(false); }
  }

  async function recordPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedOrder) return;
    setPaymentLoading(true);
    const formElement = event.currentTarget;
    const form = dataForm(event);
    const payload = {
      amount: Number(form.get("amount")),
      method: paymentMethod,
      reference: String(form.get("reference") || "") || undefined,
      idempotencyKey: window.crypto?.randomUUID?.() ?? `web-${Date.now()}-${Math.random().toString(36).slice(2)}`
    };
    try {
      await apiPost(`/api/v1/payments/orders/${selectedOrder.id}`, payload);
      formElement.reset();
      setPaymentMethod("CASH");
      await reloadOrderData();
      onNotice({ text: "Pembayaran dicatat sebagai pending. Konfirmasikan setelah transaksi diterima.", kind: "success" });
    } catch (cause) {
      onNotice({ text: errorText(cause), kind: "error" });
    } finally { setPaymentLoading(false); }
  }

  async function reloadOrderData() {
    const query = outletId ? `?outletId=${encodeURIComponent(outletId)}` : "";
    const [orderData, paymentData] = await Promise.all([
      apiGet<Order[]>(`/api/v1/orders${query}`),
      selectedOrderId ? apiGet<Payment[]>(`/api/v1/payments/orders/${selectedOrderId}`) : Promise.resolve([])
    ]);
    setOrders(orderData);
    setPayments(paymentData);
  }

  async function confirmPayment(payment: Payment) {
    if (!window.confirm(`Konfirmasi pembayaran ${money(payment.amount)}? Pastikan dana telah diterima.`)) return;
    setPaymentLoading(true);
    try {
      await apiPost(`/api/v1/payments/${payment.id}/confirm`);
      await reloadOrderData();
      onNotice({ text: "Konfirmasi pembayaran berhasil dicatat oleh API.", kind: "success" });
    } catch (cause) { onNotice({ text: errorText(cause), kind: "error" }); }
    finally { setPaymentLoading(false); }
  }

  async function transition(status: string) {
    if (!selectedOrder) return;
    setTransitionLoading(true);
    try {
      await apiPost(`/api/v1/orders/${selectedOrder.id}/transitions`, {
        status,
        expectedVersion: selectedOrder.version
      });
      await load();
      onNotice({ text: `Status pesanan diperbarui menjadi ${statusNames[status] ?? status}.`, kind: "success" });
    } catch (cause) { onNotice({ text: errorText(cause), kind: "error" }); }
    finally { setTransitionLoading(false); }
  }

  if (selectedOrderId) {
    if (loading) return <><PageHeader title="Detail pesanan" description="Memuat data order dan pembayaran." /><div className="loading-panel">Memuat detail pesanan...</div></>;
    if (error) return <><PageHeader title="Detail pesanan" description="Data pesanan dari API." /><LoadError message={error} onRetry={() => void load()} /></>;
    if (!selectedOrder) return <><PageHeader title="Pesanan tidak ditemukan" description="Pesanan mungkin tidak tersedia pada outlet terpilih." /><button className="button secondary" onClick={() => onNavigate("/orders")}>← Kembali ke pesanan</button></>;
    const transitions = orderTransitions[selectedOrder.status] ?? [];
    return <>
      <PageHeader title={selectedOrder.orderNumber} description={`Diterima ${dateTime(selectedOrder.receivedAt)} · ${selectedOrder.customer.fullName}`} action={<><button className="button secondary" onClick={() => window.print()}>Cetak ringkasan</button><button className="button secondary" onClick={() => onNavigate("/orders")}>← Semua pesanan</button></>} />
      <div className="order-detail-grid">
        <section className="panel detail-main">
          <div className="section-heading"><div><p className="eyebrow">RINCIAN PESANAN</p><h2>Layanan</h2></div><StatusBadge status={selectedOrder.status} /></div>
          <div className="table-scroll"><table><thead><tr><th>Layanan</th><th>Jumlah</th><th>Tarif</th><th>Total</th></tr></thead><tbody>{selectedOrder.lines.map((line, index) => <tr key={line.id ?? index}><td>{line.serviceNameSnapshot}</td><td>{line.pricingModeSnapshot === "WEIGHT" ? `${line.weight} kg` : `${line.quantity} item`}</td><td>{money(line.unitPriceSnapshot)}</td><td>{money(line.lineTotal)}</td></tr>)}</tbody></table></div>
          <div className="totals-box"><DetailRow label="Subtotal" value={money(selectedOrder.subtotal)} /><DetailRow label="Diskon" value={`− ${money(selectedOrder.discountAmount)}`} /><DetailRow label="Biaya tambahan" value={money(selectedOrder.additionalChargeAmount)} /><DetailRow label="Pajak" value={money(selectedOrder.taxAmount)} /><DetailRow label="Total" value={money(selectedOrder.totalAmount)} strong /></div>
          <div className="payment-balance"><div><span>Dibayar</span><strong>{money(selectedOrder.paidAmount)}</strong></div><div><span>Sisa tagihan</span><strong>{money(selectedOrder.outstandingAmount)}</strong></div></div>
          {transitions.length > 0 && <div className="transition-box"><h3>Perbarui tahap pengerjaan</h3><div className="transition-actions">{transitions.map((status) => <button key={status} className={status === "CANCELLED" ? "button danger" : "button secondary"} disabled={transitionLoading} onClick={() => {
            if (status === "CANCELLED" && !window.confirm("Batalkan pesanan ini?")) return;
            void transition(status);
          }}>{status === "CANCELLED" ? "Batalkan" : statusNames[status]}</button>)}</div><p className="form-hint">API memvalidasi transisi dan versi order sebelum perubahan disimpan.</p></div>}
          <p className="form-hint">Riwayat status lengkap tidak memiliki endpoint baca tersendiri; status terkini berasal dari API pesanan.</p>
        </section>
        <aside className="detail-aside">
          <section className="panel customer-summary"><p className="eyebrow">PELANGGAN</p><h2>{selectedOrder.customer.fullName}</h2><p>{selectedOrder.customer.phone}</p><p>{selectedOrder.customer.email || "Email belum diisi"}</p><hr /><p className="eyebrow">OUTLET</p><strong>{selectedOrder.outlet.name}</strong></section>
          <section className="panel payments-panel"><div className="section-heading"><div><p className="eyebrow">PEMBAYARAN</p><h2>Catat pembayaran</h2></div></div>
            {Number(selectedOrder.outstandingAmount) > 0 ? <form className="form-stack compact-form" onSubmit={(event) => void recordPayment(event)}>
              <TextField label="Nominal (IDR)" name="amount" type="number" min={0.01} step={0.01} required defaultValue={selectedOrder.outstandingAmount} />
              <label className="field"><span>Metode</span><select value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="CASH">Tunai</option><option value="BANK_TRANSFER">Transfer bank</option><option value="QRIS">QRIS</option></select></label>
              <TextField label="Referensi (opsional)" name="reference" />
              <button className="button primary wide" type="submit" disabled={paymentLoading}>{paymentLoading ? "Mencatat..." : "Catat pembayaran"}</button>
              <p className="form-hint">Pembayaran dibuat pending. Konfirmasi hanya setelah dana benar-benar diterima. Gateway eksternal belum dikonfigurasi.</p>
            </form> : <div className="paid-notice">✓ Pesanan telah lunas</div>}
            <div className="payment-list">{payments.length === 0 ? <p className="muted">Belum ada pembayaran.</p> : payments.map((payment) => <div className="payment-item" key={payment.id}><div><strong>{money(payment.amount)}</strong><span>{payment.method.replace("_", " ")} · {dateTime(payment.createdAt)}</span></div><div className="payment-item-actions"><StatusBadge status={payment.status} />{payment.status === "PENDING" && <button className="text-button" disabled={paymentLoading} onClick={() => void confirmPayment(payment)}>Konfirmasi</button>}</div></div>)}</div>
          </section>
        </aside>
      </div>
      <div className="print-card"><h1>Laundryku · Ringkasan Pesanan</h1><h2>{selectedOrder.orderNumber}</h2><p>Pelanggan: {selectedOrder.customer.fullName} · {selectedOrder.customer.phone}</p><p>Outlet: {selectedOrder.outlet.name} · {dateTime(selectedOrder.receivedAt)}</p><p>Total: {money(selectedOrder.totalAmount)} · Terbayar: {money(selectedOrder.paidAmount)} · Sisa: {money(selectedOrder.outstandingAmount)}</p></div>
    </>;
  }

  return <>
    <PageHeader title="Pesanan" description="Terima pesanan, hitung tarif dari katalog, dan catat pembayaran." action={<button className="button primary" onClick={() => setCreating(true)}>＋ Buat pesanan</button>} />
    <section className="panel table-panel">
      <div className="table-toolbar"><label className="search-field"><span aria-hidden="true">⌕</span><input aria-label="Cari pesanan" placeholder="Cari nomor order, nama, atau telepon" value={search} onChange={(event) => { setSearch(event.target.value); setPageNumber(1); }} /></label><span className="result-count">{filteredOrders.length} pesanan{selectedOutlet ? ` · ${selectedOutlet.name}` : ""}</span></div>
      {loading ? <div className="loading-panel">Memuat pesanan...</div> : error ? <LoadError message={error} onRetry={() => void load()} /> : pageOrders.length === 0 ? <EmptyState title={search ? "Tidak ada hasil" : "Belum ada pesanan"} description={search ? "Coba kata kunci lain." : "Buat pesanan pertama untuk memulai alur operasional."} action={!search ? <button className="button primary" onClick={() => setCreating(true)}>＋ Buat pesanan</button> : undefined} /> : <OrderTable orders={pageOrders} onOpen={(id) => onNavigate(`/orders/${id}`)} />}
      {!loading && !error && filteredOrders.length > pageSize && <div className="pagination"><span>Halaman {pageNumber} dari {totalPages}</span><div><button className="button secondary" disabled={pageNumber <= 1} onClick={() => setPageNumber((value) => Math.max(1, value - 1))}>Sebelumnya</button><button className="button secondary" disabled={pageNumber >= totalPages} onClick={() => setPageNumber((value) => Math.min(totalPages, value + 1))}>Berikutnya</button></div></div>}
    </section>
    {creating && <Modal title="Buat pesanan baru" onClose={() => setCreating(false)}>
      {customers.length === 0 || services.length === 0 || outlets.length === 0 ? <div className="state-box"><strong>Data operasional belum siap</strong><p>Pesanan memerlukan minimal satu pelanggan, layanan tersedia, dan outlet yang dapat diakses.</p><div className="prerequisite-list"><span className={customers.length ? "complete" : ""}>Pelanggan {customers.length ? "tersedia" : "belum tersedia"}</span><span className={services.length ? "complete" : ""}>Layanan {services.length ? "tersedia" : "belum tersedia"}</span><span className={outlets.length ? "complete" : ""}>Outlet {outlets.length ? "tersedia" : "belum tersedia"}</span></div>{catalogError && <p className="inline-message error" role="alert">{catalogError}</p>}<button className="button secondary" onClick={() => setCreating(false)}>Tutup</button></div> : (
        <form className="form-stack" onSubmit={(event) => void createOrder(event)}>
          <label className="field"><span>Pelanggan</span><select name="customerId" required defaultValue=""><option value="" disabled>Pilih pelanggan</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.fullName} · {customer.phone}</option>)}</select></label>
          <div className="order-lines-heading"><strong>Layanan pesanan</strong><button className="text-button" type="button" onClick={() => setLines((current) => [...current, { serviceId: "", quantity: 1, weight: 1 }])}>＋ Tambah baris</button></div>
          {lines.map((line, index) => {
            const service = services.find((item) => item.id === line.serviceId);
            return <div className="order-line-editor" key={index}>
              <label className="field"><span>Layanan</span><select required value={line.serviceId} onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index ? { ...item, serviceId: event.target.value } : item))}><option value="" disabled>Pilih layanan</option>{services.map((item) => <option key={item.id} value={item.id}>{item.name} · {money(item.unitPrice)}{item.pricingMode === "WEIGHT" ? "/kg" : "/item"}</option>)}</select></label>
              {service?.pricingMode === "WEIGHT" ? <label className="field"><span>Berat (kg)</span><input type="number" min={Number(service.minimumWeight)} step="0.01" value={line.weight} onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index ? { ...item, weight: Number(event.target.value) } : item))} required /></label> :
                <label className="field"><span>Jumlah item</span><input type="number" min={1} step={1} value={line.quantity} onChange={(event) => setLines((current) => current.map((item, lineIndex) => lineIndex === index ? { ...item, quantity: Number(event.target.value) } : item))} required /></label>}
              <div className="line-total">{service ? money(Number(service.unitPrice) * (service.pricingMode === "WEIGHT" ? line.weight : line.quantity)) : "—"}</div>
              {lines.length > 1 && <button className="icon-button remove-line" type="button" aria-label={`Hapus baris ${index + 1}`} onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>×</button>}
            </div>;
          })}
          <label className="field"><span>Diskon (IDR)</span><input name="discountAmount" type="number" min={0} step={0.01} value={discount} onChange={(event) => setDiscount(Number(event.target.value))} /></label>
          <label className="field"><span>Catatan (opsional)</span><textarea name="notes" rows={2} /></label>
          <div className="order-total-preview"><span>Perkiraan total · tarif dasar</span><strong>{money(estimatedSubtotal - discount)}</strong><small>Outlet dapat memiliki tarif khusus. Total final dan saldo dihitung oleh server.</small></div>
          <div className="modal-actions"><button className="button secondary" type="button" onClick={() => setCreating(false)}>Batal</button><button className="button primary" type="submit" disabled={saving}>{saving ? "Membuat pesanan..." : "Buat pesanan"}</button></div>
        </form>
      )}
    </Modal>}
  </>;
}

function OrderTable({ orders, onOpen }: { orders: Order[]; onOpen: (id: string) => void }) {
  return <div className="table-scroll"><table><thead><tr><th>Pesanan</th><th>Pelanggan</th><th>Diterima</th><th>Status</th><th>Total</th><th>Sisa</th><th></th></tr></thead><tbody>{orders.map((order) => <tr key={order.id}><td><button className="table-primary" onClick={() => onOpen(order.id)}>{order.orderNumber}</button><small className="cell-subtitle">{order.outlet.name}</small></td><td>{order.customer.fullName}<small className="cell-subtitle">{order.customer.phone}</small></td><td>{dateTime(order.receivedAt)}</td><td><StatusBadge status={order.status} /></td><td>{money(order.totalAmount)}</td><td>{money(order.outstandingAmount)}</td><td><button className="text-button" onClick={() => onOpen(order.id)}>Detail →</button></td></tr>)}</tbody></table></div>;
}

function Reports({ outletId }: { outletId: string }) {
  const [summary, setSummary] = useState<ReportSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    const query = outletId ? `?outletId=${encodeURIComponent(outletId)}` : "";
    try { setSummary(await apiGet<ReportSummary>(`/api/v1/reports/summary${query}`)); }
    catch (cause) { setError(errorText(cause)); }
    finally { setLoading(false); }
  }, [outletId]);
  useEffect(() => { void load(); }, [load]);
  return <>
    <PageHeader title="Laporan" description="Ringkasan metrik yang disediakan oleh reporting API." action={<button className="button secondary" onClick={() => void load()}>↻ Perbarui</button>} />
    {loading ? <div className="loading-panel">Mengambil ringkasan laporan...</div> : error ? <LoadError message={error} onRetry={() => void load()} /> : summary && <>
      <div className="metric-grid">
        <MetricCard label="Total pesanan" value={String(summary.totalOrders)} helper="Dalam cakupan akses akun" icon="▤" />
        <MetricCard label="Nilai total pesanan" value={money(summary.revenue)} helper="Jumlah nilai order, termasuk belum dibayar" icon="↗" />
        <MetricCard label="Pembayaran terkonfirmasi" value={money(summary.confirmedPayments)} helper="Data pembayaran confirmed" icon="✓" />
        <MetricCard label="Pembayaran terutang" value={money(summary.outstandingPayments)} helper="Outstanding order" icon="◷" />
      </div>
      <section className="panel report-note"><div className="metric-icon">i</div><div><h2>Ruang lingkup laporan</h2><p>API saat ini menyediakan satu ringkasan agregat tenant/outlet. Filter tanggal, tren waktu, ekspor, laporan laba-rugi, dan laporan transaksi belum tersedia pada backend.</p></div></section>
    </>}
  </>;
}

function EmptyState({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return <div className="empty-state"><div className="empty-illustration">⌕</div><h3>{title}</h3><p>{description}</p>{action}</div>;
}

function DetailRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return <div className={`detail-row ${strong ? "strong" : ""}`}><span>{label}</span><strong>{value}</strong></div>;
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();
  const tone = ["confirmed", "available", "completed", "ready_for_pickup"].includes(normalized) ? "green" :
    ["pending", "order_received", "sorting", "washing", "drying", "ironing", "quality_control", "packaging"].includes(normalized) ? "blue" :
      ["cancelled", "refunded", "unavailable"].includes(normalized) ? "gray" : "amber";
  return <span className={`status-badge ${tone}`}>{statusNames[status] ?? status.replace(/_/g, " ")}</span>;
}
