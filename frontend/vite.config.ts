import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // Lets VS Code's port-forwarding / dev tunnels reach this server —
    // Vite rejects requests with an unrecognized Host header by default,
    // and a tunnel's hostname isn't known ahead of time.
    host: true,
    allowedHosts: true,
  },
})
