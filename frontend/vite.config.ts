import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { s01MockPlugin } from './dev/s01Mock.ts'

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:8080'
  const mockEnabled =
    command === 'serve' && ['s01-mock', 'a06-mock', 's02-mock'].includes(mode)

  return {
    plugins: [
      react(),
      ...(mockEnabled
        ? [
            s01MockPlugin({
              adminPreview: mode === 'a06-mock',
              lossReports: mode === 's02-mock',
            }),
          ]
        : []),
    ],

    define: mockEnabled
      ? { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify('') }
      : undefined,

    server: {
      host: '0.0.0.0',
      port: 5173,
      strictPort: true,
      proxy: mockEnabled
        ? undefined
        : {
            '/api': {
              target: apiTarget,
              changeOrigin: env.VITE_API_PROXY_CHANGE_ORIGIN !== 'false',
            },
          },
    },
  }
})