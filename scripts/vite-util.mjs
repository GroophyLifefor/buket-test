import net from 'net';
import { spawn, execSync } from 'child_process';

export function waitForPort(port, timeout = 30000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tryConnect = () => {
      const sock = net.connect(port, '127.0.0.1');
      sock.once('connect', () => { sock.destroy(); resolve(); });
      sock.once('error', () => {
        sock.destroy();
        if (Date.now() - start > timeout) reject(new Error('port timeout'));
        else setTimeout(tryConnect, 250);
      });
    };
    tryConnect();
  });
}

export function killProcess(proc) {
  try { proc.kill(); } catch { /* already dead */ }
  // Kill whatever still listens on 5173 (Windows process-tree kills are unreliable)
  try {
    const out = execSync(`powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty OwningProcess"`).toString().trim();
    if (out) {
      for (const pid of out.split(/\s+/)) {
        if (pid) execSync(`taskkill /F /T /PID ${pid}`, { stdio: 'ignore' });
      }
    }
  } catch { /* nothing on port */ }
}
