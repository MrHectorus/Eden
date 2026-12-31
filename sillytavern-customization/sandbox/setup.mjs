import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));
const git = (cwd, ...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
if (git(root, 'branch', '--show-current') !== 'main') throw new Error('Run setup in the main Eden checkout.');
const parent = join(root, '.eden-worktrees');
mkdirSync(parent, { recursive: true });
if (realpathSync(parent) !== parent) throw new Error('Expected a local worktree directory.');

for (const name of ['classic', 'gallery']) {
    const branch = 'eden/' + name;
    const target = join(parent, name);
    if (!existsSync(target)) {
        const exists = git(root, 'branch', '--list', '--format=%(refname:short)', branch) === branch;
        git(root, 'worktree', 'add', ...(exists ? [target, branch] : ['-b', branch, target, 'HEAD']));
    }
    const common = cwd => realpathSync(git(cwd, 'rev-parse', '--path-format=absolute', '--git-common-dir'));
    if (realpathSync(target) !== target || realpathSync(git(target, 'rev-parse', '--show-toplevel')) !== target
        || common(target) !== common(root) || git(target, 'branch', '--show-current') !== branch) {
        throw new Error('Check the existing worktree at ' + target);
    }
    console.log(`${branch} · ${target}`);
}
