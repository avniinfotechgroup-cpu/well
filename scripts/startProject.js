const { spawn, spawnSync } = require('child_process');
const path = require('path');
const net = require('net');

const rootDir = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

const run = (command, args, options = {}) => {
  const result = spawnSync(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
    shell: false,
    ...options,
  });

  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
};

const freePort = (port) => {
  run(process.execPath, [path.join(rootDir, 'scripts', 'freePort.js'), String(port)]);
};

const waitForPort = (port, host = '127.0.0.1', timeoutMs = 30000) => new Promise((resolve, reject) => {
  const startedAt = Date.now();

  const check = () => {
    const socket = net.createConnection({ port, host });

    socket.on('connect', () => {
      socket.end();
      resolve();
    });

    socket.on('error', () => {
      socket.destroy();
      if (Date.now() - startedAt > timeoutMs) {
        reject(new Error(`Timed out waiting for ${host}:${port}`));
        return;
      }

      setTimeout(check, 500);
    });
  };

  check();
});

console.log('Preparing local dev servers...');
freePort(3000);
freePort(5001);
freePort(8000);

const children = [];

const start = (name, command, args, cwd = rootDir) => {
  const spawnCommand = process.platform === 'win32' ? 'cmd.exe' : command;
  const spawnArgs = process.platform === 'win32'
    ? ['/d', '/s', '/c', [command, ...args].join(' ')]
    : args;

  const child = spawn(spawnCommand, spawnArgs, {
    cwd,
    stdio: 'inherit',
    shell: false,
    env: {
      ...process.env,
      NODE_ENV: 'development',
    },
  });

  child.on('exit', (code, signal) => {
    if (shuttingDown) return;
    console.log(`${name} stopped${signal ? ` by ${signal}` : code === null ? '' : ` with code ${code}`}.`);
    if (name === 'Backend') {
      console.error('Backend exited unexpectedly. Restart with: npm run dev');
    }
    shutdown(code || 1);
  });

  child.on('error', (error) => {
    console.error(`${name} failed to start: ${error.message}`);
    shutdown(1);
  });

  children.push(child);
};

let shuttingDown = false;

const shutdown = (code = 0) => {
  if (shuttingDown) return;
  shuttingDown = true;

  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGINT');
    }
  }

  setTimeout(() => process.exit(code), 300);
};

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const main = async () => {
  console.log('Starting AI backend on http://127.0.0.1:8000');
  start('AI backend', npmCmd, ['run', 'start'], path.join(rootDir, 'aibackend'));

  console.log('Waiting for AI backend to be ready...');
  await waitForPort(8000);

  console.log('Starting backend on http://localhost:5001');
  start('Backend', npmCmd, ['run', 'dev:api']);

  console.log('Waiting for backend to be ready...');
  await waitForPort(5001);

  console.log('Starting web app on http://localhost:3000');
  start('Web app', npmCmd, ['run', 'dev:web']);

  console.log('');
  console.log('Open this URL: http://localhost:3000/well-management/web/');
};

main().catch((error) => {
  console.error(error.message);
  shutdown(1);
});
