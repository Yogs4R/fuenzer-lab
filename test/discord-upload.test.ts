import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { it } from 'node:test';
import { REST } from 'discord.js';
// Loading undici 8 (as the Archil SDK does) replaces the global dispatcher.
import 'undici';

it('Discord file uploads work after undici 8 is loaded (fetch-based REST)', async () => {
  let received = '';
  const server = http
    .createServer((req, res) => {
      received = req.headers['content-type'] ?? '';
      req.resume().on('end', () => {
        res.setHeader('content-type', 'application/json');
        res.end('{"id":"1"}');
      });
    })
    .listen(0);
  const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const rest = new REST({ api, makeRequest: fetch as never }).setToken('x');
    await rest.post('/channels/1/messages', {
      files: [{ name: 'report.docx', data: Buffer.alloc(1000) }],
      body: {},
    });
    assert.match(received, /^multipart\/form-data/);
  } finally {
    server.close();
  }
});
