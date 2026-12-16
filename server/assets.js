import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'

const mime = {
  '.js':'text/javascript; charset=utf-8', '.css':'text/css', '.svg':'image/svg+xml',
  '.html':'text/html; charset=utf-8', '.woff2':'font/woff2', '.woff':'font/woff',
}

export function loadAssets(dir) {
  const assets = new Map()
  const files = new Set(readdirSync(dir,{recursive:true}))
  for (const path of files) {
    const type = mime[extname(path)]
    if (!type) continue
    const read=name=>readFileSync(dir+'/'+name)
    const body=read(path)
    const etag='W/"'+createHash('sha256').update(body).digest('base64url')+'"'
    const cache=path.startsWith('assets/') ? 'public, max-age=31536000, immutable' :
      path.endsWith('.svg') ? 'public, max-age=86400' : 'public, no-cache, no-transform'
    const variants={identity:body}
    if (files.has(path+'.br')) variants.br=read(path+'.br')
    if (files.has(path+'.gz')) variants.gzip=read(path+'.gz')
    assets.set('/'+path,{type,etag,cache,variants})
  }
  return assets
}

function encoding(header='',variants) {
  const weights=new Map()
  for(const token of header.toLowerCase().split(',')) {
    const [name,q]=token.trim().split(/\s*;\s*q\s*=\s*/)
    weights.set(name,q===undefined?1:Number(q))
  }
  let best,quality=0
  for(const name of ['br','gzip','identity']) {
    if (!variants[name]) continue
    const rank=weights.get(name) ?? weights.get('*') ?? 0
    if (rank>quality) {
      best=name
      quality=rank
    }
  }
  if (best) return best
  if ((weights.get('identity') ?? weights.get('*'))!==0) return 'identity'
}

export function serveAsset(req,res,asset) {
  if (!asset) return res.writeHead(404).end()
  const {type,etag,cache,variants}=asset
  res.setHeader('Cache-Control',cache)
  res.setHeader('ETag',etag)
  res.setHeader('Vary','Accept-Encoding')
  const tags=req.headers['if-none-match']?.split(/\s*,\s*/)
  if (tags?.includes(etag) || tags?.includes('*')) return res.writeHead(304).end()
  const format=encoding(req.headers['accept-encoding'],variants)
  if (!format) return res.writeHead(406).end()
  if (format!=='identity') res.setHeader('Content-Encoding',format)
  res.setHeader('Content-Type',type)
  res.setHeader('Content-Length',variants[format].length)
  return res.end(variants[format])
}
