import { defineConfig } from 'vite'
import { installEights } from './server/eights.js'
import { installHockey } from './server/hockey.js'
import { installRooms } from './server/rooms.js'

function rooms(server) {
  if (server.httpServer) {
    installRooms(server.httpServer)
    installHockey(server.httpServer)
    installEights(server.httpServer)
  }
}

// Fetch the scene and the two typefaces visible on the menu straight from
// the HTML. The menu module can run independently of the renderer download.
function preloadGame(html,{bundle}) {
  if (!bundle || !html.includes('Sunset Rally ·')) return
  const tags=[]
  for (const asset of Object.values(bundle)) {
    const href='/'+asset.fileName
    if (asset.type==='chunk' && ['three','scene'].includes(asset.name)) {
      tags.push({tag:'link',attrs:{rel:'modulepreload',crossorigin:true,href}})
    }
    if (/barlow-latin-(800-normal|900-italic)-.*\.woff2$/.test(href)) {
      tags.push({tag:'link',attrs:{rel:'preload',as:'font',type:'font/woff2',crossorigin:true,href}})
    }
  }
  return tags.map(tag=>({...tag,injectTo:'head'}))
}
export default defineConfig({
  plugins:[{ name:'sunset-rooms', configureServer:rooms, configurePreviewServer:rooms },
    {name:'sunset-preload',apply:'build',transformIndexHtml:preloadGame}],
  optimizeDeps:{include:['three','three/addons/utils/BufferGeometryUtils.js']},
  build:{ rollupOptions:{ input:['index.html','ping-pong/index.html','air-hockey/index.html','crazy-eights/index.html'], output:{ manualChunks:{three:['three']} } } },
})
