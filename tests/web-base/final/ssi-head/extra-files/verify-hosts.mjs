import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import net from 'node:net';

// HTTP/1.0 also tests an actually absent Host without a client filling it in.
async function request(host, path = '/') {
  const socket = net.createConnection(8080, '127.0.0.1');
  socket.setTimeout(3000, () => socket.destroy(new Error('nginx timed out')));
  await once(socket, 'connect');
  const headers = ['X-Forwarded-Host: client-header.example', 'User-Agent:'];
  if (host !== undefined) headers.push('Host: ' + host);
  socket.write([`GET ${path} HTTP/1.0`, ...headers, '', ''].join('\r\n'));

  let response = '';
  for await (const chunk of socket) response += chunk;
  const [head, body] = response.split('\r\n\r\n');
  return { status: Number(head.split(' ')[1]), body };
}

const good = 'normalized.example';
for (const host of [good.toUpperCase() + '.:8443', good]) {
  const { status, body } = await request(host);
  assert.equal(status, 200);
  assert.ok(body.includes(`<title>${good}</title>`));
}

const invalid = [undefined, '', '127.0.0.1', '[2001:db8::1]:80', '127.1', 'localhost',
  'bad_name.example', '-bad.example', 'bad..example', 'bad.example:abc', 'bad.example:65536'];
for (const host of invalid) {
  assert.equal((await request(host, '/deep/link')).status, 400, String(host));
}
assert.equal((await request(good, 'http://other.example/')).status, 400);
assert.deepEqual(await request('127.0.0.1', '/healthz'), { status: 200, body: 'OK\n' });
assert.deepEqual(await request('probe.example', '/healthz'), { status: 200, body: 'OK\n' });

const calls = readFileSync('/tmp/ssi-head-requests.log', 'utf8').trimEnd().split('\n');
assert.equal(calls.filter(host => host === good).length, 1, 'normalized names use one cache entry');
for (const host of [...invalid, 'Website', '_', '[2001:db8::1]', 'bad.example',
  'other.example', 'probe.example', 'client-header.example']) {
  assert.ok(!calls.includes(host), `unexpected metadata request for ${host}`);
}
