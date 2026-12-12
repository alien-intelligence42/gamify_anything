import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import { createAuthor } from '../author.mjs';

const config = {
  STORY_ENDPOINT: 'https://example.invalid/chat/completions',
  STORY_MODEL: 'mock',
  STORY_API_KEY: 'mock-test-only',
};
const story = {
  title: '雾夜渡口', role: '渡船人', goal: '在涨潮前送信',
  nodes: Array.from({ length: 15 }, (_, i) => ({
    title: '渡口' + i, text: `你看见第${i + 1}盏灯。`,
    choices: i < 7 ? [
      { label: '敲门', effect: '有人应声。', to: i * 2 + 1 },
      { label: '过河', effect: '水流渐急。', to: i * 2 + 2 },
    ] : [],
  })),
};
const completion = (content) => Response.json({ choices: [{ message: { content } }] });

// Exercise the HTTP handler with in-memory streams and a fake upstream only.
async function call(handler, { method = 'POST', headers, body = '{"source":"江边有座渡口。"}', onResponse } = {}) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method, socket: { localPort: 4173 },
    headers: { host: 'localhost:4173', origin: 'http://localhost:4173', 'content-type': 'application/json', ...headers },
  });
  const res = Object.assign(new EventEmitter(), {
    writeHead(status) { this.status = status; },
    end(data) { this.data = JSON.parse(data); },
  });
  onResponse?.(res);
  await handler(req, res);
  return [res.status, res.data];
}

test('model access defaults off, config checks never call a model or expose credentials', async () => {
  let calls = 0;
  const mock = () => calls++;
  for (const env of [
    {}, { ...config, STORY_MODEL: ' ' }, { ...config, STORY_ENDPOINT: '' },
    { ...config, STORY_ENDPOINT: 'http://example.invalid/chat' },
    { ...config, STORY_ENDPOINT: 'https://user@example.invalid/chat' },
  ]) {
    const handler = createAuthor(env, mock);
    assert.deepEqual(await call(handler, { method: 'GET' }), [200, { enabled: false }]);
    assert.equal((await call(handler))[0], 503);
  }
  for (const endpoint of [config.STORY_ENDPOINT, 'http://127.0.0.1:8000/v1/chat/completions']) {
    const handler = createAuthor({ ...config, STORY_ENDPOINT: endpoint }, mock);
    assert.deepEqual(await call(handler, { method: 'GET' }), [200, { enabled: true }]);
  }
  assert.equal(calls, 0);
});

test('only bounded same-origin JSON submissions reach the model', async () => {
  let calls = 0;
  const handler = createAuthor(config, () => calls++);
  for (const [options, expected] of [
    [{ method: 'PUT' }, 405],
    [{ headers: { origin: undefined } }, 403],
    [{ headers: { origin: 'http://localhost:1234' } }, 403],
    [{ headers: { host: 'example.invalid', origin: 'http://example.invalid' } }, 403],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
    [{ body: '{' }, 400],
    [{ body: '{"source":"   "}' }, 400],
    [{ body: '{"source":123}' }, 400],
    [{ body: JSON.stringify({ source: '字'.repeat(10001) }) }, 400],
    [{ body: JSON.stringify({ source: '字', extra: ' '.repeat(65536) }) }, 413],
  ]) {
    assert.equal((await call(handler, options))[0], expected);
  }
  assert.equal(calls, 0);
});

test('only the source goes in the user message, credentials stay on the server', async () => {
  const source = '雨'.repeat(10000);
  let sent;
  const handler = createAuthor(config, async (url, options) => {
    sent = { url: url.href, ...options };
    return completion(JSON.stringify(story));
  });
  const result = await call(handler, {
    headers: { host: '127.0.0.1:4173', origin: 'http://127.0.0.1:4173', 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ source, model: 'other', endpoint: 'http://localhost' }),
  });
  assert.deepEqual(result, [200, { story }]);
  assert.equal(sent.url, config.STORY_ENDPOINT);
  assert.equal(sent.redirect, 'error');
  assert.equal(sent.headers.Authorization, 'Bearer ' + config.STORY_API_KEY);
  const payload = JSON.parse(sent.body);
  assert.equal(payload.model, config.STORY_MODEL);
  assert.equal(payload.messages[0].role, 'system');
  assert.deepEqual(payload.messages[1], { role: 'user', content: JSON.stringify({ source }) });
});

test('rejects unusable plots and bounded upstream failures without forwarding private details', async () => {
  const invalid = structuredClone(story);
  invalid.nodes[0].choices[0].to = 0;
  for (const mock of [
    () => completion(JSON.stringify(invalid)),
    () => completion('private'),
    () => new Response('private', { status: 500 }),
    () => { throw new Error('private'); },
    () => completion(' '.repeat(256 * 1024) + JSON.stringify(story)),
  ]) {
    const [status, data] = await call(createAuthor(config, mock));
    assert.equal(status, 502);
    assert.deepEqual(Object.keys(data), ['error']);
    assert.doesNotMatch(data.error, /private|mock-test-only/);
  }
});

test('closing the browser connection cancels the request without retrying', async () => {
  let res, calls = 0, cancelled;
  const handler = createAuthor(config, (url, options) => {
    calls++;
    res.destroyed = true;
    res.emit('close');
    cancelled = options.signal.aborted;
    throw new Error('aborted');
  });
  const result = await call(handler, { onResponse: (response) => { res = response; } });
  assert.equal(calls, 1);
  assert.ok(cancelled);
  assert.deepEqual(result, [undefined, undefined]);
});
