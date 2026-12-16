import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root));
const json = path => JSON.parse(read(path));
const pkg = json('package.json');
export function build(registry, version = pkg.version) {
  const release = registry.versions?.[version];
  const stamp = Date.parse(registry.time?.[version]);
  if (registry.name !== pkg.name || release?.name !== pkg.name || release?.version !== version ||
      !release?.dist?.integrity || !Number.isFinite(stamp)) throw Error('npm 缺少此版本或发布时间，索引未写入');
  const icon = read(pkg.icon);
  if (icon.length > 32768 || icon.toString('ascii', 1, 4) !== 'PNG') throw Error('需要 32 KiB 以内的 PNG');
  const { en, zh } = { en: json('locale/en.json').meta, zh: json('locale/zh.json').meta };
  const repo = pkg.repository.url.replace(/^git\+/, '').replace(/\.git$/, '');
  return {
    format: 1, title: { en: 'BuzBuzz plugins', zh: 'BuzBuzz 插件' },
    description: { en: en.description, zh: zh.description },
    metadata: { categories: { im: { title: { en: 'Messaging', zh: '即时聊天' } } } },
    plugins: [{
      name: pkg.name, title: { en: en.title, zh: zh.title },
      description: { en: en.description, zh: zh.description },
      author: pkg.author, homepage: pkg.homepage, repository: { url: repo },
      icon: 'data:image/png;base64,' + icon.toString('base64'),
      metadata: { category: 'im', keywords: [...pkg.keywords, '大肥鱼', '私信'] },
      versions: [{ version, publishTimestamp: Math.floor(stamp / 1000), source: { type: 'npm' } }],
    }],
  };
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const res = await fetch('https://registry.npmjs.org/' + pkg.name, {redirect:'error', signal:AbortSignal.timeout(20000)});
  if (!res.ok) throw Error('npm HTTP ' + res.status);
  const index = build(await res.json(), process.argv[2]);
  const dest = new URL('market/index.json', root);
  mkdirSync(new URL('.',dest), {recursive:true});
  writeFileSync(dest, JSON.stringify(index,null,2)+'\n');
  console.log(fileURLToPath(dest), index.plugins[0].versions[0].version);
}
