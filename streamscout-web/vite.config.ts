import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
// A new id per build. The app compares it with /version.json to notice when a newer version is live.
const BUILD_ID = Date.now().toString(36)
function versionFile(): Plugin {
return {
name: 'emit-version-file',
generateBundle() {
this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ build: BUILD_ID }) })
},
}
}
// In dev, /api is proxied to the FastAPI server so no CORS setup is needed.
export default defineConfig({
plugins: [react(), versionFile()],
define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
server: {
port: 5173,
proxy: { '/api': { target: 'http://localhost:8000', changeOrigin: true } },
},
})
