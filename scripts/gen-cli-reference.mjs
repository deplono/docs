#!/usr/bin/env node
// Regenerates content/docs/cli/*.mdx (except index.mdx) from `deplono <command> --help`.
//
//   DEPLONO_BIN=/path/to/deplono node scripts/gen-cli-reference.mjs
//
// Run it against the release the docs describe; the pages say which version produced them.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const bin = process.env.DEPLONO_BIN ?? 'deplono';
const outDir = join(import.meta.dirname, '..', 'content', 'docs', 'cli');

// Each page documents these top-level commands (and everything under them), in this order.
const pages = [
  { file: 'vm', title: 'deplono vm', description: 'Create, start, stop, snapshot, fork and delete VMs.', commands: ['vm'] },
  { file: 'exec', title: 'deplono exec and cp', description: 'Run commands in a VM and copy files in and out.', commands: ['exec', 'cp'] },
  { file: 'ssh', title: 'deplono ssh and keys', description: 'Open shells in VMs and manage the SSH keys allowed to.', commands: ['ssh', 'keys'] },
  { file: 'env', title: 'deplono env', description: 'Saved variables and credential files that VMs link.', commands: ['env'] },
  { file: 'snapshot', title: 'deplono snapshot', description: 'List, rename and delete snapshots.', commands: ['snapshot'] },
  { file: 'templates', title: 'deplono templates', description: 'List curated templates and build your own from an OCI image.', commands: ['templates'] },
  { file: 'org', title: 'deplono org', description: 'Switch organisations, list members, invite people.', commands: ['org'] },
  { file: 'account', title: 'login, logout, whoami', description: 'Sign the CLI in and out.', commands: ['login', 'logout', 'whoami'] },
  { file: 'install', title: 'update, version, completion', description: 'Keep the CLI current and set up shell completion.', commands: ['update', 'version', 'completion'] },
];

// cobra prints a backquoted word of a flag's usage in place of its type; these are the real types.
const typeOverrides = {
  org: 'string',
  ssh: 'bool',
  config: 'bool',
  environment: 'stringArray',
  'from-snapshot': 'string',
};

// One-line summaries for commands whose CLI help names internals customers don't need.
const summaries = {
  'deplono ssh': 'Open a shell in a VM with your own ssh client (needs a registered key: see `deplono keys add`). `--config` prints an ssh_config block so plain ssh, scp, rsync and editors work too',
  'deplono update': 'Update deplono to the latest release',
  'deplono login': 'Sign in through the dashboard and save a CLI session. `--with-token` reads a token from stdin instead, for CI and agents',
  'deplono logout': 'Sign this CLI session out. `--all` also signs out every other web and CLI session of yours',
};

// Flags meant for deplono's own development, left out of the docs.
const hiddenFlags = new Set(['ssh-host']);

const shortCache = new Map();
// A command's one-line summary is how its parent lists it under Available Commands.
function shortOf(path) {
  const parent = path.slice(0, -1);
  const key = parent.join(' ');
  if (!shortCache.has(key)) shortCache.set(key, sections(help(parent)).commands);
  const line = shortCache.get(key).find((l) => l.trim().split(/\s+/)[0] === path[path.length - 1]);
  return line ? line.trim().replace(/^\S+\s+/, '') : '';
}

function help(path) {
  return execFileSync(bin, [...path, '--help'], { encoding: 'utf8', env: { ...process.env, NO_COLOR: '1' } });
}

function sections(text) {
  const lines = text.replace(/\r/g, '').split('\n');
  const out = { long: [], usage: [], aliases: [], examples: [], commands: [], flags: [] };
  let cur = 'long';
  const heads = {
    'Usage:': 'usage',
    'Aliases:': 'aliases',
    'Examples:': 'examples',
    'Available Commands:': 'commands',
    'Flags:': 'flags',
    'Global Flags:': 'global',
  };
  for (const line of lines) {
    if (heads[line.trim()] && !line.startsWith(' ')) {
      cur = heads[line.trim()];
      out[cur] ??= [];
      continue;
    }
    if (line.startsWith('Use "deplono')) continue;
    out[cur].push(line);
  }
  const trim = (a) => {
    const b = [...a];
    while (b.length && !b[0].trim()) b.shift();
    while (b.length && !b[b.length - 1].trim()) b.pop();
    return b;
  };
  for (const k of Object.keys(out)) out[k] = trim(out[k]);
  return out;
}

function dedent(lines) {
  const ind = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return lines.map((l) => l.slice(ind));
}

function parseFlags(lines) {
  const flags = [];
  for (const line of lines) {
    const t = line.trim();
    const cut = t.search(/\s{2,}/);
    const left = cut < 0 ? t : t.slice(0, cut);
    const m = left.match(/^(?:-(\w), )?--([\w-]+)(?: (.+))?$/);
    if (!line.match(/^\s+-/) || !m) {
      if (flags.length && t) flags[flags.length - 1].desc += ' ' + t;
      continue;
    }
    const [, short, name, varname = ''] = m;
    const desc = cut < 0 ? '' : t.slice(cut).trim();
    if (name === 'help' || hiddenFlags.has(name)) continue;
    let type = varname;
    let text = desc;
    if (varname.includes(' ') || typeOverrides[name]) {
      type = typeOverrides[name] ?? '';
      if (varname.includes(' ')) text = text.replace(varname, '`' + varname + '`');
    }
    flags.push({ short, name, type: type || 'bool', desc: text });
  }
  return flags;
}

const esc = (s) =>
  s
    .replace(/\|/g, '\\|')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\{/g, '&#123;')
    .replace(/\}/g, '&#125;');

// Inline code spans are safe in MDX; escape everything outside them.
function prose(s) {
  return s
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : esc(part)))
    .join('');
}

function defaultOf(desc) {
  const m = desc.match(/\(default (.+?)\)$/);
  return m ? { desc: desc.slice(0, m.index).trim(), def: m[1].replace(/^"(.*)"$/, '$1') } : { desc, def: '' };
}

function flagTable(flags) {
  const rows = flags.map((f) => {
    const { desc, def } = defaultOf(f.desc);
    const name = (f.short ? `\`-${f.short}\`, ` : '') + `\`--${f.name}\``;
    const text = desc.charAt(0).toUpperCase() + desc.slice(1);
    const tail = def ? `${/[.)]$/.test(text) ? '' : '.'} Default \`${def}\`.` : '';
    return `| ${name} | ${f.type === 'bool' ? '' : `\`${f.type}\``} | ${prose(text)}${tail} |`;
  });
  return ['| Flag | Value | Description |', '| --- | --- | --- |', ...rows].join('\n');
}

function commandSection(path, depth) {
  const s = sections(help(path));
  const name = `deplono ${path.join(' ')}`;
  const subs = s.commands
    .map((l) => l.trim().split(/\s+/)[0])
    .filter((c) => c && c !== 'help' && !(path[0] === 'completion'));
  const parts = [`${'#'.repeat(depth)} ${name}`, ''];
  const summary = summaries[name] ?? shortOf(path);
  if (summary) parts.push(prose(summary.charAt(0).toUpperCase() + summary.slice(1)) + '.', '');
  if (s.usage.length) parts.push('```sh', ...dedent(s.usage), '```', '');
  if (s.aliases.length) {
    const aliases = s.aliases.join(' ').split(',').map((a) => a.trim()).filter(Boolean).slice(1);
    if (aliases.length) parts.push(`Aliases: ${aliases.map((a) => `\`${a}\``).join(', ')}`, '');
  }
  if (s.examples.length) parts.push('```sh', ...dedent(s.examples), '```', '');
  const flags = parseFlags(s.flags);
  if (flags.length) parts.push(flagTable(flags), '');
  if (path[0] === 'completion' && path.length === 1) {
    parts.push('Shells: `bash`, `zsh`, `fish`, `powershell`. Release archives and the Homebrew cask already include bash, zsh and fish completions.', '');
  }
  for (const sub of subs) parts.push(commandSection([...path, sub], Math.min(depth + 1, 3)));
  return parts.join('\n');
}

const version = execFileSync(bin, ['version'], { encoding: 'utf8' }).trim();

for (const page of pages) {
  const body = page.commands.map((c) => commandSection([c], 2)).join('\n');
  const mdx = `---
title: ${page.title}
description: ${page.description}
---

{/* Generated by scripts/gen-cli-reference.mjs from \`deplono --help\` (${version}). Do not edit by hand. */}

Every command also takes the [global flags](/cli#global-flags).

${body}`;
  writeFileSync(join(outDir, `${page.file}.mdx`), mdx.replace(/\n{3,}/g, '\n\n'));
  console.log(`wrote cli/${page.file}.mdx`);
}
