import { defineConfig } from 'vite'
import { installRooms } from './server/rooms.js'

function rooms(server) {
  if (server.httpServer) installRooms(server.httpServer)
}
export default defineConfig({
  plugins:[{ name:'sunset-rooms', configureServer:rooms, configurePreviewServer:rooms }],
  build:{ rollupOptions:{ output:{ manualChunks:{three:['three']} } } },
})
