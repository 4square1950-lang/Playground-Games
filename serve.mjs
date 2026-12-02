import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { extname } from 'node:path';

const port = Number(process.env.PORT || 4193);
const files = new Set(['index.html','favicon.png','park.css','park.js','park3d.js','venue-doors.js','profile-social.js','profile-social.css','credits-roll.css','credits-roll.js','three.module.js','three.core.js','THREE-LICENSE.txt']);
const types = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.txt':'text/plain','.png':'image/png' };

createServer((request, response) => {
  const address = (request.url || '/').split('?')[0];
  const file = address === '/' ? 'index.html' : address.slice(1);
  if (!files.has(file) || !['GET','HEAD'].includes(request.method)) {
    response.writeHead(404).end();
    return;
  }
  response.writeHead(200, { 'Content-Type':types[extname(file)] + '; charset=utf-8', 'Cache-Control':'no-store' });
  if (request.method === 'HEAD') response.end();
  else createReadStream(new URL(file, import.meta.url)).pipe(response);
}).listen(port, '127.0.0.1', () => console.log('Playground Games: http://localhost:' + port + '/'));
