# Peanut

Plataforma de identificacion y busqueda de perros perdidos. Monorepo con backend API y app movil.

## Estructura

```
peanut/
├── backend/    # API REST (NestJS + Drizzle + PostgreSQL)
├── mobile/     # App movil (Expo + React Native)
└── ml/         # TrufaNet: modelo biometrico de trufas (PyTorch). Ver ml/README.md
```

## Requisitos

- Node.js 18+
- PostgreSQL
- iOS Simulator o Android Emulator (para la app movil)

## Inicio rapido

### Backend

```bash
cd backend
npm install
```

Crea `backend/.env` con las siguientes variables:

```env
# Base de datos (PostgreSQL / Supabase)
DATABASE_URL="postgresql://user:pass@localhost:5432/peanut"
DIRECT_URL="postgresql://user:pass@localhost:5432/peanut"

# JWT
JWT_SECRET=tu_secreto
JWT_EXPIRES_IN=7d
JWT_REFRESH_EXPIRES_IN=30d

# SMTP (para recuperacion de contrasena)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=tu_correo@gmail.com
SMTP_PASS=tu_clave
EMAIL_FROM="Peanut <no-reply@peanut.com>"
```

Aplica las migraciones y carga los catalogos de razas y colores:

```bash
npm run db:migrate
npm run db:seed
```

La base necesita las extensiones `vector` (pgvector) y `postgis`; las migraciones las instalan. Requiere Node 22.12 o superior.

Levanta el servidor de desarrollo:

```bash
npm run start:dev
```

La API responde en `http://localhost:3001`. Para el reconocimiento de trufas debe estar corriendo TrufaNet (ver `ml/README.md`); las variables estan en `backend/.env.example`.

### Mobile

```bash
cd mobile
npm install
npm start
```

Configura `EXPO_PUBLIC_API_URL` apuntando a tu backend (en desarrollo, `http://localhost:3001`).

## Scripts disponibles

### Backend (`backend/`)

| Script | Descripcion |
|---|---|
| `npm run start:dev` | Servidor de desarrollo con hot-reload |
| `npm run build` | Compilar TypeScript |
| `npm start` | Servidor en produccion |
| `npm run db:migrate` | Aplicar migraciones pendientes |
| `npm run db:generate` | Crear una migracion a partir de cambios en `src/db/schema.ts` |
| `npm run db:seed` | Cargar razas y colores |
| `npm run noseprints:reembed` | Regenerar huellas de trufa tras cambiar de modelo |
| `npm run smoke` | Prueba de humo del API (solo contra una base de pruebas) |

### Mobile (`mobile/`)

| Script | Descripcion |
|---|---|
| `npm start` | Servidor Expo |
| `npm run ios` | Correr en simulador iOS |
| `npm run android` | Correr en emulador Android |
| `npm run lint` | Lint |

## Stack

- **Backend:** NestJS 11, Drizzle ORM, PostgreSQL + pgvector + PostGIS, pg-boss (cola de trabajos), JWT, Nodemailer
- **ML:** PyTorch (ResNet18 + ArcFace), FastAPI, MLflow
- **Mobile:** Expo 58, React Native 0.88, React Query, Zustand, React Native Paper

## Autenticacion

Todas las rutas requieren `Authorization: Bearer <token>` excepto:

- `POST /users/signup`
- `POST /users/login`
- `POST /users/recover-password`

El token se obtiene desde `/users/login`.
