#!/usr/bin/env node
/**
 * Groma 全量自检：清单统计 → 类型检查/构建 → 全量测试 → EXE 新鲜度。
 * 用法：
 *   node tools/selfcheck.mjs          # 完整（构建 + 测试）
 *   node tools/selfcheck.mjs --fast   # 只查清单与 EXE，不跑构建测试
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const fast = process.argv.includes('--fast');
const failures = [];

function step(name, run) {
  process.stdout.write(`\n▶ ${name}\n`);
  const result = run();
  if (result !== true) failures.push(name);
  return result;
}

step('功能清单统计', () => {
  const file = join(root, 'Groma功能补全清单.txt');
  if (!existsSync(file)) {
    console.log('  找不到 Groma功能补全清单.txt');
    return false;
  }
  const text = readFileSync(file, 'utf8');
  const lines = text.split(/\r?\n/).map((line) => line.trimStart());
  const count = (mark) => lines.filter((line) => line.startsWith(`[${mark}]`)).length;
  const total = lines.filter((line) => /^\[[x~ !]\]/.test(line)).length;
  const done = count('x');
  console.log(`  已交付 ${done} / ${total} · 部分 ${count('~')} · 未做 ${count(' ')} · 体验问题 ${count('!')}`);
  return total > 0 && done <= total;
});

step('功能清单结构', () => {
  const file = join(root, 'Groma功能补全清单.txt');
  const text = readFileSync(file, 'utf8');
  const seen = new Map();
  const duplicates = [];
  const malformed = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith('[')) continue;
    const match = line.match(/^\[([x~ !])\]\s+([A-Z]\d{2}[a-z]?-\d{2}|J\d+[a-z]?)\s+\S/);
    if (!match) {
      malformed.push(line.slice(0, 40));
      continue;
    }
    const id = match[2];
    if (seen.has(id)) duplicates.push(id);
    seen.set(id, true);
  }
  console.log(`  编号 ${seen.size} 条 · 重复 ${duplicates.length} · 格式异常 ${malformed.length}`);
  if (duplicates.length) console.log(`  重复：${[...new Set(duplicates)].join('、')}`);
  if (malformed.length) console.log(`  异常：${malformed.slice(0, 6).join(' | ')}`);
  return duplicates.length === 0 && malformed.length === 0;
});

step('按钮可访问名审计', () => {
  const result = spawnSync(process.execPath, [join(root, 'tools', 'audit-buttons.cjs')], {
    cwd: root,
    encoding: 'utf8',
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  console.log(output.split(/\r?\n/).slice(-3).map((line) => `  ${line}`).join('\n'));
  return result.status === 0 && /TOTAL=0/.test(output);
});

step('EXE 是否比源码新', () => {
  const exe = join(root, 'src-tauri', 'target', 'release', 'groma.exe');
  if (!existsSync(exe)) {
    console.log('  还没有 release EXE，先跑 npx tauri build --no-bundle');
    return false;
  }
  const exeTime = statSync(exe).mtimeMs;
  let newest = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === 'target' || entry.name === '.git') continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) walk(path);
      else newest = Math.max(newest, statSync(path).mtimeMs);
    }
  };
  walk(join(root, 'src'));
  walk(join(root, 'src-tauri', 'src'));
  console.log(`  EXE ${new Date(exeTime).toLocaleString()} · 最新源码 ${new Date(newest).toLocaleString()}`);
  if (exeTime < newest) {
    console.log('  EXE 落后于源码，验收前需要重编');
    return false;
  }
  return true;
});

if (!fast) {
  step('类型检查与构建', () => {
    const result = spawnSync('npm', ['run', 'build'], { cwd: root, shell: true, stdio: 'inherit' });
    return result.status === 0;
  });

  step('全量测试', () => {
    const result = spawnSync('npx', ['vitest', 'run', '--maxWorkers=4'], { cwd: root, shell: true, stdio: 'inherit' });
    return result.status === 0;
  });
}

console.log(failures.length === 0 ? '\n✅ 自检通过' : `\n❌ 未通过：${failures.join('、')}`);
process.exit(failures.length === 0 ? 0 : 1);
