"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";

type ActivityStatus = "planned" | "confirmed" | "completed" | "cancelled";
type ActivityVisibility = "internal" | "public";
interface DepartmentOption { id: string; name: string }
interface Activity {
  id: string;
  department: { id: string; name: string };
  createdBy: { id: string; displayName: string };
  responsible: { id: string; displayName: string } | null;
  title: string;
  description: string | null;
  category: string | null;
  startAt: string;
  endAt: string | null;
  location: string | null;
  visibility: ActivityVisibility;
  status: ActivityStatus;
  internalNotes?: string | null;
  canUpdate: boolean;
  canArchive: boolean;
  createdAt: string;
  updatedAt: string;
  occurrences?: Array<{ id: string; startsAt: string; endsAt: string | null; status: ActivityStatus; notes?: string | null }>;
}
type OccurrenceDraft = { id?: string; startsAt: string; endsAt: string; status: ActivityStatus; notes: string };

type ActivityForm = {
  departmentId: string;
  title: string;
  description: string;
  category: string;
  startAt: string;
  endAt: string;
  location: string;
  visibility: ActivityVisibility;
  status: ActivityStatus;
};
const emptyForm: ActivityForm = {
  departmentId: "", title: "", description: "", category: "",
  startAt: "", endAt: "", location: "", visibility: "internal", status: "planned",
};
const statusLabels: Record<ActivityStatus, string> = {
  planned: "En planificación",
  confirmed: "Confirmada",
  completed: "Realizada",
  cancelled: "Cancelada",
};
const statusClasses: Record<ActivityStatus, string> = {
  planned: "activity-status activity-status-planned",
  confirmed: "activity-status activity-status-confirmed",
  completed: "activity-status activity-status-completed",
  cancelled: "activity-status activity-status-cancelled",
};
const transitions: Record<ActivityStatus, ActivityStatus[]> = {
  planned: ["confirmed", "cancelled"],
  confirmed: ["completed", "cancelled"],
  completed: [],
  cancelled: [],
};

function toDateTimeLocal(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function toIso(value: string): string {
  return new Date(value).toISOString();
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("es-AR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

function occurrenceRangesOverlap(a: { startsAt: string; endsAt: string }, b: { startsAt: string; endsAt: string }): boolean {
  const aStart = new Date(a.startsAt).getTime();
  const bStart = new Date(b.startsAt).getTime();
  if (Number.isNaN(aStart) || Number.isNaN(bStart)) return false;
  const aEnd = a.endsAt ? new Date(a.endsAt).getTime() : null;
  const bEnd = b.endsAt ? new Date(b.endsAt).getTime() : null;
  if ((aEnd !== null && Number.isNaN(aEnd)) || (bEnd !== null && Number.isNaN(bEnd))) return false;
  if (aEnd !== null && bEnd !== null) return aStart < bEnd && bStart < aEnd;
  return aStart === bStart;
}

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | ActivityStatus>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [viewing, setViewing] = useState<Activity | null>(null);
  const [form, setForm] = useState<ActivityForm>(emptyForm);
  const [occurrences, setOccurrences] = useState<OccurrenceDraft[]>([{ startsAt: "", endsAt: "", status: "planned", notes: "" }]);

  async function loadActivities() {
    try {
      setActivities(await apiRequest<Activity[]>("admin/activities"));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudieron cargar las actividades.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<Activity[]>("admin/activities")
      .then((result) => { if (active) setActivities(result); })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof ApiError ? cause.message : "No se pudieron cargar las actividades.");
      })
      .finally(() => { if (active) setLoading(false); });

    apiRequest<DepartmentOption[]>("admin/activities/departments")
      .then((result) => { if (active) setDepartments(result); })
      .catch(() => { if (active) setDepartments([]); });

    return () => { active = false; };
  }, []);

  useEffect(() => {
    const activityId = new URLSearchParams(window.location.search).get("activityId");
    if (!activityId) return;
    const activity = activities.find((item) => item.id === activityId);
    if (!activity) return;
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setViewing(activity);
      window.history.replaceState(null, "", "/admin/actividades");
    });
    return () => { active = false; };
  }, [activities]);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    return activities.filter((activity) => {
      const matchesSearch = !normalized || [
        activity.title,
        activity.department.name,
        activity.location ?? "",
        activity.category ?? "",
      ].some((value) => value.toLocaleLowerCase().includes(normalized));
      return matchesSearch && (statusFilter === "all" || activity.status === statusFilter);
    });
  }, [activities, search, statusFilter]);

  const counts = useMemo(() => ({
    total: activities.length,
    planned: activities.filter((item) => item.status === "planned").length,
    confirmed: activities.filter((item) => item.status === "confirmed").length,
    completed: activities.filter((item) => item.status === "completed").length,
  }), [activities]);

  const overlapWarnings = useMemo(() => {
    const warnings = new Set<string>();
    const existing = activities.filter((activity) => activity.id !== editing?.id);
    occurrences.forEach((draft, index) => {
      if (!draft.startsAt) return;
      for (const activity of existing) {
        const dates = activity.occurrences?.length ? activity.occurrences : [{ startsAt: activity.startAt, endsAt: activity.endAt }];
        for (const item of dates) {
          if (occurrenceRangesOverlap(draft, { startsAt: item.startsAt, endsAt: item.endsAt ?? "" })) {
            warnings.add(`Jornada ${index + 1} coincide con “${activity.title}” (${activity.department.name}).`);
          }
        }
      }
      occurrences.slice(index + 1).forEach((other, offset) => {
        if (other.startsAt && occurrenceRangesOverlap(draft, other)) {
          warnings.add(`Las jornadas ${index + 1} y ${index + offset + 2} se superponen entre sí.`);
        }
      });
    });
    return Array.from(warnings);
  }, [activities, editing, occurrences]);

  function openCreate() {
    setEditing(null);
    setForm({ ...emptyForm, departmentId: departments[0]?.id ?? "" });
    setOccurrences([{ startsAt: "", endsAt: "", status: "planned", notes: "" }]);
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function openEdit(activity: Activity) {
    setEditing(activity);
    setOccurrences((activity.occurrences?.length ? activity.occurrences : [{ id: undefined, startsAt: activity.startAt, endsAt: activity.endAt, status: activity.status, notes: null }]).map((item) => ({ id: item.id, startsAt: toDateTimeLocal(item.startsAt), endsAt: toDateTimeLocal(item.endsAt), status: item.status, notes: item.notes ?? "" })));
    setForm({
      departmentId: activity.department.id,
      title: activity.title,
      description: activity.description ?? "",
      category: activity.category ?? "",
      startAt: toDateTimeLocal(activity.startAt),
      endAt: toDateTimeLocal(activity.endAt),
      location: activity.location ?? "",
      visibility: activity.visibility,
      status: activity.status,
    });
    setError("");
    setNotice("");
    setModalOpen(true);
  }

  function closeModal() {
    setModalOpen(false);
    setEditing(null);
    setForm(emptyForm);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const activityPayload = {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category.trim(),
        location: form.location.trim(),
        visibility: form.visibility,
        ...(editing ? { status: form.status } : { departmentId: form.departmentId }),
      };
      if (editing) {
        await apiRequest<Activity>(`admin/activities/${editing.id}`, {
          method: "PATCH", body: JSON.stringify(activityPayload),
        });
        for (const occurrence of occurrences) {
          const occurrencePayload = {
            startsAt: toIso(occurrence.startsAt),
            endsAt: occurrence.endsAt ? toIso(occurrence.endsAt) : null,
            status: occurrence.status,
            notes: occurrence.notes.trim() || null,
          };
          if (occurrence.id) {
            await apiRequest(`admin/activities/${editing.id}/occurrences/${occurrence.id}`, {
              method: "PATCH", body: JSON.stringify(occurrencePayload),
            });
          } else {
            await apiRequest(`admin/activities/${editing.id}/occurrences`, {
              method: "POST", body: JSON.stringify(occurrencePayload),
            });
          }
        }
      } else {
        const payload = {
          ...activityPayload,
          startAt: toIso(occurrences[0].startsAt),
          endAt: occurrences[0].endsAt ? toIso(occurrences[0].endsAt) : null,
          occurrences: occurrences.map((item) => ({
            startsAt: toIso(item.startsAt), endsAt: item.endsAt ? toIso(item.endsAt) : undefined,
            status: item.status, notes: item.notes.trim() || undefined,
          })),
        };
        await apiRequest<Activity>("admin/activities", { method: "POST", body: JSON.stringify(payload) });
      }
      closeModal();
      setNotice(editing ? "La actividad fue actualizada." : "La actividad fue registrada.");
      await loadActivities();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo guardar la actividad.");
    } finally {
      setSaving(false);
    }
  }

  async function archiveActivity(activity: Activity) {
    if (!window.confirm(`¿Archivar la actividad "${activity.title}"? Se conservará en el historial.`)) return;
    setBusyId(activity.id);
    setError("");
    setNotice("");
    try {
      await apiRequest<{ id: string; archived: boolean }>(`admin/activities/${activity.id}`, {
        method: "DELETE",
      });
      setNotice("La actividad fue archivada.");
      await loadActivities();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo archivar la actividad.");
    } finally {
      setBusyId("");
    }
  }

  async function changeStatus(activity: Activity, status: ActivityStatus) {
    setBusyId(activity.id);
    setError("");
    setNotice("");
    try {
      await apiRequest<Activity>(`admin/activities/${activity.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice("El estado de la actividad fue actualizado.");
      await loadActivities();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo actualizar el estado.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <section className="activities-page">
      <div className="page-heading">
        <div>
          <p className="overline">ORGANIZACIÓN DEPARTAMENTAL</p>
          <h1>Actividades</h1>
          <p className="page-description">Registrá y organizá los eventos de cada departamento.</p>
        </div>
        {departments.length > 0 && (
          <button className="button button-primary" onClick={openCreate}>+ Nueva actividad</button>
        )}
      </div>

      <div className="activities-summary">
        <article className="summary-card"><span className="summary-label">Registradas</span><strong>{counts.total}</strong><span className="summary-caption">Visibles según tus permisos</span></article>
        <article className="summary-card"><span className="summary-label">En planificación</span><strong>{counts.planned}</strong><span className="summary-caption">Pendientes de confirmar</span></article>
        <article className="summary-card"><span className="summary-label">Confirmadas</span><strong>{counts.confirmed}</strong><span className="summary-caption">Próximas o en curso</span></article>
        <article className="summary-card"><span className="summary-label">Realizadas</span><strong>{counts.completed}</strong><span className="summary-caption">Conservadas en historial</span></article>
      </div>

      {notice && <div className="inline-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Cerrar aviso">×</button></div>}
      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="data-panel">
        <div className="panel-heading activities-toolbar">
          <div><h2>Agenda de actividades</h2><p>Las actividades pertenecen a un departamento y no generan solicitudes de difusión automáticamente.</p></div>
          <div className="activities-filters">
            <input aria-label="Buscar actividad" placeholder="Buscar por nombre, departamento o lugar" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
              <option value="all">Todos los estados</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>

        {loading ? <p className="table-message">Cargando actividades…</p> : filtered.length === 0 ? (
          <div className="activities-empty">
            <strong>{activities.length === 0 ? "Todavía no hay actividades registradas" : "No se encontraron actividades"}</strong>
            <p>{activities.length === 0 ? "Cuando un departamento organice un evento, podés registrarlo desde este módulo." : "Probá modificar la búsqueda o el filtro."}</p>
          </div>
        ) : (
          <div className="activity-list">
            {filtered.map((activity) => (
              <article className="activity-card" key={activity.id}>
                <div className="activity-card-main">
                  <div className="activity-card-heading">
                    <div><span className="activity-department">{activity.department.name}</span><span className={statusClasses[activity.status]}>{statusLabels[activity.status]}</span></div>
                    <div className="activity-occurrence-list">{(activity.occurrences?.length ? activity.occurrences : [{ id: activity.id, startsAt: activity.startAt, endsAt: activity.endAt, status: activity.status }]).map((occurrence) => <time dateTime={occurrence.startsAt} key={occurrence.id}>{formatDate(occurrence.startsAt)}{occurrence.endsAt ? ` – ${new Intl.DateTimeFormat("es-AR", { hour: "2-digit", minute: "2-digit" }).format(new Date(occurrence.endsAt))}` : ""}</time>)}</div>
                  </div>
                  <h3>{activity.title}</h3>
                  {activity.description && <p className="activity-description">{activity.description}</p>}
                  <div className="activity-meta">
                    {activity.category && <span>{activity.category}</span>}
                    {activity.location && <span>{activity.location}</span>}
                    {activity.endAt && <span>Hasta {formatDate(activity.endAt)}</span>}
                    {activity.responsible && <span>Responsable: {activity.responsible.displayName}</span>}
                    <span>{activity.visibility === "public" ? "Visibilidad pública" : "Uso interno"}</span>
                  </div>
                  {(activity.canUpdate || activity.canArchive) && (
                    <div className="activity-actions">
                      {activity.canUpdate && <button className="text-action" onClick={() => openEdit(activity)}>Editar</button>}
                      {activity.canUpdate && transitions[activity.status].map((nextStatus) => (
                        <button
                          className={nextStatus === "cancelled" ? "text-action danger-action" : "text-action"}
                          key={nextStatus}
                          disabled={busyId === activity.id}
                          onClick={() => void changeStatus(activity, nextStatus)}
                        >
                          {nextStatus === "confirmed" ? "Confirmar" : nextStatus === "completed" ? "Marcar realizada" : "Cancelar actividad"}
                        </button>
                      ))}
                      {activity.canArchive && <button className="text-action danger-action" disabled={busyId === activity.id} onClick={() => void archiveActivity(activity)}>Archivar</button>}
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {viewing && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setViewing(null); }}>
          <section className="modal-card modal-wide" role="dialog" aria-modal="true" aria-labelledby="activity-detail-title">
            <div className="modal-heading">
              <div><p className="overline">{viewing.department.name}</p><h2 id="activity-detail-title">{viewing.title}</h2><p className="modal-subtitle">{viewing.category || "Actividad"} · {viewing.visibility === "public" ? "Visibilidad pública" : "Uso interno"}</p></div>
              <button className="modal-close" onClick={() => setViewing(null)} aria-label="Cerrar">×</button>
            </div>
            <div className="activity-detail-content">
              {viewing.description && <p>{viewing.description}</p>}
              {viewing.location && <p><strong>Lugar:</strong> {viewing.location}</p>}
              {viewing.responsible && <p><strong>Responsable:</strong> {viewing.responsible.displayName}</p>}
              <h3>Jornadas</h3>
              <div className="activity-occurrence-list">
                {(viewing.occurrences?.length ? viewing.occurrences : [{ id: viewing.id, startsAt: viewing.startAt, endsAt: viewing.endAt, status: viewing.status, notes: null }]).map((occurrence) => (
                  <article className="occurrence-detail-row" key={occurrence.id}>
                    <strong>{formatDate(occurrence.startsAt)}{occurrence.endsAt ? ` – ${formatDate(occurrence.endsAt)}` : ""}</strong>
                    <span className={statusClasses[occurrence.status]}>{statusLabels[occurrence.status]}</span>
                    {occurrence.notes && <p>{occurrence.notes}</p>}
                  </article>
                ))}
              </div>
              <div className="modal-actions">
                <button type="button" className="button button-secondary" onClick={() => setViewing(null)}>Cerrar</button>
                {viewing.canUpdate && <button type="button" className="button button-primary" onClick={() => { const activity = viewing; setViewing(null); openEdit(activity); }}>Editar actividad</button>}
              </div>
            </div>
          </section>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeModal(); }}>
          <section className="modal-card modal-wide" role="dialog" aria-modal="true" aria-labelledby="activity-modal-title">
            <div className="modal-heading">
              <div><p className="overline">AGENDA DE LA IGLESIA</p><h2 id="activity-modal-title">{editing ? "Editar actividad" : "Nueva actividad"}</h2>
                <p className="modal-subtitle">Registrá la información principal del evento.</p></div>
              <button className="modal-close" onClick={closeModal} aria-label="Cerrar">×</button>
            </div>
            <form className="modal-form activity-form" onSubmit={handleSubmit}>
              {!editing && <>
                <label htmlFor="activity-department">Departamento organizador</label>
                <select id="activity-department" required value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })}>
                  <option value="">Seleccionar departamento</option>
                  {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
                </select>
              </>}
              <label htmlFor="activity-title">Nombre de la actividad</label>
              <input id="activity-title" required minLength={4} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
              <label htmlFor="activity-description">Descripción</label>
              <textarea id="activity-description" rows={3} maxLength={5000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
              <div className="activity-form-grid">
                <div><label htmlFor="activity-category">Categoría</label><input id="activity-category" maxLength={80} placeholder="Ej. Encuentro, culto, capacitación" value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></div>
                <div><label htmlFor="activity-location">Lugar</label><input id="activity-location" maxLength={240} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></div>
              </div>
              <div className="occurrence-editor">
                <div className="occurrence-editor-heading">
                  <div><strong>Jornadas</strong><p className="field-hint">Agregá cada fecha y horario. Podés usar horarios distintos para cada día.</p></div>
                  <button type="button" className="button button-secondary button-small" onClick={() => setOccurrences((current) => [...current, { startsAt: "", endsAt: "", status: "planned", notes: "" }])}>+ Agregar jornada</button>
                </div>
                {occurrences.map((occurrence, index) => (
                  <div className="activity-form-grid occurrence-row" key={occurrence.id ?? `new-${index}`}>
                    <div><label htmlFor={`occurrence-start-${index}`}>Jornada {index + 1} · Inicio</label><input id={`occurrence-start-${index}`} type="datetime-local" required value={occurrence.startsAt} onChange={(event) => setOccurrences((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, startsAt: event.target.value } : item))} /></div>
                    <div><label htmlFor={`occurrence-end-${index}`}>Finalización</label><input id={`occurrence-end-${index}`} type="datetime-local" value={occurrence.endsAt} onChange={(event) => setOccurrences((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, endsAt: event.target.value } : item))} /></div>
                    <div><label htmlFor={`occurrence-status-${index}`}>Estado</label><select id={`occurrence-status-${index}`} value={occurrence.status} onChange={(event) => setOccurrences((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, status: event.target.value as ActivityStatus } : item))}>{[occurrence.status, ...transitions[occurrence.status]].map((value) => <option key={value} value={value}>{statusLabels[value]}</option>)}</select></div>
                    <div><label htmlFor={`occurrence-notes-${index}`}>Notas de la jornada</label><input id={`occurrence-notes-${index}`} maxLength={2000} value={occurrence.notes} onChange={(event) => setOccurrences((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, notes: event.target.value } : item))} placeholder="Opcional" /></div>
                    {!occurrence.id && occurrences.length > 1 && <button type="button" className="text-action danger-action occurrence-remove" onClick={() => setOccurrences((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Quitar jornada</button>}
                  </div>
                ))}
              </div>
              {overlapWarnings.length > 0 && <div className="activity-overlap-warning" role="status"><strong>Se detectaron posibles superposiciones</strong><ul>{overlapWarnings.map((warning) => <li key={warning}>{warning}</li>)}</ul><p>Podés guardar igualmente. Revisá las fechas antes de confirmar la actividad.</p></div>}
              <div className="activity-form-grid">
                <div><label htmlFor="activity-visibility">Visibilidad</label><select id="activity-visibility" value={form.visibility} onChange={(event) => setForm({ ...form, visibility: event.target.value as ActivityVisibility })}>
                  <option value="internal">Interna</option><option value="public">Pública (para publicación futura)</option>
                </select></div>
                {editing && <div><label htmlFor="activity-status">Estado</label><select id="activity-status" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as ActivityStatus })}>
                  <option value={form.status}>{statusLabels[form.status]}</option>
                  {transitions[form.status].map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
                </select></div>}
              </div>
              {error && <p className="form-error" role="alert">{error}</p>}
              <div className="modal-actions">
                <button type="button" className="button button-secondary" onClick={closeModal}>Cancelar</button>
                <button className="button button-primary" disabled={saving || (!editing && !form.departmentId)}>{saving ? "Guardando…" : editing ? "Guardar cambios" : "Registrar actividad"}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  );
}
