# Gestión de Comunicaciones

Aplicación privada para organizar el trabajo del Ministerio de Comunicaciones. Este repositorio contiene únicamente el sistema interno; la web institucional pública se desarrolla en un repositorio independiente.

## Alcance

- Recibir y administrar solicitudes de difusión enviadas por departamentos y ministerios.
- Revisar, aprobar, rechazar y dar seguimiento a las solicitudes.
- Solicitar por separado la publicación de una actividad en la web institucional.
- Mantener un estado editorial independiente: pendiente de aprobación, aprobada, rechazada o publicada.
- Consultar una cola autenticada con contenido aprobado y campos públicos mínimos, sin datos de contacto ni notas internas.
- Organizar actividades y sus jornadas, responsables, estados y observaciones.
- Planificar eventos y consultar una agenda compartida.
- Programar recordatorios personales y recibir notificaciones internas.
- Administrar departamentos, usuarios y permisos.

Las solicitudes aprobadas quedan disponibles en una cola interna autenticada (`GET /api/v1/admin/diffusion-requests/website-publication-queue`) con un contrato de datos públicos mínimo. La web institucional todavía no consume esa cola: la integración entre repositorios requerirá definir autenticación servidor a servidor y registrar la publicación externa. La aprobación en este sistema no implica publicación automática.

## Aplicaciones

- `frontend/`: Next.js, React y TypeScript.
- `backend/`: NestJS, PostgreSQL y TypeORM.
- `docs/`: documentación técnica y decisiones de arquitectura.

Cada aplicación mantiene su propio `package.json`, dependencias y `package-lock.json`.

## Requisitos

- Node.js 24.x.
- npm.
- PostgreSQL.

## Instalación

En una terminal para el frontend:

```bash
cd frontend
npm install
npm run dev -- --port 3001
```

En otra terminal para el backend:

```bash
cd backend
cp .env.example .env
# Configurar DATABASE_URL con una base PostgreSQL local
npm install
npm run start:dev
```

- Panel: http://localhost:3001/ingresar
- API: http://localhost:3000/api/v1/health
- Swagger: http://localhost:3000/api/docs cuando `SWAGGER_ENABLED=true`

## Verificaciones

Frontend:

```bash
npm run lint
npm run typecheck
npm run build
```

Backend:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Criterios del proyecto

- Acceso privado mediante autenticación y permisos.
- Las solicitudes de difusión mantienen su propio flujo de aprobación.
- Las actividades y sus jornadas no se duplican como eventos independientes.
- La información aprobada se prepara para una futura integración con la web pública, que no forma parte de este repositorio.
- Las migraciones se revisan y validan antes de ejecutarse en una base de datos real.
- Los cambios se integran mediante Pull Request y revisión; no se realizan merges automáticos.
