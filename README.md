# CakeNMake — 3D Custom Cake Design & Bakery Operations Platform

> An end-to-end web platform featuring interactive 3D cake design, AI-assisted cake customization, multi-role bakery management, real-time pricing calculation, customer/team chat with moderation, reservation tracking, and asynchronous blueprint PDF generation.

---

## Project Overview

**CakeNMake** is a capstone web application designed to bridge the gap between clients wanting custom cakes and bakeries managing custom cake orders.

The platform allows clients to visually customize 3D cake models in real time—adjusting tiers, sponge flavors, exterior finishes (including procedural Lambeth piping), borders, lettering, toppings, colors, and dimensions—either manually or through **Cake AI**, while automatically computing pricing based on bakery-defined price books.

Bakeries use dedicated administration dashboards to manage incoming custom reservations, record down payments, adjust pricing structures, moderate and respond to customer messages, coordinate in team chat, and generate printable cake assembly blueprints.

---

## Key Features

### 1. Interactive 3D Cake Designer (`Three.js`)
- **Parametric Cake Geometry**: Real-time rendering of multi-tiered cakes with configurable radius, height, tier count, and shape.
- **Sponge & Exterior Finishes**: Supports naked/unfrosted, smooth fondant/buttercream, and procedural Victorian Lambeth piping (swag drapes, pearl rosettes, teardrops, and Fleur-de-lis motifs).
- **Borders, Lettering & Decorations**: Customizable edge borders, piping/buttercream lettering, color pickers, and custom toppers.
- **Real-time Price Estimation**: Instant price recalculation as tiers, decorations, or dimensions change.

### 2. Cake AI Assistant
- **Natural-Language Cake Editing**: Tool-calling AI assistant supporting Vercel AI Gateway, OpenRouter, Anthropic, and Google Gemini providers.
- **Reference Images & Dictation**: Optional cake reference image analysis and browser speech-to-text dictation.
- **Usage & Cost Controls**: Per-user/guest rate limits, daily token budgets, and persistent per-design AI chat history.

### 3. Multi-Role User Portals & Real-Time Chat
- **Client Portal**: Browse templates, save/load custom 3D cake designs, submit simulated checkouts/reservations, track order status, and message bakeries in real time.
- **Bakery Admin Portal**: Manage reservations and record verified down payments, maintain price books and pricing presets, manage templates/employees, review held messages, and communicate via Customer Chat and Team Chat (`Socket.IO`).
- **Platform Admin Portal**: Manage multi-bakery listings, platform-wide metadata, and system settings.

### 4. Asynchronous Blueprint & Receipt Engine
- **BullMQ + Redis Task Queue**: Offloads resource-intensive PDF and image rendering tasks to a background worker process.
- **Puppeteer PDF Generation**: Generates high-resolution cake blueprint cards and order receipts asynchronously without blocking the main Express API server.

---

## Technology Stack

| Domain | Tech Stack |
| :--- | :--- |
| **Frontend Framework** | React 18, Vite 6 |
| **3D Graphics & Styling** | Three.js, Tailwind CSS, Lucide React, Framer Motion, Radix UI |
| **State & Routing** | TanStack React Query, React Router DOM (v7), Fetch API |
| **Real-Time Communication** | Socket.IO (`socket.io`, `socket.io-client`) |
| **Backend Framework** | Node.js (v22+), Express.js (v5) |
| **Database & Caching** | MongoDB (Mongoose), Redis (`ioredis`) |
| **Async Task Queue** | BullMQ |
| **AI Providers** | Vercel AI Gateway, OpenRouter, Anthropic (`@anthropic-ai/sdk`), Google Gemini (`@google/genai`) |
| **Media & PDF Processing** | Cloudinary API, Puppeteer, jsPDF, html2canvas |
| **Authentication & Security** | Firebase Authentication (`firebase`, `firebase-admin`), JWT, bcryptjs, express-rate-limit, CORS |
| **Payments** | Simulated checkout with manual staff down-payment recording (no live Stripe/PayMongo charging enabled) |
| **Testing & Tooling** | Vitest (client), Node.js built-in test runner (`node --test`, server), ESLint, Nodemon, TypeScript (`jsconfig.json`) |

---

## Database Models (`server/src/models/`)

- **Cake & Templates**: `Design.js`, `Blueprint.js`, `Template.js`, `TemplateSection.js`
- **Orders & Pricing**: `Reservation.js`, `PriceBook.js`, `PricingPreset.js`, `PricingChangeLog.js`
- **Chat & Moderation**: `Conversation.js`, `Message.js`, `TeamMessage.js`, `ChatGate.js`, `SupportRequest.js`
- **Users & Platform**: `User.js`, `Platform.js`, `BakeryAuditLog.js`

---

## Getting Started

### Prerequisites
- **Node.js**: `v22.0.0` or higher (required by `server/package.json`)
- **MongoDB**: Local instance (`mongodb://localhost:27017`) or MongoDB Atlas URI
- **Redis**: Running instance (e.g. `localhost:6379`) for BullMQ queues and production AI usage limits
- **Firebase & Cloudinary**: Firebase project credentials for authentication and Cloudinary credentials for image/blueprint uploads

---

### 1. Backend Setup

```bash
# Navigate to server directory
cd server

# Install dependencies
npm install

# Configure server/.env with MongoDB, Redis, Firebase Admin, Cloudinary,
# and optional AI provider settings (see docs/ for details)

# Start backend development server
npm run dev
```

The API server runs on `http://localhost:5000` by default.

---

### 2. Frontend Setup

```bash
# Navigate to client directory
cd client

# Install dependencies
npm install

# Start Vite development server
npm run dev
```

The client application runs at `http://localhost:5173`.

---

### 3. Available Scripts

#### Client (`/client`)
- `npm run dev`: Launch Vite dev server.
- `npm run build`: Build production web bundle.
- `npm run preview`: Preview production build locally.
- `npm run typecheck`: Run TypeScript type-checking against `jsconfig.json`.
- `npm run lint`: Run ESLint checks (`npm run lint:fix` to auto-fix).
- `npm run test`: Run unit tests with Vitest (`npm run test:watch` for watch mode).

#### Server (`/server`)
- `npm run dev`: Launch backend server using Nodemon.
- `npm start`: Start server in production mode.
- `npm test`: Run backend tests with `node --test`.

---

## Documentation

Detailed feature and setup guides live in [`docs/`](docs/):

- [Orders workflow](docs/orders-workflow.md)
- [Customer chat moderation](docs/chat-moderation.md)
- [Profile and chat image uploads (Cloudinary)](docs/cloudinary-image-setup.md)
- [Cake AI with Vercel AI Gateway](docs/vercel-ai-setup.md)
- [AI borders and cake text](docs/ai-border-and-text-tools.md)
- [Designer AI chat persistence](docs/ai-chat-persistence.md)
- [Cake reference images and dictation](docs/ai-reference-and-speech.md)
- [AI response cost controls](docs/ai-response-cost-controls.md)
- [AI usage limits](docs/ai-usage-limits.md)

---

## License

This repository is developed as a capstone project for **CakeNMake**. All rights reserved.
