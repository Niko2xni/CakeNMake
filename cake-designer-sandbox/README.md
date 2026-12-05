# Cake Designer Sandbox

A self-contained, headerless 3D cake designer sandbox with **live pricing** and **Cake AI** built in. Users can freely design cakes in memory without saving, authentication, or sending to a bakery.

## Run Standalone

```bash
npm install
npm run dev
```

## Live Prices

**Works out of the box with zero configuration.** The exact bakery pricing engine (`src/lib/cakePricingRules.js`) runs directly in the browser to compute live PHP estimates and itemized breakdowns in `PricingPanel`.

## Cake AI

`vite.config.js` automatically mounts a built-in `/api/cake-ai/*` server middleware (`server/cakeAiMiddleware.js`) during both `npm run dev` and `npm run preview`, keeping API keys server-side.

To enable Cake AI:
1. Copy `.env.example` to `.env`.
2. Set `AI_PROVIDER` (`vercel`, `openrouter`, `anthropic`, or `gemini`) and fill in its API key (and model if using `vercel` / `openrouter`).
3. Restart `npm run dev`.

Alternatively, if you already have the main CakeNMake backend running, just set:

```env
VITE_API_BASE_URL=http://localhost:5000/api
```

## Copy Into Another React + Vite + Tailwind Project

1. Copy `src/components/`, `src/hooks/`, `src/lib/`, `src/pages/DesignerSandbox.jsx`, `src/services/api.js`, `server/cakeAiMiddleware.js`, and `public/fonts/` into your target project.
2. Ensure `@` resolves to `./src` and mount `createCakeAiMiddleware` in your `vite.config.js` (or set `VITE_API_BASE_URL`).
3. Install the dependencies listed in `package.json`.
4. Merge the CSS variables and utility classes from `src/index.css` and `tailwind.config.js`.
5. Import and render `<DesignerSandbox />` anywhere:
   ```jsx
   import DesignerSandbox from '@/pages/DesignerSandbox';
   ```
