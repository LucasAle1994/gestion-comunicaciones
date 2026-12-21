"use client";

import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { apiRequest, logout } from "@/lib/api-client";
import type { ApiUser } from "@/lib/api-client";

export default function AdminLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [user, setUser] = useState<ApiUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let active = true;
    apiRequest<{ user: ApiUser }>("auth/me")
      .then((result) => { if (active) setUser(result.user); })
      .catch(() => {
        if (active) router.replace(`/ingresar?next=${encodeURIComponent(pathname)}`);
      })
      .finally(() => { if (active) setChecking(false); });
    return () => { active = false; };
  }, [pathname, router]);

  async function handleLogout() {
    setLoggingOut(true);
    try { await logout(); } finally { router.replace("/ingresar"); }
  }

  if (checking || !user) {
    return <main className="auth-loading"><span className="loading-indicator" aria-hidden="true" /><p>Verificando sesión…</p></main>;
  }

  return (
    <div className="admin-shell">
      <aside className="admin-sidebar">
        <Link className="admin-brand" href="/admin" aria-label="Ir al inicio del panel">
          <span className="brand-mark brand-mark-small">IC</span>
          <span><strong>Comunicaciones</strong><small>Gestión interna</small></span>
        </Link>
        <div className="sidebar-section-label">GENERAL</div>
        <nav className="sidebar-nav" aria-label="Navegación principal">
          <Link className={pathname === "/admin" ? "sidebar-link active" : "sidebar-link"} href="/admin"><span aria-hidden="true">⌂</span> Resumen</Link>
        </nav>
        <div className="sidebar-section-label">GESTIÓN</div>
        <nav className="sidebar-nav" aria-label="Gestión">
          <Link className={pathname.startsWith("/admin/solicitudes") ? "sidebar-link active" : "sidebar-link"} href="/admin/solicitudes"><span aria-hidden="true">↗</span> Solicitudes</Link>
          <Link className={pathname.startsWith("/admin/actividades") ? "sidebar-link active" : "sidebar-link"} href="/admin/actividades"><span aria-hidden="true">▦</span> Actividades</Link>
          <Link className={pathname.startsWith("/admin/calendario") ? "sidebar-link active" : "sidebar-link"} href="/admin/calendario"><span aria-hidden="true">▣</span> Calendario</Link>
          <Link className={pathname.startsWith("/admin/departamentos") ? "sidebar-link active" : "sidebar-link"} href="/admin/departamentos"><span aria-hidden="true">▥</span> Departamentos</Link>
          <Link className={pathname.startsWith("/admin/usuarios") ? "sidebar-link active" : "sidebar-link"} href="/admin/usuarios"><span aria-hidden="true">♙</span> Usuarios</Link>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-user"><span className="user-avatar">{user.displayName.slice(0, 1).toUpperCase()}</span><span className="sidebar-user-copy"><strong>{user.displayName}</strong><small>{user.email}</small></span></div>
          <button className="sidebar-logout" onClick={handleLogout} disabled={loggingOut}>{loggingOut ? "Cerrando…" : "Cerrar sesión"}</button>
        </div>
      </aside>
      <div className="admin-main">
        <header className="admin-topbar">
          <span>{pathname === "/admin" ? "Inicio" : pathname.startsWith("/admin/departamentos") ? "Departamentos" : pathname.startsWith("/admin/solicitudes") ? "Solicitudes de difusión" : pathname.startsWith("/admin/actividades") ? "Actividades" : pathname.startsWith("/admin/calendario") ? "Calendario" : "Administración"}</span>
          <span className="topbar-user">{user.displayName}</span>
        </header>
        <main className="admin-content">{children}</main>
      </div>
    </div>
  );
}
