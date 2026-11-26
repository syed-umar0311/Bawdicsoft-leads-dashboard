import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { leadsServerPlugin } from './server/leadsAdmin'

export default defineConfig(({ mode }) => {
  // Load all env vars (not only VITE_*); the server-side ones never reach the browser bundle.
  const env = loadEnv(mode, '.', '')

  return {
    plugins: [
      react(),
      tailwindcss(),
      // Local equivalent of the Vercel functions in api/:
      //   GET /api/leads, DELETE /api/admin/leads/:id
      leadsServerPlugin({
        LEADS_API_ORIGIN: env.LEADS_API_ORIGIN,
        LEADS_API_TOKEN: env.LEADS_API_TOKEN,
        MONGODB_URI: env.MONGODB_URI,
        MONGODB_DB: env.MONGODB_DB,
        MONGODB_DNS_SERVERS: env.MONGODB_DNS_SERVERS,
        ADMIN_KEY: env.ADMIN_KEY,
      }),
    ],
  }
})
