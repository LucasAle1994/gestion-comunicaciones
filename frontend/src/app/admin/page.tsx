import Link from "next/link";

const modules = [
  { title: "Campañas y contenidos", description: "Planificación de campañas y gestión de piezas de comunicación.", status: "En preparación", icon: "▤" },
];

export default function AdminHomePage() {
  return (
    <section className="dashboard-page">
      <div className="dashboard-heading">
        <div><p className="overline">Panel de trabajo</p><h1>Inicio</h1><p className="page-description">Resumen del trabajo y accesos principales.</p></div>
        
      </div>
      <section className="dashboard-welcome" aria-labelledby="welcome-title">
        <div><p className="dashboard-kicker">GESTIÓN DE COMUNICACIONES</p><h2 id="welcome-title">Organizá el trabajo del equipo</h2><p>Consultá las actividades, revisá solicitudes y mantené la agenda al día desde un solo lugar.</p></div>
        <div className="welcome-mark" aria-hidden="true">IC</div>
      </section>
      <div className="dashboard-section-heading"><h2>Áreas de trabajo</h2><p>Accedé a los módulos disponibles para organizar el trabajo del ministerio.</p></div>
      <div className="module-grid">
        <article className="module-card module-card-active"><div className="module-card-top"><span className="module-icon" aria-hidden="true">↗</span><span className="module-status module-status-ready">Disponible</span></div><h3>Solicitudes de difusión</h3><p>Recepción de pedidos, evaluación, asignación y seguimiento de trabajos de comunicación.</p><Link className="module-link" href="/admin/solicitudes">Abrir solicitudes <span aria-hidden="true">→</span></Link></article>
        <article className="module-card module-card-active"><div className="module-card-top"><span className="module-icon" aria-hidden="true">▥</span><span className="module-status module-status-ready">Disponible</span></div><h3>Departamentos</h3><p>Directorio privado, responsables, contactos y notas internas para organizar la coordinación.</p><Link className="module-link" href="/admin/departamentos">Abrir departamentos <span aria-hidden="true">→</span></Link></article>
        <article className="module-card module-card-active"><div className="module-card-top"><span className="module-icon" aria-hidden="true">▦</span><span className="module-status module-status-ready">Disponible</span></div><h3>Actividades</h3><p>Registro de eventos por departamento, fechas, estados y seguimiento.</p><Link className="module-link" href="/admin/actividades">Abrir actividades <span aria-hidden="true">→</span></Link></article>
        <article className="module-card module-card-active"><div className="module-card-top"><span className="module-icon" aria-hidden="true">▣</span><span className="module-status module-status-ready">Disponible</span></div><h3>Calendario</h3><p>Agenda mensual y semanal, eventos institucionales y recordatorios personales automáticos.</p><Link className="module-link" href="/admin/calendario">Abrir calendario <span aria-hidden="true">→</span></Link></article>
        {modules.map((module) => <article className="module-card" key={module.title}><div className="module-card-top"><span className="module-icon" aria-hidden="true">{module.icon}</span><span className="module-status">{module.status}</span></div><h3>{module.title}</h3><p>{module.description}</p></article>)}
        <article className="module-card module-card-active"><div className="module-card-top"><span className="module-icon" aria-hidden="true">♙</span><span className="module-status module-status-ready">Disponible</span></div><h3>Usuarios y permisos</h3><p>Administración de cuentas y accesos de quienes colaboran con Comunicaciones.</p><Link className="module-link" href="/admin/usuarios">Ir a usuarios <span aria-hidden="true">→</span></Link></article>
      </div>
      <p className="dashboard-footnote">Uso interno del equipo de Comunicaciones.</p>
    </section>
  );
}
