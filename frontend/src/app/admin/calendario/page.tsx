"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";

type EventStatus = "scheduled" | "planned" | "confirmed" | "completed" | "cancelled";
type CalendarView = "month" | "week";
interface CalendarEvent {
  id: string;
  title: string;
  description: string | null;
  startsAt: string;
  endsAt: string | null;
  allDay: boolean;
  location: string | null;
  category: string | null;
  status: EventStatus;
  source: null | {
    type: "activity" | "diffusion_request";
    id: string;
    occurrenceId?: string;
    title: string;
    department?: { id: string; name: string } | null;
  };
  createdBy: { id: string; displayName: string };
}
interface CalendarNotification {
  id: string;
  title: string;
  message: string;
  readAt: string | null;
  createdAt: string;
  event: { id: string; title: string; startsAt: string } | null;
}
interface CalendarReminder {
  id: string;
  event: { id: string; title: string; startsAt: string };
  scheduledAt: string;
  status: "scheduled" | "cancelled";
}
interface EventForm {
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  allDay: boolean;
  location: string;
  category: string;
}
const emptyForm: EventForm = {
  title: "", description: "", startsAt: "", endsAt: "", allDay: false, location: "", category: "",
};
const statusLabels: Record<EventStatus, string> = {
  scheduled: "Programado", planned: "En planificación", confirmed: "Confirmada",
  completed: "Realizado", cancelled: "Cancelado",
};

function localInput(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}
function iso(value: string): string { return new Date(value).toISOString(); }
function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}
function startOfWeek(date: Date): Date {
  const copy = startOfDay(date);
  copy.setDate(copy.getDate() - ((copy.getDay() + 6) % 7));
  return copy;
}
function addDays(date: Date, amount: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + amount);
  return copy;
}
function sameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}
function dateKey(date: Date): string {
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
}
function formatDate(value: string, withTime = true): string {
  return new Intl.DateTimeFormat("es-AR", withTime
    ? { dateStyle: "medium", timeStyle: "short" }
    : { dateStyle: "medium" }).format(new Date(value));
}
function monthLabel(date: Date): string {
  return new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric" }).format(date);
}

export default function CalendarPage() {
  const router = useRouter();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [reminders, setReminders] = useState<CalendarReminder[]>([]);
  const [notifications, setNotifications] = useState<CalendarNotification[]>([]);
  const [view, setView] = useState<CalendarView>("month");
  const [anchor, setAnchor] = useState(() => new Date());
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [departmentFilter, setDepartmentFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<"all" | EventStatus>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CalendarEvent | null>(null);
  const [form, setForm] = useState<EventForm>(emptyForm);
  const [reminderInputs, setReminderInputs] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const [eventResult, reminderResult, notificationResult] = await Promise.all([
      apiRequest<CalendarEvent[]>("admin/calendar/events"),
      apiRequest<CalendarReminder[]>("admin/calendar/reminders/mine"),
      apiRequest<CalendarNotification[]>("admin/calendar/notifications/mine"),
    ]);
    setEvents(eventResult);
    setReminders(reminderResult);
    setNotifications(notificationResult);
  }, []);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<CalendarEvent[]>("admin/calendar/events"),
      apiRequest<CalendarReminder[]>("admin/calendar/reminders/mine"),
      apiRequest<CalendarNotification[]>("admin/calendar/notifications/mine"),
    ]).then(([eventResult, reminderResult, notificationResult]) => {
      if (active) { setEvents(eventResult); setReminders(reminderResult); setNotifications(notificationResult); }
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiError ? cause.message : "No se pudo cargar el calendario.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void load().catch((cause: unknown) => {
        setError(cause instanceof ApiError ? cause.message : "No se pudieron actualizar las notificaciones.");
      });
    }, 30000);
    return () => window.clearInterval(interval);
  }, [load]);

  const categories = useMemo(() => Array.from(new Set(events.map((event) => event.category).filter((value): value is string => Boolean(value)))).sort(), [events]);
  const departments = useMemo(() => {
    const unique = new Map<string, string>();
    for (const event of events) {
      if (event.source?.department) unique.set(event.source.department.id, event.source.department.name);
    }
    return Array.from(unique, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name, "es"));
  }, [events]);
  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return events.filter((event) => {
      const matchesText = !query || [event.title, event.description ?? "", event.location ?? "", event.category ?? "", event.source?.department?.name ?? ""].some((value) => value.toLocaleLowerCase().includes(query));
      return matchesText && (categoryFilter === "all" || event.category === categoryFilter) && (departmentFilter === "all" || event.source?.department?.id === departmentFilter) && (statusFilter === "all" || event.status === statusFilter);
    });
  }, [events, search, categoryFilter, departmentFilter, statusFilter]);

  const days = useMemo(() => {
    if (view === "week") return Array.from({ length: 7 }, (_, index) => addDays(startOfWeek(anchor), index));
    const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
    const gridStart = startOfWeek(first);
    return Array.from({ length: 42 }, (_, index) => addDays(gridStart, index));
  }, [anchor, view]);

  const eventsByDay = useMemo(() => {
    const grouped = new Map<string, CalendarEvent[]>();
    for (const event of filtered) {
      const key = dateKey(new Date(event.startsAt));
      grouped.set(key, [...(grouped.get(key) ?? []), event]);
    }
    return grouped;
  }, [filtered]);

  function shiftPeriod(direction: number) {
    setAnchor((current) => {
      const next = new Date(current);
      if (view === "month") next.setMonth(next.getMonth() + direction, 1);
      else next.setDate(next.getDate() + direction * 7);
      return next;
    });
  }
  function openCreate(day?: Date) {
    const initial = day ?? anchor;
    setEditing(null);
    setForm({ ...emptyForm, startsAt: localInput(new Date(initial.getFullYear(), initial.getMonth(), initial.getDate(), 9).toISOString()) });
    setError("");
    setModalOpen(true);
  }
  function openEdit(event: CalendarEvent) {
    setEditing(event);
    setForm({
      title: event.title, description: event.description ?? "", startsAt: localInput(event.startsAt),
      endsAt: event.endsAt ? localInput(event.endsAt) : "", allDay: event.allDay,
      location: event.location ?? "", category: event.category ?? "",
    });
    setError("");
    setModalOpen(true);
  }
  function closeModal() { setModalOpen(false); setEditing(null); setForm(emptyForm); }

  async function submitEvent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    try {
      const payload = {
        title: form.title.trim(), description: form.description.trim() || undefined,
        startsAt: iso(form.startsAt), endsAt: form.endsAt ? iso(form.endsAt) : undefined,
        allDay: form.allDay, location: form.location.trim() || undefined,
        category: form.category.trim() || undefined,
      };
      if (editing) {
        await apiRequest(`admin/calendar/events/${editing.id}`, { method: "PATCH", body: JSON.stringify(payload) });
      } else {
        await apiRequest("admin/calendar/events", { method: "POST", body: JSON.stringify(payload) });
      }
      closeModal();
      setNotice(editing ? "El evento fue actualizado." : "El evento fue creado.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo guardar el evento.");
    } finally { setSaving(false); }
  }

  async function archiveEvent(event: CalendarEvent) {
    if (!window.confirm(`¿Archivar "${event.title}"? Se conservará su historial.`)) return;
    setBusyId(event.id); setError(""); setNotice("");
    try {
      await apiRequest(`admin/calendar/events/${event.id}`, { method: "DELETE" });
      setNotice("El evento fue archivado.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo archivar el evento.");
    } finally { setBusyId(""); }
  }

  async function scheduleReminder(event: CalendarEvent) {
    const value = reminderInputs[event.id];
    if (!value) { setError("Elegí fecha y hora para el recordatorio."); return; }
    setBusyId(event.id); setError(""); setNotice("");
    try {
      const reminderPath = event.source?.type === "activity" && event.source.occurrenceId
        ? `admin/calendar/occurrences/${event.source.occurrenceId}/reminders`
        : `admin/calendar/events/${event.id}/reminders`;
      await apiRequest(reminderPath, {
        method: "POST", body: JSON.stringify({ scheduledAt: iso(value) }),
      });
      setReminderInputs((current) => ({ ...current, [event.id]: "" }));
      setNotice("El recordatorio quedó programado.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo programar el recordatorio.");
    } finally { setBusyId(""); }
  }

  async function markNotificationRead(notification: CalendarNotification) {
    setBusyId(notification.id); setError("");
    try {
      await apiRequest(`admin/calendar/notifications/${notification.id}/read`, { method: "PATCH" });
      setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, readAt: new Date().toISOString() } : item));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo actualizar la notificación.");
    } finally { setBusyId(""); }
  }

  async function cancelReminder(reminder: CalendarReminder) {
    setBusyId(reminder.id); setError(""); setNotice("");
    try {
      await apiRequest(`admin/calendar/reminders/${reminder.id}`, { method: "DELETE" });
      setNotice("El recordatorio fue cancelado.");
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo cancelar el recordatorio.");
    } finally { setBusyId(""); }
  }

  return (
    <section className="calendar-page">
      <div className="page-heading">
        <div><p className="overline">PLANIFICACIÓN Y SEGUIMIENTO</p><h1>Calendario</h1><p className="page-description">Organizá las fechas institucionales, actividades y tareas de comunicación.</p></div>
        <button className="button button-primary" onClick={() => openCreate()}>+ Nuevo evento</button>
      </div>

      <div className="calendar-summary">
        <article className="summary-card"><span className="summary-label">Eventos visibles</span><strong>{events.length}</strong><span className="summary-caption">Según tus permisos</span></article>
        <article className="summary-card"><span className="summary-label">Programados</span><strong>{events.filter((event) => ["scheduled", "planned", "confirmed"].includes(event.status)).length}</strong><span className="summary-caption">Pendientes de realizar</span></article>
        <article className="summary-card"><span className="summary-label">Mis recordatorios</span><strong>{reminders.length}</strong><span className="summary-caption">Avisos personales activos</span></article>
      </div>

      {notice && <div className="inline-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Cerrar aviso">×</button></div>}
      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="data-panel calendar-panel">
        <div className="calendar-toolbar">
          <div className="calendar-period"><button className="calendar-icon-button" onClick={() => shiftPeriod(-1)} aria-label="Período anterior">‹</button><button className="calendar-icon-button" onClick={() => shiftPeriod(1)} aria-label="Período siguiente">›</button><h2>{view === "month" ? monthLabel(anchor) : `Semana del ${formatDate(startOfWeek(anchor).toISOString(), false)}`}</h2><button className="button button-secondary" onClick={() => setAnchor(new Date())}>Hoy</button></div>
          <div className="calendar-toolbar-actions">
            <div className="calendar-view-switch"><button className={view === "month" ? "selected" : ""} onClick={() => setView("month")}>Mes</button><button className={view === "week" ? "selected" : ""} onClick={() => setView("week")}>Semana</button></div>
          </div>
        </div>
        <div className="calendar-filters">
          <input aria-label="Buscar eventos" placeholder="Buscar evento, lugar o departamento" value={search} onChange={(event) => setSearch(event.target.value)} />
          <select aria-label="Filtrar por categoría" value={categoryFilter} onChange={(event) => setCategoryFilter(event.target.value)}><option value="all">Todas las categorías</option>{categories.map((category) => <option key={category} value={category}>{category}</option>)}</select>
          <select aria-label="Filtrar por departamento" value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value)}><option value="all">Todos los departamentos</option>{departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}</select>
          <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}><option value="all">Todos los estados</option><option value="scheduled">Eventos programados</option><option value="planned">En planificación</option><option value="confirmed">Confirmadas</option><option value="completed">Realizados</option><option value="cancelled">Cancelados</option></select>
        </div>
        <div className={`calendar-grid ${view === "week" ? "calendar-grid-week" : ""}`}>
          {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((day) => <div className="calendar-weekday" key={day}>{day}</div>)}
          {days.map((day) => {
            const dayEvents = eventsByDay.get(dateKey(day)) ?? [];
            const inMonth = day.getMonth() === anchor.getMonth();
            return <div className={`calendar-day ${inMonth || view === "week" ? "" : "calendar-day-muted"} ${sameDay(day, new Date()) ? "calendar-day-today" : ""}`} key={dateKey(day)}>
              <button className="calendar-day-number" onClick={() => openCreate(day)} aria-label={`Crear evento el ${formatDate(day.toISOString(), false)}`}>{day.getDate()} <span>+</span></button>
              <div className="calendar-day-events">{dayEvents.map((item) => <button className={`calendar-event-chip calendar-event-${item.status}`} key={item.id} onClick={() => item.source?.type === "activity" ? router.push(`/admin/actividades?activityId=${item.source.id}`) : openEdit(item)} title={item.title}><span>{item.allDay ? "Todo el día" : new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit" }).format(new Date(item.startsAt))}</span>{item.title}</button>)}</div>
            </div>;
          })}
        </div>
        {loading && <p className="table-message">Cargando calendario…</p>}
        {!loading && filtered.length === 0 && <div className="calendar-empty"><strong>No hay eventos para mostrar</strong><p>Probá cambiar los filtros o creá un nuevo evento.</p><button className="button button-primary" onClick={() => openCreate()}>Crear evento</button></div>}
      </div>

      <section className="data-panel calendar-notifications-panel">
        <div className="panel-heading"><div><h2>Notificaciones internas <span className="calendar-unread-count">{notifications.filter((item) => !item.readAt).length}</span></h2><p>Avisos que generó automáticamente el sistema al llegar la hora de tus recordatorios.</p></div></div>
        {notifications.length === 0 ? <p className="table-message">Todavía no hay notificaciones.</p> : <div className="calendar-notification-list">{notifications.map((notification) => <article className={`calendar-notification-row ${notification.readAt ? "is-read" : "is-unread"}`} key={notification.id}><div className="calendar-notification-mark" aria-hidden="true">•</div><div className="calendar-notification-copy"><strong>{notification.title}: {notification.event?.title ?? "Actividad"}</strong><p>{notification.message}</p><span>{formatDate(notification.createdAt)}</span></div>{!notification.readAt && <button className="button button-secondary" disabled={busyId === notification.id} onClick={() => markNotificationRead(notification)}>Marcar leída</button>}</article>)}</div>}
      </section>

      <section className="data-panel calendar-reminders-panel">
        <div className="panel-heading"><div><h2>Mis recordatorios</h2><p>Avisos personales programados para los próximos eventos.</p></div></div>
        {reminders.length === 0 ? <p className="table-message">Todavía no tenés recordatorios programados.</p> : <div className="calendar-reminder-list">{reminders.map((reminder) => <article className="calendar-reminder-row" key={reminder.id}><div><strong>{reminder.event.title}</strong><span> Aviso: {formatDate(reminder.scheduledAt)} · Evento: {formatDate(reminder.event.startsAt)}</span></div><button className="button button-quiet" disabled={busyId === reminder.id} onClick={() => cancelReminder(reminder)}>Cancelar</button></article>)}</div>}
      </section>

      <section className="data-panel calendar-upcoming-panel">
        <div className="panel-heading"><div><h2>Próximos eventos</h2><p>Acciones rápidas y recordatorios individuales.</p></div></div>
        {filtered.filter((event) => ["scheduled", "planned", "confirmed"].includes(event.status)).sort((a, b) => a.startsAt.localeCompare(b.startsAt)).slice(0, 8).map((event) => <article className="calendar-upcoming-row" key={event.id}>
          <div className="calendar-upcoming-date"><strong>{new Intl.DateTimeFormat("es-AR", { day: "2-digit" }).format(new Date(event.startsAt))}</strong><span>{new Intl.DateTimeFormat("es-AR", { month: "short" }).format(new Date(event.startsAt))}</span></div>
          <div className="calendar-upcoming-copy"><strong>{event.title}</strong><span>{formatDate(event.startsAt)}{event.location ? ` · ${event.location}` : ""}{event.category ? ` · ${event.category}` : ""}</span></div>
          <div className="calendar-reminder-create"><input aria-label={`Fecha del recordatorio para ${event.title}`} type="datetime-local" value={reminderInputs[event.id] ?? ""} onChange={(change) => setReminderInputs((current) => ({ ...current, [event.id]: change.target.value }))} /><button className="button button-secondary" disabled={busyId === event.id || !reminderInputs[event.id]} onClick={() => scheduleReminder(event)}>Programar aviso</button></div>
          <div className="calendar-row-actions"><button className="button button-quiet" onClick={() => openEdit(event)}>Editar</button><button className="button button-quiet" disabled={busyId === event.id} onClick={() => archiveEvent(event)}>Archivar</button></div>
        </article>)}
      </section>

      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
        <section className="modal-card calendar-event-modal" role="dialog" aria-modal="true" aria-labelledby="calendar-modal-title">
          <div className="modal-heading"><div><p className="overline">AGENDA INSTITUCIONAL</p><h2 id="calendar-modal-title">{editing ? "Editar evento" : "Nuevo evento"}</h2></div><button className="modal-close" onClick={closeModal} aria-label="Cerrar">×</button></div>
          <form className="calendar-form" onSubmit={submitEvent}>
            <label>Título<input required maxLength={180} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
            <label>Descripción<textarea rows={3} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
            <div className="calendar-form-grid"><label>Inicio<input required type="datetime-local" value={form.startsAt} onChange={(event) => setForm({ ...form, startsAt: event.target.value })} /></label><label>Finalización<input type="datetime-local" value={form.endsAt} onChange={(event) => setForm({ ...form, endsAt: event.target.value })} /></label></div>
            <div className="calendar-form-grid"><label>Categoría<input maxLength={80} placeholder="Ej. Culto, campaña, reunión" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label><label>Lugar<input maxLength={240} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label></div>
            <label className="calendar-checkbox"><input type="checkbox" checked={form.allDay} onChange={(event) => setForm({ ...form, allDay: event.target.checked })} /> Evento de todo el día</label>
            {editing && <p className="calendar-modal-note">Estado actual: {statusLabels[editing.status]}. Los cambios de estado se gestionan desde el flujo institucional.</p>}
            {error && <p className="inline-error" role="alert">{error}</p>}
            <div className="modal-actions"><button type="button" className="button button-secondary" onClick={closeModal}>Cancelar</button><button type="submit" className="button button-primary" disabled={saving}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Crear evento"}</button></div>
          </form>
        </section>
      </div>}
    </section>
  );
}
