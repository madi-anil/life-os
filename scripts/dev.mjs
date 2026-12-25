import { spawn } from 'node:child_process';

const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

const server = spawn(npmCmd, ['run', 'dev:server'], {
  stdio: 'inherit',
  shell: isWin,
});
const client = spawn(npmCmd, ['run', 'dev:client'], {
  stdio: 'inherit',
  shell: isWin,
});

function stopAll(signal = 'SIGTERM') {
  if (!server.killed) server.kill(signal);
  if (!client.killed) client.kill(signal);
}

process.on('SIGINT', () => {
  stopAll('SIGINT');
  process.exit(0);
});
process.on('SIGTERM', () => {
  stopAll('SIGTERM');
  process.exit(0);
});

server.on('exit', (code) => {
  if (code && code !== 0) {
    stopAll();
    process.exit(code);
  }
});
client.on('exit', (code) => {
  if (code && code !== 0) {
    stopAll();
    process.exit(code);
  }
});
