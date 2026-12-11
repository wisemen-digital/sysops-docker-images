import http from 'node:http';
import { appendFileSync } from 'node:fs';

http.createServer((req, res) => {
  const domain = req.headers['x-forwarded-host'] ?? 'Website';
  appendFileSync('/tmp/ssi-head-requests.log', domain + '\n');
  if (domain === 'unavailable.example') {
    res.writeHead(503);
    return res.end('Unavailable');
  }

  res.writeHead(200, { 'Content-Type': 'text/html', 'Vary': 'X-Forwarded-Host' });
  res.end(domain === 'unregistered.example' ? '' : `<title>${domain}</title>`);
}).listen(18081, '127.0.0.1');
