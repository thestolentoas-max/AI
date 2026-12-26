import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const files = new Map([
  ['index.html','text/html; charset=utf-8'],
  ['enhancements.css','text/css; charset=utf-8'],
  ['enhancements.js','text/javascript; charset=utf-8'],
  ['daily-tools.css','text/css; charset=utf-8'],
  ['daily-tools.js','text/javascript; charset=utf-8'],
  ['streak.css','text/css; charset=utf-8'],
  ['streak.js','text/javascript; charset=utf-8'],
  ['companion.js','text/javascript; charset=utf-8'],
  ['sw.js','text/javascript; charset=utf-8'],
  ['manifest.webmanifest','application/manifest+json'],
  ['daylight-icon.svg','image/svg+xml'],
  ['daylight-icon-192.png','image/png'],
  ['daylight-icon-512.png','image/png'],
  ['daylight-maskable-512.png','image/png']
]);
const root = new URL('./', import.meta.url);
const key = process.env.OPENAI_API_KEY;
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  const json = (status, body) => {
    res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify(body));
  };
  if (path === '/api/status' && req.method === 'GET') return json(200, {ai:Boolean(key)});
  if (path === '/api/chat' && req.method === 'POST') {
    if (!key) return json(503, {error:'AI is not configured'});
    try {
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 30000) return json(413, {error:'Message too long'});
      }
      const data = JSON.parse(raw);
      const messages = Array.isArray(data.messages) ? data.messages.slice(-12)
        .filter(m => m && ['user','assistant'].includes(m.role) && typeof m.content === 'string')
        .map(m => ({role:m.role,content:m.content.slice(0,2000)})) : [];
      if (!messages.length) return json(400, {error:'No messages'});
      const response = await fetch('https://api.openai.com/v1/responses', {
        method:'POST',
        headers:{'Authorization':'Bearer '+key,'Content-Type':'application/json'},
        body:JSON.stringify({
          model:process.env.OPENAI_MODEL || 'gpt-6.3-astra',
          instructions:'You are the Daylight companion. Be friendly, concise and conversational. Help with Daylight features and general questions. Be honest about what you can do.',
          input:messages, store:false
        })
      });
      if (!response.ok) return json(502, {error:'AI service unavailable'});
      const dataOut = await response.json();
      const text = (dataOut.output || []).flatMap(item => item.content || [])
        .filter(part => part.type === 'output_text').map(part => part.text).join('\n').trim();
      return text ? json(200, {text}) : json(502, {error:'No reply'});
    } catch { return json(502, {error:'Could not complete the request'}); }
  }
  const file = path === '/' ? 'index.html' : path.slice(1);
  if (req.method !== 'GET' || !files.has(file)) { res.writeHead(404); res.end('Not found'); return; }
  try {
    const content = await readFile(fileURLToPath(new URL(file, root)));
    res.writeHead(200, {'Content-Type':files.get(file)});
    res.end(content);
  } catch { res.writeHead(404); res.end('Not found'); }
});
server.listen(Number(process.env.PORT) || 3000, '127.0.0.1', () => {
  console.log('Daylight is available at http://localhost:' + (Number(process.env.PORT) || 3000));
});
