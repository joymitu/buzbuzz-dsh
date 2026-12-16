import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from './make-market-index.mjs';
import {readFileSync} from 'node:fs';
const name='dsh-buzbuzz', version='0.3.16';
const fixture={name,versions:{[version]:{name,version,dist:{integrity:'fixture'}}},time:{[version]:'2026-12-09T08:54:34.479Z'}};
test('only published versions with a valid timestamp',()=>{
  assert.throws(()=>build(fixture,'0.3.17'));
  assert.throws(()=>build({...fixture,time:{}},version));
  assert.throws(()=>build({...fixture,name:'other'},version));
});
test('format 1 uses npm seconds, real icon and localized descriptions',()=>{
  const index=build(fixture,version);
  assert.equal(index.format,1);
  const p=index.plugins[0];
  assert.equal(p.versions[0].publishTimestamp,1796806474);
  assert.equal(p.versions[0].source.type,'npm');
  assert.equal(p.name,name);
  assert.ok(p.title.en && p.title.zh && p.description.en && p.description.zh);
  assert.deepEqual(Buffer.from(p.icon.split(',')[1],'base64'),readFileSync('assets/icon.png'));
});
