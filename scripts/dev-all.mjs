import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const children = [
  spawn(npmCmd, ['run', 'dev:server'], { stdio: 'inherit', shell: isWin }),
  spawn(npmCmd, ['run', 'dev:client'], { stdio: 'inherit', shell: isWin }),
];

let exiting = false;
function shutdown(code = 0) {
  if (exiting) return;
  exiting = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill();
    }
  }
  process.exit(code);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

for (const child of children) {
  child.on('exit', (code) => {
    if (!exiting) {
      shutdown(code ?? 0);
    }
  });
}
