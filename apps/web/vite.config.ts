import { defineConfig } from 'vite'
import { varlockCloudflareVitePlugin } from '@varlock/cloudflare-integration'
import tailwindcss from '@tailwindcss/vite'
import tsConfigPaths from 'vite-tsconfig-paths'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'

export default defineConfig({
  server: {
    port: 3000,
  },
  plugins: [
    // Wraps @cloudflare/vite-plugin; validates .env.schema and injects env as Worker bindings.
    varlockCloudflareVitePlugin({ viteEnvironment: { name: 'ssr' } }),
    tailwindcss(),
    tsConfigPaths(),
    tanstackStart(),
    // react's vite plugin must come after start's vite plugin
    viteReact(),
  ],
})
