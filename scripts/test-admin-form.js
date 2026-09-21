// Isolated interaction regression checks: no browser, network or Firestore writes.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const adminHtml = fs.readFileSync(path.join(root, 'admin/index.html'), 'utf8');
const adminScript = fs.readFileSync(path.join(root, 'admin/js/admin.js'), 'utf8');
const htmlIds = Array.from(adminHtml.matchAll(/\bid="([^"]+)"/g), match => match[1]);
assert.equal(new Set(htmlIds).size, htmlIds.length, 'Form element IDs must be unique');
for (const match of adminScript.matchAll(/getElementById\('([^']+)'\)/g)) {
  assert.ok(htmlIds.includes(match[1]), 'Missing HTML element: ' + match[1]);
}
const elements = new Map();
const fields = ['editId', 'mCat', 'mTitle', 'mClue', 'mArtist', 'mCover', 'mDesc', 'mTags', 'mYear', 'mRating', 'mDuration', 'mSongId', 'mLink'];
let document;
function element(id) {
  if (elements.has(id)) return elements.get(id);
  const classes = new Set();
  const el = {
    id, value: '', disabled: false, hidden: false, isConnected: true,
    textContent: '', innerHTML: '', dataset: {}, listeners: {}, children: [],
    classList: { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x), toggle() {} },
    addEventListener(name, fn) { this.listeners[name] = fn; },
    setAttribute() {},
    focus() { document.activeElement = this; },
    querySelector() { return element('submit'); },
    querySelectorAll() { return id === 'modalForm' ? fields.map(element) : []; },
    replaceChildren() { this.children.forEach(child => { child.parentNode = null; }); this.children = []; },
    appendChild(child) { child.parentNode = this; this.children.push(child); }
  };
  elements.set(id, el);
  return el;
}
document = {
  getElementById: element, querySelector: element, querySelectorAll: () => [],
  createElement: () => element('created-' + elements.size), addEventListener() {},
  activeElement: element('opener'), body: element('body')
};
let confirmCount = 0;
let allowClose = false;
const alerts = [];
const ctx = vm.createContext({
  document, window: {}, console,
  confirm() { confirmCount++; return allowClose; },
  alert: message => alerts.push(message),
  fetch() { throw new Error('Unexpected network request'); }
});
vm.runInContext(fs.readFileSync(path.join(root, 'collection/js/shared.js'), 'utf8'), ctx);
vm.runInContext(fs.readFileSync(path.join(root, 'admin/js/admin.js'), 'utf8').replace(/boot\(\);\s*$/, ''), ctx);
const tick = () => new Promise(resolve => setImmediate(resolve));
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function submit() { element('modalForm').listeners.submit({ preventDefault() {} }); }

(async function () {
  element('mCat').value = 'books';
  element('mRating').value = '4';
  element('mTitle').value = 'A';
  ctx.openModal();
  ctx.closeModal();
  assert.equal(confirmCount, 0, 'Unchanged form closes without confirmation');
  ctx.openModal();
  element('mDesc').value = 'unsaved';
  ctx.closeModal();
  assert.equal(element('modalOverlay').classList.contains('open'), true);
  assert.equal(element('mDesc').value, 'unsaved');
  allowClose = true;
  ctx.closeModal();
  assert.equal(document.activeElement.id, 'opener');

  ctx.getAutofillEndpoint = () => '/mock-autofill';
  let applied = 0;
  ctx.handleAutofillResult = () => { applied++; };
  let request = deferred();
  ctx.fetch = () => request.promise;
  ctx.openModal();
  ctx.requestAutofill(false);
  ctx.closeModal(true);
  element('mTitle').value = 'B';
  ctx.openModal();
  request.resolve({ ok: true, json: async () => ({ item: { artist: 'A artist' } }) });
  await tick();
  assert.equal(applied, 0, 'Closed form response must not affect another work');

  request = deferred();
  ctx.requestAutofill(false);
  ctx.syncMusicFields();
  request.resolve({ ok: true, json: async () => ({ item: {} }) });
  await tick();
  assert.equal(applied, 0, 'Category change invalidates pending response');

  request = deferred();
  ctx.requestAutofill(false);
  request.resolve({ ok: true, json: async () => ({ item: {} }) });
  await tick();
  assert.equal(applied, 1, 'Current response remains usable');
  assert.equal(element('btnAutofill').disabled, false);

  let writes = [];
  let write = deferred();
  ctx.firebase = { firestore: { FieldValue: { serverTimestamp: () => 'SERVER_TIMESTAMP' } } };
  ctx.db = { collection(name) {
    assert.equal(name, 'items');
    return {
      add(data) { writes.push({ type: 'add', data }); return write.promise; },
      doc(id) { return { update(data) { writes.push({ type: 'update', id, data }); return write.promise; } }; }
    };
  } };
  let reloads = 0;
  ctx.loadItems = () => { reloads++; return Promise.resolve(); };
  submit();
  submit();
  ctx.closeModal(true);
  assert.equal(writes.length, 1, 'Repeated submit cannot create duplicate writes');
  assert.equal(element('modalOverlay').classList.contains('open'), true);
  assert.equal(element('mTitle').disabled, true);
  assert.equal(element('btnAutofill').disabled, true);
  write.reject(new Error('mock offline'));
  await tick();
  assert.equal(element('mTitle').value, 'B');
  assert.equal(element('mTitle').disabled, false);
  assert.equal(element('btnAutofill').disabled, false);
  assert.equal(element('submit').disabled, false);
  assert.match(alerts.pop(), /mock offline/);

  write = deferred();
  const expected = JSON.parse(JSON.stringify(ctx.readFormData()));
  submit();
  assert.deepEqual(JSON.parse(JSON.stringify(writes[1].data)), { ...expected, createdAt: 'SERVER_TIMESTAMP', updatedAt: 'SERVER_TIMESTAMP' });
  write.resolve();
  await tick();
  assert.equal(element('modalOverlay').classList.contains('open'), false);
  assert.equal(reloads, 1);
  assert.match(element('operationNotice').textContent, /B.*已保存/);

  ctx.editingId = 'existing-document';
  ctx.openModal();
  write = deferred();
  submit();
  assert.equal(writes[2].id, 'existing-document');
  assert.equal(writes[2].type, 'update');
  assert.deepEqual(JSON.parse(JSON.stringify(writes[2].data)), { ...expected, updatedAt: 'SERVER_TIMESTAMP' });
  write.resolve();
  await tick();
  console.log('Admin form regression checks passed: dirty close, stale autofill, save lock, retry, create/update payloads.');
})().catch(error => { console.error(error); process.exitCode = 1; });
