const assert = require('node:assert/strict');
const { searchNetEaseSongs, normalizeModelResult } = require('../api/autofillCollectionItem').__test;
const originalFetch = global.fetch;
(async () => {
  const urls = [];
  global.fetch = async url => {
    urls.push(url);
    if (url.includes('openapi.')) throw new Error('Unavailable');
    const songs = url.includes('/search/')
      ? [{ id: 12345, name: 'Test', artists: [{ name: 'Artist' }] }]
      : [{ id: 12345, name: 'Test', artists: [{ name: 'Artist' }], album: { picUrl: 'http://p1.music.126.net/cover.jpg' } }];
    return { ok: true, json: async () => ({ songs }) };
  };
  const input = { category: 'music', title: 'Test', artist: 'Artist' };
  input.musicCandidates = await searchNetEaseSongs(input);
  assert.equal(urls.length, 3);
  const result = normalizeModelResult({ item: { title: 'Test', artist: 'Artist', coverUrl: 'https://invented.invalid/image.jpg' } }, input);
  assert.equal(result.item.coverUrl, 'https://p1.music.126.net/cover.jpg');
  assert.equal(result.item.neteaseSongId, '12345');
  const mismatch = normalizeModelResult({ item: { title: 'Test', artist: 'Someone else', coverUrl: 'https://invented.invalid/image.jpg' } }, input);
  assert.equal(mismatch.item.coverUrl, '');
  input.musicCandidates.push({ ...input.musicCandidates[0], id: '67890', coverUrl: 'https://p1.music.126.net/other.jpg' });
  const versions = normalizeModelResult({ candidates: input.musicCandidates }, input);
  assert.equal(versions.candidates[1].neteaseSongId, '67890');
  assert.equal(versions.candidates[1].coverUrl, 'https://p1.music.126.net/other.jpg');
  global.fetch = async () => { throw new Error('Offline'); };
  assert.deepEqual(await searchNetEaseSongs(input), []);
  console.log('Music covers: fallback, detail lookup, authoritative URL, version matching and offline checks passed.');
})().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => { global.fetch = originalFetch; });
