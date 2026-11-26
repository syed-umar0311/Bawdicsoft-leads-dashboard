import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { leadsAdminPlugin } from './server/leadsAdmin'

export default defineConfig(({ mode }) => {
  // Load all env vars (not only VITE_*) so the token stays server-side.
  const env = loadEnv(mode, '.', '')
  const target = env.LEADS_API_ORIGIN || 'https://bawdicsoft-sales-agent.onrender.com'
  const token = env.LEADS_API_TOKEN

  // The upstream API does not allow the Authorization header via CORS,
  // so the browser calls /api/* on the Vite server, which forwards it with the token.
  const proxy = {
    '/api': {
      target,
      changeOrigin: true,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    },
  }

  return {
    plugins: [
      react(),
      tailwindcss(),
      // DELETE /admin-api/leads/:id — removes a lead and all its data from MongoDB.
      leadsAdminPlugin({
        mongoUri: env.MONGODB_URI,
        dbName: env.MONGODB_DB,
        dnsServers: env.MONGODB_DNS_SERVERS,
      }),
    ],
    server: { proxy },
    preview: { proxy },
  }
})
