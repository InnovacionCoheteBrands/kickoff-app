# World Cup AI Photo Transformation App

## Overview

This is a web application that transforms user photos into epic World Cup celebration moments using AI for **Milenium Construcasa** branding. Users can capture a photo via their webcam, select their favorite national team, and the app uses Google's Gemini AI to transform the image into a stadium scene where the user appears as a champion wearing the selected country's jersey and holding the Milenium trophy.

The app follows a step-by-step workflow: camera permission request → live preview → country selection → photo capture → AI transformation with progress tracking → final result display with download option.

### Country Selection
Users can choose from 6 national teams:
- **Germany** (Alemania)
- **Mexico** (México)
- **Spain** (España)
- **England** (Inglaterra)
- **Argentina** (Argentina)
- **Brazil** (Brasil)

Each country has a jersey reference image that is sent to the AI for accurate jersey rendering.

### Branding Elements
- **Jerseys**: National team jerseys matching the selected country (reference images sent to AI)
- **Trophy**: Custom Milenium Construcasa golden trophy with house icons (image reference sent to AI)
- **Confetti/Papers**: Colorful papers flying in different planes with Milenium branding colors (red, yellow, cyan, lime green, black) - these don't cover foreground people
- **Stadium Background**: Dark dramatic stadium with country flags and bengalas (flares)
- **Logo Overlay**: Milenium Construcasa logo automatically added to the top-right corner of every generated image
- **Assets Location**: 
  - Logo: `attached_assets/logo_milenium__*.png`
  - Trophy: `attached_assets/Base_Kickoff_2026_*.jpg`
  - Jerseys: `attached_assets/image_*.png` and `attached_assets/Selección_Mexicana_*.jfif`

## User Preferences

Preferred communication style: Simple, everyday language.

## System Architecture

### Frontend Architecture
- **Framework**: React 18 with TypeScript
- **Routing**: Wouter (lightweight React router)
- **State Management**: TanStack React Query for server state, React useState for local state
- **Styling**: Tailwind CSS with shadcn/ui component library (New York style)
- **Animations**: Framer Motion for smooth UI transitions
- **Build Tool**: Vite with hot module replacement

The frontend is a single-page application with a main Home page that manages camera access, photo capture, and displays transformation results. The UI follows sports-themed design guidelines with Inter and Bebas Neue fonts.

### Backend Architecture
- **Framework**: Express.js with TypeScript
- **Server**: Node.js with HTTP server
- **API Pattern**: RESTful JSON API with Zod validation
- **Development**: Vite middleware integration for HMR

The backend exposes a `/api/transform` endpoint that receives base64 image data, constructs an AI prompt, and returns the transformed image.

### AI Integration
- **Provider**: Replit AI Integrations (Gemini-compatible API)
- **Model**: `gemini-2.5-flash-image` for image-to-image transformation
- **Client**: `@google/genai` SDK configured with Replit's base URL
- **Pattern**: Image transformation using detailed prompts that preserve facial features while adding World Cup stadium context

The AI integration is encapsulated in `server/replit_integrations/image/` with a reusable `generateImage` function and pre-configured client.

### Data Storage
- **ORM**: Drizzle ORM with PostgreSQL dialect
- **Schema**: Users table and GeneratedImages table for storing transformation results
- **Current Implementation**: In-memory storage (MemStorage class) as a fallback when database is not provisioned
- **Session Storage**: connect-pg-simple for PostgreSQL sessions

The schema is defined in `shared/schema.ts` using Drizzle's pgTable definitions with Zod integration for type-safe inserts.

### State Flow
1. User grants camera permission
2. Live video stream displayed in canvas
3. User selects their favorite national team from 6 options
4. User captures photo (stored as base64)
5. Frontend sends image + country selection to `/api/transform`
6. Backend loads corresponding jersey image and constructs country-specific prompt
7. Gemini generates transformed image with national team jersey, trophy, and Milenium confetti
8. Backend overlays Milenium logo on top-right corner using Sharp
9. Generated image returned and stored in database
10. Frontend displays result with download option

## External Dependencies

### AI Services
- **Replit AI Integrations**: Provides Gemini API access via environment variables `AI_INTEGRATIONS_GEMINI_API_KEY` and `AI_INTEGRATIONS_GEMINI_BASE_URL`

### Database
- **PostgreSQL**: Required for production use (connection via `DATABASE_URL` environment variable)
- **Drizzle Kit**: Database migrations via `npm run db:push`

### Key NPM Packages
- `@google/genai`: Google Generative AI SDK for image generation
- `drizzle-orm` / `drizzle-zod`: Type-safe database operations
- `@tanstack/react-query`: Server state management
- `framer-motion`: Animation library
- `shadcn/ui` components via Radix UI primitives
- `express-session` with `connect-pg-simple`: Session management

### Fonts (External)
- Inter (Google Fonts): Primary UI font
- Bebas Neue (Google Fonts): Display/accent font for headlines