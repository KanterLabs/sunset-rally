// Run once at build time. The live server only looks up ready-to-send bytes.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

for (const file of readdirSync('dist',{recursive:true})) {
  if (!/\.(js|css|html|svg)$/.test(file)) continue
  const path='dist/'+file
  const source=readFileSync(path)
  if (source.length<1024) continue
  writeFileSync(path+'.br',brotliCompressSync(source,{
    params:{[constants.BROTLI_PARAM_MODE]:constants.BROTLI_MODE_TEXT}
  }))
  writeFileSync(path+'.gz',gzipSync(source,{level:9}))
}
