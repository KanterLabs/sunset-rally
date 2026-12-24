import { createServer } from 'node:http'
import { loadAssets, serveAsset } from './assets.js'
import { installEights } from './eights.js'
import { installHockey } from './hockey.js'
import { installRooms } from './rooms.js'

const {PUBLIC_HOST,LEGACY_HOST}=process.env
const hosts=[PUBLIC_HOST,LEGACY_HOST].filter(Boolean)
const assets = loadAssets('dist')
const server = createServer((req,res)=>{
  const url = req.url.split('?')[0]
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('X-Robots-Tag','noindex, nofollow')
  res.setHeader('X-Game-Revision', process.env.REVISION || 'local')
  res.setHeader('Referrer-Policy','no-referrer')
  res.setHeader('Content-Security-Policy',"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
  if (hosts.length && !hosts.includes(req.headers.host) && !(url==='/readyz' && req.headers.host==='127.0.0.1:8080')) {
    res.writeHead(404).end()
    return
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (url === '/readyz') {
    res.writeHead(200, {'Content-Type':'text/plain','Cache-Control':'no-store'}).end('ready\n')
    return
  }
  if (url==='/crazy-eights' || url==='/air-hockey' || url==='/ping-pong') {
    return res.writeHead(308,{Location:req.url.replace(url,url+'/')}).end()
  }
  const legacy=LEGACY_HOST && req.headers.host===LEGACY_HOST
  if (legacy && url==='/arcade' && PUBLIC_HOST) {
    return res.writeHead(302,{Location:'https://'+PUBLIC_HOST+'/'}).end()
  }
  const page=legacy && url==='/' ? '/ping-pong/' : url
  const asset = assets.get(page.endsWith('/') ? page+'index.html' : page)
  serveAsset(req,res,asset)
})
server.on('upgrade',(req,socket)=>{ if (req.url !== '/eights' && req.url !== '/play' && req.url !== '/hockey') socket.destroy() })
installRooms(server,hosts)
installEights(server,hosts)
installHockey(server,hosts)
server.listen(Number(process.env.PORT || 8080),process.env.BIND || '127.0.0.1')
