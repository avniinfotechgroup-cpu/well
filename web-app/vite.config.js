import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

// Production configuration for AICTE deployment
const APP_BASE = '/well-management/web/'
const LOCAL_BACKEND_URL = 'http://localhost:5001'
const REMOTE_BACKEND_ORIGIN = 'https://internship.aicte-india.org/well-management/'

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => { 
  const env = loadEnv(mode, process.cwd(), '')
  const basePath = mode === 'production' ? APP_BASE : (env.VITE_BASE_PATH || '/')
  const useRemoteApi = env.VITE_USE_REMOTE_API === 'true'
  const proxyTarget = useRemoteApi
    ? REMOTE_BACKEND_ORIGIN
    : (env.VITE_BACKEND_URL || LOCAL_BACKEND_URL)

  return {
    plugins: [react()],
    base: basePath,
    server: {
      port: 3000,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
          secure: useRemoteApi,
        },
        '/uploads': {
          target: proxyTarget,
          changeOrigin: true,
          secure: useRemoteApi,
        },
        '/health': {
          target: proxyTarget,
          changeOrigin: true,
          secure: useRemoteApi,
        }
      }
    },
  build: {
    outDir: 'dist',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom'],
          router: ['react-router-dom'],
          charts: ['recharts'],
          maps: ['leaflet', 'react-leaflet']
        }
      }
    }
  },
  define: {
    'process.env.NODE_ENV': JSON.stringify(mode === 'production' ? 'production' : 'development'),
  }
  }
})
