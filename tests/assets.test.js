import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { brotliDecompressSync, gunzipSync } from 'node:zlib'
import { loadAssets, serveAsset } from '../server/assets.js'

test('prebuilt assets negotiate Brotli, gzip and identity without exposing duplicate URLs',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'sunset-assets-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const dir=join(cwd,'dist')
  mkdirSync(join(dir,'assets'),{recursive:true})
  const body=Buffer.from('console.log("Ready to play")\n'.repeat(80))
  writeFileSync(join(dir,'index.html'),body)
  writeFileSync(join(dir,'assets','game-test.js'),body)
  writeFileSync(join(dir,'assets','font.woff2'),body)
  execFileSync(process.execPath,[fileURLToPath(new URL('../server/compress.js',import.meta.url))],{cwd})
  const files=loadAssets(dir)
  assert.equal(files.size,3)

  function request(path,accept,etag) {
    const headers={}
    const res={
      status:200,
      writeHead(status){this.status=status;return this},
      setHeader(key,value){headers[key]=value},
      end(data){return {status:this.status,headers,data}},
    }
    return serveAsset({headers:{'accept-encoding':accept,'if-none-match':etag}},res,files.get(path))
  }

  const js='/assets/game-test.js'
  const br=request(js,'gzip, br')
  assert.equal(br.headers['Content-Encoding'],'br')
  assert.equal(br.headers.Vary,'Accept-Encoding')
  assert.match(br.headers['Cache-Control'],/immutable/)
  assert.deepEqual(brotliDecompressSync(br.data),body)
  const gzip=request(js,'gzip, br;q=0')
  assert.equal(gzip.headers['Content-Encoding'],'gzip')
  assert.deepEqual(gunzipSync(gzip.data),body)
  assert.equal(request(js,'gzip;q=0.9, br;q=0.4').headers['Content-Encoding'],'gzip')
  assert.equal(request(js,'*;q=0').status,406)
  assert.deepEqual(request(js).data,body)
  assert.deepEqual(request('/assets/font.woff2','br,gzip').data,body)
  assert.equal(request(js+'.br','br').status,404)

  const index=request('/index.html','br')
  assert.match(index.headers['Cache-Control'],/no-cache/)
  const fresh=request('/index.html','gzip',index.headers.ETag)
  assert.equal(fresh.status,304)
  assert.equal(fresh.data,undefined)
  assert.equal(request('/index.html','gzip','"different"').status,200)
})
