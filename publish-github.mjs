#!/usr/bin/env node
/**
 * ZONE ZERO · GitHub 发布脚本
 * ------------------------------------------------------------
 * 无第三方依赖（需要 Node.js 18+）。通过 GitHub REST API 将本项目推送到
 * 你的仓库，并尝试启用 GitHub Pages，返回可访问的网址。
 *
 * 用法（PowerShell）：
 *   $env:GITHUB_TOKEN="github_pat_xxx"
 *   $env:GITHUB_REPO="你的用户名/仓库名"     # 仓库不存在时会自动新建
 *   node publish-github.mjs
 *
 * 可选参数：--repo owner/repo  --token xxx  --branch main  --private
 * 令牌权限：
 *   - classic PAT：repo + workflow
 *   - fine-grained PAT：Contents / Workflows / Pages / Actions 读写
 * 脚本不会把令牌写入任何文件，也不打印令牌。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
function arg(name, fallback) { const i = args.indexOf('--' + name); return i >= 0 ? (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true) : fallback; }
const token = arg('token', process.env.GITHUB_TOKEN || process.env.GH_TOKEN);
const repoInput = arg('repo', process.env.GITHUB_REPO || '');
let branch = arg('branch', process.env.GITHUB_BRANCH || '');
const isPrivate = !!arg('private', process.env.GITHUB_PRIVATE === '1');

if (!token) { console.error('缺少 GitHub 令牌：请设置 GITHUB_TOKEN 环境变量或传入 --token。'); process.exit(1); }
if (!repoInput || repoInput === true || !/^[^/\s]+\/[^/\s]+$/.test(repoInput)) {
  console.error('缺少目标仓库：请设置 GITHUB_REPO="用户名/仓库名" 或传入 --repo 用户名/仓库名。'); process.exit(1);
}
const ROOT = path.dirname(fileURLToPath(import.meta.url));
const API = 'https://api.github.com';
const headers = {
  'Authorization': 'Bearer ' + token,
  'Accept': 'application/vnd.github+json',
  'X-GitHub-Api-Version': '2022-11-28',
  'User-Agent': 'zone-zero-publisher'
};

async function gh(method, route, body, allow) {
  const res = await fetch(API + route, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, headers), body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    if (allow && allow.includes(res.status)) return { __status: res.status, data };
    const msg = data && data.message ? data.message : text;
    const err = new Error(method + ' ' + route + ' -> HTTP ' + res.status + ': ' + msg);
    err.status = res.status; err.data = data; throw err;
  }
  return data;
}

function collectFiles(dir, base, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name.endsWith('.zip')) continue;
    const full = path.join(dir, ent.name);
    const rel = base ? base + '/' + ent.name : ent.name;
    if (ent.isDirectory()) collectFiles(full, rel, out);
    else if (ent.isFile()) out.push({ full, rel });
  }
  return out;
}

async function main() {
  console.log('→ 验证令牌与仓库…');
  const me = await gh('GET', '/user');
  const [owner, repoName] = repoInput.split('/');
  if (me.login.toLowerCase() !== owner.toLowerCase()) {
    console.log('  注意：令牌属于 @' + me.login + '，目标属于 @' + owner + '（组织仓库/协作者也可以正常发布）。');
  }
  let repo = await gh('GET', `/repos/${owner}/${repoName}`, undefined, [404]);
  if (repo && repo.__status === 404) {
    console.log('→ 仓库不存在，正在创建 ' + owner + '/' + repoName + ' …');
    const createRoute = me.login.toLowerCase() === owner.toLowerCase() ? '/user/repos' : `/orgs/${owner}/repos`;
    repo = await gh('POST', createRoute, { name: repoName, description: 'ZONE ZERO · 绝地突围 — 浏览器第一人称战术竞技 FPS', private: isPrivate, auto_init: false, has_issues: true, has_projects: false, has_wiki: false });
    console.log('  已创建：' + repo.html_url);
    await new Promise(r => setTimeout(r, 1200));
  } else if (repo && repo.__status) {
    repo = null;
  }
  if (!branch) branch = repo.default_branch || 'main';
  console.log('→ 目标仓库：' + repo.html_url + ' · 分支 ' + branch);

  const files = collectFiles(ROOT, '', []);
  console.log('→ 读取并上传 ' + files.length + ' 个文件（Blob）…');
  const treeItems = [];
  for (const f of files) {
    const buf = fs.readFileSync(f.full);
    const blob = await gh('POST', `/repos/${owner}/${repoName}/git/blobs`, { content: buf.toString('base64'), encoding: 'base64' });
    treeItems.push({ path: f.rel, mode: '100644', type: 'blob', sha: blob.sha });
  }

  let parent = null;
  const ref = await gh('GET', `/repos/${owner}/${repoName}/git/ref/heads/${encodeURIComponent(branch)}`, undefined, [404, 409]);
  if (ref && !ref.__status) parent = ref.object.sha;
  const treeBody = { tree: treeItems, base_tree: parent ? (await gh('GET', `/repos/${owner}/${repoName}/git/commits/${parent}`)).tree.sha : undefined };
  const tree = await gh('POST', `/repos/${owner}/${repoName}/git/trees`, treeBody);
  const commit = await gh('POST', `/repos/${owner}/${repoName}/git/commits`, { message: 'feat: deploy ZONE ZERO battle royale FPS', tree: tree.sha, parents: parent ? [parent] : [] });
  if (parent) await gh('PATCH', `/repos/${owner}/${repoName}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: true });
  else await gh('POST', `/repos/${owner}/${repoName}/git/refs`, { ref: 'refs/heads/' + branch, sha: commit.sha });
  console.log('  已推送提交 ' + commit.sha.slice(0, 7) + ' 到 ' + branch);

  // 启用 Pages（优先使用仓库内的 Actions 工作流；失败时退回 main 分支静态发布）
  console.log('→ 配置 GitHub Pages…');
  const pagesUrl = () => 'https://' + owner.toLowerCase() + '.github.io/' + (repoName.toLowerCase() === owner.toLowerCase() + '.github.io' ? '' : repoName + '/');
  let enabled = false, buildType = '';
  const existing = await gh('GET', `/repos/${owner}/${repoName}/pages`, undefined, [404]);
  if (existing && !existing.__status) { enabled = true; buildType = existing.build_type || ''; }
  if (!enabled) {
    const r = await gh('POST', `/repos/${owner}/${repoName}/pages`, { build_type: 'workflow' }, [403, 404, 409, 422]);
    if (!r || !r.__status) { enabled = true; buildType = 'workflow'; }
    else console.log('  无法直接设置 workflow Pages：' + (r.data && r.data.message ? r.data.message : r.__status));
  }
  let actionOk = false;
  if (buildType === 'workflow' || !buildType) {
    const hasWorkflow = files.some(f => f.rel === '.github/workflows/deploy-pages.yml');
    if (hasWorkflow) {
      const d = await gh('POST', `/repos/${owner}/${repoName}/actions/workflows/deploy-pages.yml/dispatches`, { ref: branch }, [403, 404, 409, 422]);
      if (!d || !d.__status) { actionOk = true; console.log('  已触发 Actions 工作流：Deploy ZONE ZERO to GitHub Pages'); }
      else console.log('  Actions 触发失败（' + (d.data && d.data.message ? d.data.message : d.__status) + '），将改用分支静态发布。');
    }
  }
  if (!actionOk) {
    const p = await gh('PUT', `/repos/${owner}/${repoName}/pages`, { build_type: 'legacy', source: { branch: branch, path: '/' } }, [403, 404, 409, 422]);
    if (!p || p.__status) {
      const p2 = await gh('PATCH', `/repos/${owner}/${repoName}/pages`, { build_type: 'legacy', source: { branch: branch, path: '/' } }, [403, 404, 409]);
      if (p2 && p2.__status) console.log('  启用 Pages 失败：' + (p2.data && p2.data.message ? p2.data.message : p2.__status));
    }
    const b = await gh('POST', `/repos/${owner}/${repoName}/pages/builds`, {}, [403, 404, 409]);
    if (b && !b.__status) console.log('  已触发分支静态构建。');
  }
  console.log('\n发布完成（Pages 首次构建通常需要 1–3 分钟）：');
  console.log('  ' + pagesUrl());
  console.log('  仓库：' + repo.html_url);
  console.log('  若 Pages 未能自动启用，请打开仓库 Settings → Pages，将来源设为 GitHub Actions 或 main 分支根目录。');
}

main().catch(err => {
  console.error('\n发布失败：' + err.message);
  if (/Resource not accessible by personal access token|refusing to allow a Personal Access Token/i.test(err.message)) console.error('提示：给令牌补充 Contents / Workflows / Pages / Actions 权限（classic PAT：repo + workflow）。');
  if (err.status === 401) console.error('提示：令牌无效或已过期。');
  process.exit(1);
});
