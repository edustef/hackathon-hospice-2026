import { defineConfig } from 'vite'
import { cloudflare } from '@cloudflare/vite-plugin'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ mode, command, isPreview }) => ({
  server: {
    fs: { deny: ['.env', '.env.*', '**/*.local', '**/.dev.vars*', '*.{crt,pem}', '**/.git/**'] },
  },
  resolve: { tsconfigPaths: true },
  plugins: [
    mode !== 'test' &&
      cloudflare({
        viteEnvironment: { name: 'ssr' },
        // Vite serves source modules and virtual TanStack assets only in development.
        config:
          command === 'serve' && !isPreview
            ? { assets: { binding: 'ASSETS', run_worker_first: false } }
            : undefined,
      }),
    tailwindcss(),
    tanstackStart(),
    viteReact(),
  ],
}))
