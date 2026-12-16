import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { installRooms } from './rooms.js'

const host = process.env.PUBLIC_HOST
const mime = {
  '.js':'text/javascript; charset=utf-8', '.css':'text/css', '.svg':'image/svg+xml',
  '.html':'text/html; charset=utf-8', '.woff2':'font/woff2', '.woff':'font/woff',
}
const assets = new Map()
for (const path of readdirSync('dist',{recursive:true})) {
  const type = mime[extname(path)]
  if (!type) continue
  const body = readFileSync('dist/'+path)
  assets.set('/'+path,{body,type,gz:body.length>1400 ? gzipSync(body) : null})
}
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
  if (!asset) return res.writeHead(404).end()
  const zip = asset.gz && /\bgzip\b/.test(req.headers['accept-encoding'])
  // Preserve the game page and its same-origin script policy at the edge.
  const cache = url.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, no-cache, no-transform'
  res.setHeader('Cache-Control',cache)
  if (zip) res.setHeader('Content-Encoding','gzip')
  res.setHeader('Content-Type',asset.type)
  res.setHeader('Vary','Accept-Encoding')
  res.end(zip ? asset.gz : asset.body)
})
server.on('upgrade',(req,socket)=>{ if (req.url !== '/play') socket.destroy() })
installRooms(server,host)
server.listen(Number(process.env.PORT || 8080),process.env.BIND || '127.0.0.1')
