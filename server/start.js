import { createServer } from 'node:http'
import { loadAssets, serveAsset } from './assets.js'
import { installRooms } from './rooms.js'

const host = process.env.PUBLIC_HOST
const assets = loadAssets('dist')
const server = createServer((req,res)=>{
  const url = req.url.split('?')[0]
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('X-Game-Revision', process.env.REVISION || 'local')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  if (host && req.headers.host !== host && !(url==='/readyz' && req.headers.host==='127.0.0.1:8080')) {
    res.writeHead(404).end()
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (url === '/readyz') {
    res.writeHead(200, {'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ready\n')
    return
  }
  const asset = assets.get(url === '/' ? '/index.html' : url)
  serveAsset(req,res,asset)
})
server.on('upgrade',(req,socket)=>{ if (req.url !== '/play') socket.destroy() })
installRooms(server,host)
server.listen(Number(process.env.PORT || 8080),process.env.BIND || '127.0.0.1')
