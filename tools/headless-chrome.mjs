// Shuts down the headless Chrome the profiling and capture scripts start. On macOS each Chrome launch copies the app
// (about 1.5 GB) into a code-signing folder under /var/folders and removes it on a clean exit. A Chrome that is killed
// or left running when its script fails keeps that copy, and enough of them fill the disk. So the scripts close Chrome
// through the DevTools protocol, wait for it to exit, and do the same when they fail or are interrupted.
import { rmSync } from 'node:fs';

export function headlessChrome(chrome, profile, port) {
  let closing = null;
  async function close() {
    closing ??= (async () => {
      if (chrome.exitCode === null && chrome.signalCode === null) {
        const exited = new Promise(resolve => chrome.once('exit', resolve));
        try {
          const { webSocketDebuggerUrl } = await fetch(`http://127.0.0.1:${port}/json/version`).then(r => r.json());
          const socket = new WebSocket(webSocketDebuggerUrl);
          await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
          socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
        } catch {}
        const timer = setTimeout(() => chrome.kill(), 10000);
        await exited;
        clearTimeout(timer);
      }
      rmSync(profile, { recursive: true, force: true });
    })();
    return closing;
  }
  const fail = async error => {
    if (error) console.error(error);
    await close();
    process.exit(1);
  };
  process.once('SIGINT', () => fail());
  process.once('SIGTERM', () => fail());
  process.once('uncaughtException', fail);
  process.once('unhandledRejection', fail);
  return close;
}
