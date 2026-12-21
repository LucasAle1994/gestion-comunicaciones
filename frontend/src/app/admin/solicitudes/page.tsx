"use client";

import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { ApiError, apiRequest } from "@/lib/api-client";

type RequestStatus = "submitted" | "reviewing" | "in_progress" | "needs_information" | "completed" | "rejected";
type RequestType = "social_media" | "graphic_design" | "video" | "photography" | "announcement" | "event_coverage" | "other";
type PublicationStatus = "not_requested" | "pending_approval" | "approved" | "rejected" | "published";
interface DepartmentOption { id: string; name: string }
interface AssigneeOption { id: string; displayName: string; email: string }
interface DiffusionRequest {
  id: string;
  department: DepartmentOption;
  title: string;
  description: string;
  requestType: RequestType;
  desiredDate: string | null;
  objective: string;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  eventDate: string;
  eventTime: string | null;
  location: string;
  targetAudience: string;
  openToPublic: boolean;
  publicationText: string | null;
  publishToWebsite: boolean;
  publicationStatus: PublicationStatus;
  publicationApprovedAt: string | null;
  publishedAt: string | null;
  canManagePublication: boolean;
  requiredInformation: string | null;
  status: RequestStatus;
  createdBy: { id: string; displayName: string };
  assignedTo: { id: string; displayName: string } | null;
  createdAt: string;
  updatedAt: string;
  canAssign: boolean;
  canUpdateStatus: boolean;
  attachments: { id: string; originalName: string; mimeType: string; fileSize: number; secureUrl: string; createdAt: string }[];
  updates?: { id: string; type: 'note' | 'status_changed' | 'assigned' | 'publication_decision'; message: string; previousStatus: RequestStatus | null; newStatus: RequestStatus | null; createdBy: { id: string; displayName: string }; createdAt: string }[];
  canAddUpdate: boolean;
}
type RequestForm = {
  departmentId: string; title: string; description: string; objective: string;
  contactName: string; contactPhone: string; contactEmail: string;
  eventDate: string; eventTime: string; location: string; targetAudience: string;
  openToPublic: boolean; publicationText: string; publishToWebsite: boolean; requiredInformation: string;
  requestType: RequestType; desiredDate: string;
};
const emptyForm: RequestForm = {
  departmentId: "", title: "", description: "", objective: "",
  contactName: "", contactPhone: "", contactEmail: "", eventDate: "", eventTime: "",
  location: "", targetAudience: "", openToPublic: false, publicationText: "", publishToWebsite: false,
  requiredInformation: "", requestType: "social_media", desiredDate: "",
};

const statusLabels: Record<RequestStatus, string> = {
  submitted: "Recibida",
  reviewing: "En revisión",
  in_progress: "En producción",
  needs_information: "Falta información",
  completed: "Completada",
  rejected: "No aprobada",
};
const typeLabels: Record<RequestType, string> = {
  social_media: "Redes sociales",
  graphic_design: "Diseño gráfico",
  video: "Video",
  photography: "Fotografía",
  announcement: "Anuncio",
  event_coverage: "Cobertura de actividad",
  other: "Otro",
};
const statusClass: Record<RequestStatus, string> = {
  submitted: "request-status request-status-submitted",
  reviewing: "request-status request-status-reviewing",
  in_progress: "request-status request-status-progress",
  needs_information: "request-status request-status-info",
  completed: "request-status request-status-completed",
  rejected: "request-status request-status-rejected",
};

export default function DiffusionRequestsPage() {
  const [requests, setRequests] = useState<DiffusionRequest[]>([]);
  const [departments, setDepartments] = useState<DepartmentOption[]>([]);
  const [assignees, setAssignees] = useState<AssigneeOption[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | RequestStatus>("all");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<RequestForm>(emptyForm);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [pendingUploadRequestId, setPendingUploadRequestId] = useState<string | null>(null);
  const [updateDrafts, setUpdateDrafts] = useState<Record<string, string>>({});

  async function loadRequests() {
    try {
      setRequests(await apiRequest<DiffusionRequest[]>("admin/diffusion-requests"));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudieron cargar las solicitudes.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<DiffusionRequest[]>("admin/diffusion-requests"),
      apiRequest<DepartmentOption[]>("admin/diffusion-requests/departments"),
      apiRequest<AssigneeOption[]>("admin/diffusion-requests/assignees").catch(() => [] as AssigneeOption[]),
    ]).then(([items, availableDepartments, availableAssignees]) => {
      if (!active) return;
      setRequests(items);
      setDepartments(availableDepartments);
      setAssignees(availableAssignees);
      setForm((current) => ({ ...current, departmentId: current.departmentId || availableDepartments[0]?.id || "" }));
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof ApiError ? cause.message : "No se pudo cargar el módulo de solicitudes.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const filtered = useMemo(() => {
    const normalized = search.trim().toLocaleLowerCase();
    return requests.filter((item) => {
      const matchesSearch = !normalized || [item.title, item.department.name, item.createdBy.displayName]
        .some((value) => value.toLocaleLowerCase().includes(normalized));
      return matchesSearch && (statusFilter === "all" || item.status === statusFilter);
    });
  }, [requests, search, statusFilter]);

  const canCreate = departments.length > 0;
  const canAssign = requests.some((item) => item.canAssign);

  function openCreate() {
    setForm({ ...emptyForm, departmentId: departments[0]?.id ?? "" });
    setError(""); setNotice(""); setModalOpen(true);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true); setError(""); setNotice("");
    let requestWasCreated = Boolean(pendingUploadRequestId);
    try {
      let createdRequestId = pendingUploadRequestId;
      if (!createdRequestId) {
        const created = await apiRequest<DiffusionRequest>("admin/diffusion-requests", {
        method: "POST",
        body: JSON.stringify({
          departmentId: form.departmentId,
          title: form.title.trim(),
          description: form.description.trim(),
          objective: form.objective.trim(),
          contactName: form.contactName.trim(),
          contactPhone: form.contactPhone.trim(),
          contactEmail: form.contactEmail.trim(),
          eventDate: form.eventDate,
          eventTime: form.eventTime || undefined,
          location: form.location.trim(),
          targetAudience: form.targetAudience.trim(),
          openToPublic: form.openToPublic,
          publicationText: form.publicationText.trim() || undefined,
          publishToWebsite: form.publishToWebsite,
          requiredInformation: form.requiredInformation.trim() || undefined,
          requestType: form.requestType,
          desiredDate: form.desiredDate || undefined,
        }),
        });
        createdRequestId = created.id;
        requestWasCreated = true;
        setPendingUploadRequestId(created.id);
      }

      if (selectedFiles.length > 0) {
        const payload = new FormData();
        selectedFiles.forEach((file) => payload.append("files", file));
        await apiRequest("admin/diffusion-requests/" + createdRequestId + "/attachments", {
          method: "POST",
          body: payload,
        });
      }

      setPendingUploadRequestId(null);
      setSelectedFiles([]);
      setModalOpen(false);
      setForm(emptyForm);
      setNotice("La solicitud y sus adjuntos fueron enviados a Comunicaciones.");
      await loadRequests();
    } catch (cause) {
      if (requestWasCreated) {
        setError("La solicitud ya fue creada, pero no se pudieron cargar los adjuntos. Corregí el problema y volvé a intentar; no se duplicará la solicitud.");
      } else {
        setError(cause instanceof ApiError ? cause.message : "No se pudo enviar la solicitud.");
      }
    } finally { setSaving(false); }
  }

  async function changeAssignment(requestId: string, userId: string) {
    if (!userId) return;
    setBusyId(requestId); setError(""); setNotice("");
    try {
      await apiRequest<DiffusionRequest>(`admin/diffusion-requests/${requestId}/assignment`, {
        method: "PATCH", body: JSON.stringify({ userId }),
      });
      setNotice("La solicitud fue asignada.");
      await loadRequests();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo asignar la solicitud.");
    } finally { setBusyId(""); }
  }

  async function changeStatus(requestId: string, status: RequestStatus) {
    setBusyId(requestId); setError(""); setNotice("");
    try {
      await apiRequest<DiffusionRequest>(`admin/diffusion-requests/${requestId}/status`, {
        method: "PATCH", body: JSON.stringify({ status }),
      });
      setNotice("El estado de la solicitud fue actualizado.");
      await loadRequests();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo actualizar el estado.");
    } finally { setBusyId(""); }
  }

  async function decideWebsitePublication(requestId: string, approved: boolean) {
    setBusyId(requestId); setError(""); setNotice("");
    try {
      await apiRequest<DiffusionRequest>(`admin/diffusion-requests/${requestId}/website-publication`, {
        method: "PATCH", body: JSON.stringify({ approved }),
      });
      setNotice(approved ? "La publicación fue aprobada para la web institucional." : "La publicación fue rechazada.");
      await loadRequests();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "No se pudo registrar la decisión de publicación.");
    } finally { setBusyId(""); }
  }

  async function addObservation(requestId: string) {
    const message = (updateDrafts[requestId] ?? '').trim();
    if (!message) return;
    setBusyId(requestId); setError(''); setNotice('');
    try {
      await apiRequest('admin/diffusion-requests/' + requestId + '/updates', {
        method: 'POST', body: JSON.stringify({ message }),
      });
      setUpdateDrafts((current) => ({ ...current, [requestId]: '' }));
      setNotice('La observación quedó registrada en el seguimiento.');
      await loadRequests();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'No se pudo guardar la observación.');
    } finally { setBusyId(''); }
  }

  return (
    <section className="requests-page">
      <div className="page-heading">
        <div>
          <p className="overline">GESTIÓN DE COMUNICACIONES</p>
          <h1>Solicitudes de difusión</h1>
          <p className="page-description">Recibí pedidos de los departamentos, organizá su atención y seguí cada trabajo.</p>
        </div>
        {canCreate && <button className="button button-primary" onClick={openCreate}>+ Nueva solicitud</button>}
      </div>

      <div className="requests-summary">
        <article className="summary-card"><span className="summary-label">Visibles</span><strong>{requests.length}</strong><span className="summary-caption">Según tus permisos</span></article>
        <article className="summary-card"><span className="summary-label">Pendientes</span><strong>{requests.filter((item) => ["submitted", "reviewing", "needs_information"].includes(item.status)).length}</strong><span className="summary-caption">Requieren seguimiento</span></article>
        <article className="summary-card"><span className="summary-label">En producción</span><strong>{requests.filter((item) => item.status === "in_progress").length}</strong><span className="summary-caption">Trabajos en curso</span></article>
        <article className="summary-card"><span className="summary-label">Completadas</span><strong>{requests.filter((item) => item.status === "completed").length}</strong><span className="summary-caption">Trabajos finalizados</span></article>
      </div>

      {notice && <div className="inline-notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Cerrar aviso">×</button></div>}
      {error && <p className="inline-error" role="alert">{error}</p>}

      <div className="data-panel">
        <div className="panel-heading requests-toolbar">
          <div><h2>Bandeja de solicitudes</h2><p>{canAssign ? "Administrá la recepción, asignación y seguimiento." : "Consultá los pedidos vinculados a tus departamentos o asignaciones."}</p></div>
          <div className="requests-filters">
            <input aria-label="Buscar solicitud" placeholder="Buscar solicitud o departamento" value={search} onChange={(event) => setSearch(event.target.value)} />
            <select aria-label="Filtrar por estado" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}>
              <option value="all">Todos los estados</option>
              {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
        </div>
        {loading ? <p className="table-message">Cargando solicitudes…</p> : filtered.length === 0 ? (
          <div className="requests-empty">
            <strong>{requests.length === 0 ? "Todavía no hay solicitudes" : "No se encontraron resultados"}</strong>
            <p>{requests.length === 0 ? "Cuando un departamento envíe un pedido, aparecerá en esta bandeja." : "Probá cambiar la búsqueda o el filtro de estado."}</p>
            {canCreate && requests.length === 0 && <button className="button button-primary" onClick={openCreate}>Crear primera solicitud</button>}
          </div>
        ) : (
          <div className="request-list">
            {filtered.map((item) => (
              <article className="request-card" key={item.id}>
                <div className="request-card-main">
                  <div className="request-card-heading">
                    <div><span className="request-department">{item.department.name}</span><span className={statusClass[item.status]}>{statusLabels[item.status]}</span></div>
                    <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleDateString("es-AR")}</time>
                  </div>
                  <h3>{item.title}</h3>
                  <p className="request-description">{item.description}</p>
                  <div className="request-meta">
                    <span>{item.openToPublic ? "Abierta al público externo" : "Actividad interna de la iglesia"}</span>
                    <span>Actividad: {new Date(`${item.eventDate}T12:00:00`).toLocaleDateString("es-AR")}{item.eventTime ? ` · ${item.eventTime}` : ""}</span>
                    <span>Lugar: {item.location}</span>
                    <span>Responsable: {item.contactName} · {item.contactPhone}</span>
                    <span>Objetivo: {item.objective}</span>
                    <span>{typeLabels[item.requestType]}</span>
                    <span>Solicitó: {item.createdBy.displayName}</span>
                    {item.desiredDate && <span>Fecha solicitada: {new Date(`${item.desiredDate}T12:00:00`).toLocaleDateString("es-AR")}</span>}
                  </div>
                  {item.publishToWebsite && (
                    <div className="request-meta request-publication-status">
                      <strong>Publicación web:</strong>
                      <span>{({
                        pending_approval: "Pendiente de aprobación",
                        approved: "Aprobada para publicar",
                        rejected: "No aprobada",
                        published: "Publicada",
                        not_requested: "No solicitada",
                      } as Record<PublicationStatus, string>)[item.publicationStatus]}</span>
                    </div>
                  )}
                  {item.canManagePublication && item.publicationStatus === "pending_approval" && (
                    <div className="request-actions">
                      <button className="button button-primary" type="button" disabled={busyId === item.id} onClick={() => void decideWebsitePublication(item.id, true)}>Aprobar para la web</button>
                      <button className="button button-secondary" type="button" disabled={busyId === item.id} onClick={() => void decideWebsitePublication(item.id, false)}>Rechazar publicación</button>
                    </div>
                  )}
                  {item.attachments?.length > 0 && (
                    <div className="request-meta">
                      <strong>Archivos adjuntos</strong>
                      {item.attachments.map((attachment) => (
                        <a key={attachment.id} href={attachment.secureUrl} target="_blank" rel="noreferrer">
                          {attachment.originalName}
                        </a>
                      ))}
                    </div>
                  )}
                  {item.updates && item.updates.length > 0 && (
                    <div className="request-meta request-history">
                      <strong>Historial de seguimiento</strong>
                      {item.updates.map((update) => (
                        <div key={update.id}>
                          <span><strong>{update.createdBy.displayName}</strong> · {new Date(update.createdAt).toLocaleString('es-AR')}</span>
                          <p>{update.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {item.canAddUpdate && !['completed', 'rejected'].includes(item.status) && (
                    <div className="request-observation">
                      <label htmlFor={'observation-' + item.id}>Agregar observación interna</label>
                      <textarea id={'observation-' + item.id} rows={2} maxLength={3000} value={updateDrafts[item.id] ?? ''} onChange={(event) => setUpdateDrafts((current) => ({ ...current, [item.id]: event.target.value }))} placeholder="Dejá constancia de avances, pedidos de información o acuerdos..." />
                      <button className="button button-secondary" type="button" disabled={busyId === item.id || !(updateDrafts[item.id] ?? '').trim()} onClick={() => void addObservation(item.id)}>{busyId === item.id ? 'Guardando…' : 'Guardar observación'}</button>
                    </div>
                  )}
                  <div className="request-actions">
                    {item.canAssign && (
                      <label>Responsable
                        <select aria-label={`Asignar responsable para ${item.title}`} value={item.assignedTo?.id ?? ""} disabled={busyId === item.id} onChange={(event) => void changeAssignment(item.id, event.target.value)}>
                          <option value="">Sin asignar</option>
                          {assignees.map((person) => <option key={person.id} value={person.id}>{person.displayName}</option>)}
                        </select>
                      </label>
                    )}
                    {item.canUpdateStatus && (
                      <label>Actualizar estado
                        <select aria-label={`Actualizar estado de ${item.title}`} value={item.status} disabled={busyId === item.id} onChange={(event) => void changeStatus(item.id, event.target.value as RequestStatus)}>
                          {!item.canAssign && !["in_progress", "needs_information", "completed"].includes(item.status) && <option value={item.status} disabled>{statusLabels[item.status]}</option>}
                          {item.canAssign && <option value="submitted">Recibida</option>}
                          {item.canAssign && <option value="reviewing">En revisión</option>}
                          <option value="in_progress">En producción</option>
                          <option value="needs_information">Falta información</option>
                          <option value="completed">Completada</option>
                          {item.canAssign && <option value="rejected">No aprobada</option>}
                        </select>
                      </label>
                    )}
                    {item.assignedTo && <span className="request-assignee">Asignada a {item.assignedTo.displayName}</span>}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {modalOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !saving) setModalOpen(false); }}>
        <section className="modal-card modal-wide" role="dialog" aria-modal="true" aria-labelledby="request-modal-title">
          <div className="modal-heading">
            <div><p className="overline">NUEVO PEDIDO</p><h2 id="request-modal-title">Solicitud de difusión</h2><p className="modal-subtitle">Completá la información para que Comunicaciones pueda evaluar y organizar el trabajo.</p></div>
            <button className="modal-close" onClick={() => setModalOpen(false)} disabled={saving || Boolean(pendingUploadRequestId)} aria-label="Cerrar">×</button>
          </div>
          <form className="modal-form request-form" onSubmit={handleCreate}>
            <label htmlFor="request-department">Departamento solicitante</label>
            <select id="request-department" required value={form.departmentId} onChange={(event) => setForm({ ...form, departmentId: event.target.value })}>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </select>
            <h3>Datos del responsable</h3>
            <div className="request-form-grid">
              <div><label htmlFor="request-contact-name">Nombre del responsable</label><input id="request-contact-name" required maxLength={120} value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} /></div>
              <div><label htmlFor="request-contact-phone">Teléfono</label><input id="request-contact-phone" required maxLength={40} value={form.contactPhone} onChange={(event) => setForm({ ...form, contactPhone: event.target.value })} /></div>
            </div>
            <label htmlFor="request-contact-email">Correo electrónico</label>
            <input id="request-contact-email" type="email" required maxLength={320} value={form.contactEmail} onChange={(event) => setForm({ ...form, contactEmail: event.target.value })} />
            <h3>Información de la actividad</h3>
            <label htmlFor="request-title">Título del pedido</label>
            <input id="request-title" required minLength={4} maxLength={160} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="Ej. Anuncio del programa especial" />
            <label htmlFor="request-description">¿Qué necesitás comunicar?</label>
            <textarea id="request-description" required minLength={10} maxLength={5000} rows={4} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Contanos el objetivo, los datos importantes y el público al que está dirigido." />
            <label htmlFor="request-objective">Objetivo de la actividad</label>
            <textarea id="request-objective" required minLength={5} maxLength={2000} rows={2} value={form.objective} onChange={(event) => setForm({ ...form, objective: event.target.value })} />
            <div className="request-form-grid">
              <div><label htmlFor="request-event-date">Fecha de la actividad</label><input id="request-event-date" type="date" required value={form.eventDate} onChange={(event) => setForm({ ...form, eventDate: event.target.value })} /></div>
              <div><label htmlFor="request-event-time">Horario</label><input id="request-event-time" type="time" value={form.eventTime} onChange={(event) => setForm({ ...form, eventTime: event.target.value })} /></div>
            </div>
            <label htmlFor="request-location">Lugar</label>
            <input id="request-location" required maxLength={240} value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} />
            <label htmlFor="request-audience">Público al que está dirigida</label>
            <input id="request-audience" required maxLength={500} value={form.targetAudience} onChange={(event) => setForm({ ...form, targetAudience: event.target.value })} />
            <label className="request-public-toggle"><input type="checkbox" checked={form.openToPublic} onChange={(event) => setForm({ ...form, openToPublic: event.target.checked, publishToWebsite: event.target.checked ? form.publishToWebsite : false })} /> ¿Está abierta a personas que no pertenecen a la iglesia?</label>
            <h3>Material para difusión</h3>
            <label htmlFor="request-publication-text">Texto que desean publicar</label>
            <textarea id="request-publication-text" rows={3} maxLength={3000} required={form.publishToWebsite} value={form.publicationText} onChange={(event) => setForm({ ...form, publicationText: event.target.value, publishToWebsite: event.target.value.trim() ? form.publishToWebsite : false })} />
            <label className="request-public-toggle">
              <input type="checkbox" checked={form.publishToWebsite} disabled={!form.openToPublic || !form.publicationText.trim()} onChange={(event) => setForm({ ...form, publishToWebsite: event.target.checked })} />
              Solicitar publicación en la web institucional (requiere actividad abierta al público y texto de publicación)
            </label>
            <label htmlFor="request-required-info">Información que debe aparecer obligatoriamente</label>
            <textarea id="request-required-info" rows={2} maxLength={2000} value={form.requiredInformation} onChange={(event) => setForm({ ...form, requiredInformation: event.target.value })} />
            <label htmlFor="request-attachments">Fotografías, diseños o documentos (hasta 10 archivos)</label>
            <input
              id="request-attachments"
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,.pdf,image/jpeg,image/png,image/webp,application/pdf"
              disabled={saving}
              onChange={(event) => {
                const files = Array.from(event.target.files ?? []);
                if (files.length > 10 || files.some((file) => file.size > 10 * 1024 * 1024)) {
                  setError("Podés seleccionar hasta 10 archivos y cada uno debe pesar como máximo 10 MB.");
                  event.currentTarget.value = "";
                  setSelectedFiles([]);
                  return;
                }
                setError("");
                setSelectedFiles(files);
              }}
            />
            <p className="form-hint">
              Formatos permitidos: JPG, PNG, WebP y PDF. Máximo 10 MB por archivo.
              Los videos se coordinan directamente por WhatsApp.
              {selectedFiles.length > 0 ? ` ${selectedFiles.length} archivo(s) seleccionado(s).` : ""}
            </p>
            {pendingUploadRequestId && (
              <p className="form-hint">La solicitud ya está registrada. Al volver a enviar se intentará cargar únicamente los adjuntos pendientes.</p>
            )}
            <div className="request-form-grid">
              <div><label htmlFor="request-type">Tipo de trabajo</label><select id="request-type" value={form.requestType} onChange={(event) => setForm({ ...form, requestType: event.target.value as RequestType })}>
                {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select></div>
              <div><label htmlFor="request-date">Fecha en que lo necesitás</label><input id="request-date" type="date" value={form.desiredDate} onChange={(event) => setForm({ ...form, desiredDate: event.target.value })} /></div>
            </div>
            {error && <p className="form-error" role="alert">{error}</p>}
            <div className="modal-actions">
              <button type="button" className="button button-secondary" onClick={() => setModalOpen(false)} disabled={saving || Boolean(pendingUploadRequestId)}>Cancelar</button>
              <button className="button button-primary" disabled={saving || !form.departmentId}>{saving ? "Enviando…" : pendingUploadRequestId ? "Reintentar carga de adjuntos" : "Enviar solicitud"}</button>
            </div>
          </form>
        </section>
      </div>}
    </section>
  );
}
