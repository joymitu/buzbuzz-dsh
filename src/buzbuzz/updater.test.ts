import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { dshCli, newerVersion, profileOf } from './updater.ts';

describe('updater', () => {
  it('比版本号', () => {
    expect(newerVersion('0.3.4', '0.3.3')).toBe(true);
    expect(newerVersion('0.10.0', '0.9.9')).toBe(true);
    expect(newerVersion('1.0.0', '0.99.99')).toBe(true);
    expect(newerVersion('0.3.3', '0.3.3')).toBe(false);
    expect(newerVersion('0.3.2', '0.3.3')).toBe(false);
    expect(newerVersion('0.4.0-rc.1', '0.3.3')).toBe(false);
  });

  it('从插件目录认出 DSH 配置', () => {
    expect(profileOf(join('C:', 'Users', 'a', '.dsh', 'profiles', 'desktop', 'node_modules', 'dsh-buzbuzz')))
      .toEqual({ home: join('C:', 'Users', 'a', '.dsh'), profile: 'desktop' });
    expect(profileOf(join('C:', 'repos', 'buzbuzz-dsh'))).toBeNull();
  });

  it('找 DSH 命令行：跟跑插件的 Node 在同一个安装目录', () => {
    const root = mkdtempSync(join(tmpdir(), 'dsh-cli-'));
    try {
      const node = join(root, 'runtime', 'primary-runtime', 'dependencies', 'node', 'bin', 'node.exe');
      expect(dshCli(node, 'win32')).toBeNull();
      mkdirSync(join(root, 'runtime', 'cli', 'bin'), { recursive: true });
      writeFileSync(join(root, 'runtime', 'cli', 'bin', 'dsh.cmd'), '');
      expect(dshCli(node, 'win32')).toBe(join(root, 'runtime', 'cli', 'bin', 'dsh.cmd'));
      // 桌面版：跑在 DeepSeek Harness.exe 里，命令行在同目录 resources 下
      const app = join(root, 'app');
      mkdirSync(join(app, 'resources', 'runtime', 'cli', 'bin'), { recursive: true });
      writeFileSync(join(app, 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd'), '');
      expect(dshCli(join(app, 'DeepSeek Harness.exe'), 'win32')).toBe(join(app, 'resources', 'runtime', 'cli', 'bin', 'dsh.cmd'));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
