import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const kinds = { '.html': 'text/html', '.js': 'text/javascript', '.jpg': 'image/jpeg', '.png': 'image/png', '.wasm': 'application/wasm' }
createServer(async (ask, answer) => {
  const path = normalize(decodeURIComponent(new URL(ask.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  try {
    const data = await readFile(join(root, path === '/' ? 'index.html' : path))
    answer.writeHead(200, { 'content-type': kinds[extname(path)] ?? (path === '/' ? 'text/html' : 'application/octet-stream'), 'cache-control': 'no-store', 'content-length': data.length })
    answer.end(data)
  } catch { answer.writeHead(404).end('Not here') }
}).listen(Number(process.argv[2] ?? 5830), '127.0.0.1')
