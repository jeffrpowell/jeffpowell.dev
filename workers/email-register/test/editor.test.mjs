import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const source = await readFile(new URL('../static/script.js', import.meta.url), 'utf8');

function fixture() {
  const elements = new Map();
  const calls = [];
  const replies = [];
  const get = (id) => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        value: '', hidden: id === 'editForm', disabled: false, textContent: '',
        attributes: {}, handlers: {},
        classList: { add: (...items) => items.forEach((x) => classes.add(x)), remove: (...items) => items.forEach((x) => classes.delete(x)) },
        setAttribute(name, value) { this.attributes[name] = value; },
        addEventListener(name, handler) { this.handlers[name] = handler; },
        reportValidity: () => true
      });
    }
    return elements.get(id);
  };
  vm.runInNewContext(source, {
    document: { getElementById: get }, URLSearchParams,
    fetch: async (url, options) => {
      calls.push({ url, options });
      const reply = replies.shift();
      if (reply instanceof Error) throw reply;
      return { ok: reply.ok ?? true, json: async () => reply };
    }
  });
  const trigger = (id, name) => get(id).handlers[name]({ preventDefault() {} });
  async function load(target = 'DEFAULT') {
    get('editPrefix').value = 'existing';
    replies.push({ email: 'existing@jeffpowell.dev', target });
    await trigger('lookupForm', 'submit');
  }
  return { get, calls, replies, trigger, load };
}

test('loading shows current value and matching toggle', async () => {
  const { get, calls, load } = fixture();
  await load();
  assert.equal(get('editForm').hidden, false);
  assert.equal(get('defaultBtn').attributes['aria-pressed'], 'true');
  assert.equal(get('dropBtn').attributes['aria-pressed'], 'false');
  assert.equal(get('customTarget').value, '');
  assert.equal(calls[0].url, '/api/alias?prefix=existing');
});

test('preset buttons immediately save and select only the saved value', async () => {
  const { get, calls, replies, trigger, load } = fixture();
  await load();
  for (const [id, target] of [['dropBtn', 'DROP'], ['defaultBtn', 'DEFAULT']]) {
    replies.push({ email: 'existing@jeffpowell.dev', target, message: 'Saved' });
    await trigger(id, 'click');
    assert.deepEqual(JSON.parse(calls.at(-1).options.body), { prefix: 'existing@jeffpowell.dev', target });
    assert.equal(calls.at(-1).options.method, 'PUT');
    assert.equal(get(id).attributes['aria-pressed'], 'true');
  }
});

test('custom addresses load and save through the form', async () => {
  const { get, calls, replies, trigger, load } = fixture();
  await load('old@example.com');
  assert.equal(get('customTarget').value, 'old@example.com');
  assert.equal(get('defaultBtn').attributes['aria-pressed'], 'false');
  get('customTarget').value = ' new@example.com ';
  replies.push({ email: 'existing@jeffpowell.dev', target: 'new@example.com', message: 'Saved' });
  await trigger('editForm', 'submit');
  await new Promise(setImmediate);
  assert.equal(JSON.parse(calls.at(-1).options.body).target, 'new@example.com');
  assert.equal(get('customTarget').value, 'new@example.com');
});

test('changing alias invalidates editor and prevents stale writes', async () => {
  const { get, calls, trigger, load } = fixture();
  await load();
  get('editPrefix').value = 'different';
  trigger('editPrefix', 'input');
  assert.equal(get('editForm').hidden, true);
  await trigger('dropBtn', 'click');
  assert.equal(calls.length, 1);
});

test('save failures preserve the current selection and re-enable controls', async () => {
  const { get, replies, trigger, load } = fixture();
  await load();
  for (const reply of [{ ok: false, error: 'Update failed' }, new TypeError('offline')]) {
    replies.push(reply);
    await trigger('dropBtn', 'click');
    assert.equal(get('defaultBtn').attributes['aria-pressed'], 'true');
    assert.equal(get('dropBtn').attributes['aria-pressed'], 'false');
    assert.equal(get('dropBtn').disabled, false);
    assert.equal(get('editPrefix').disabled, false);
    assert.ok(get('editMessage').textContent);
  }
});

test('failed lookup keeps the editor hidden', async () => {
  const { get, replies, trigger, load } = fixture();
  await load();
  replies.push({ ok: false, error: 'Not found' });
  await trigger('lookupForm', 'submit');
  assert.equal(get('editForm').hidden, true);
  assert.equal(get('editMessage').textContent, 'Not found');
});
