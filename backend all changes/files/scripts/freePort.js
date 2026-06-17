const { execFileSync } = require('child_process');
require('dotenv').config({ override: true });

const port = Number(process.argv[2] || process.env.PORT || 5001);

if (!Number.isInteger(port) || port <= 0) {
  console.error(`Invalid port: ${process.argv[2] || process.env.PORT}`);
  process.exit(1);
}

const run = (command, args) => {
  try {
    return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    return '';
  }
};

if (process.platform === 'win32') {
  const script = [
    `$connections = Get-NetTCPConnection -LocalPort ${port} -State Listen -ErrorAction SilentlyContinue`,
    '$processIds = $connections | Select-Object -ExpandProperty OwningProcess -Unique',
    'foreach ($processId in $processIds) {',
    '  if ($processId -and $processId -ne 0) {',
    '    Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue',
    '    Write-Output "Freed port by stopping process $processId"',
    '  }',
    '}',
  ].join('; ');

  const output = run('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', script]);
  if (output.trim()) {
    console.log(output.trim());
  }
} else {
  const pids = run('sh', ['-c', `lsof -ti tcp:${port} 2>/dev/null || true`])
    .split(/\s+/)
    .map((pid) => pid.trim())
    .filter(Boolean);

  for (const pid of pids) {
    run('kill', ['-9', pid]);
    console.log(`Freed port by stopping process ${pid}`);
  }
}
