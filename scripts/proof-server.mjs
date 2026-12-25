import { fork } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';

export function assertProofServerRunning(child) {
  if (child.exitCode !== null || child.signalCode !== null) throw new Error('Proof server exited');
}

export async function stopProofServer(child) {
  if (child.pid === undefined || child.exitCode !== null || child.signalCode !== null) return;
  const exited = once(child, 'exit');
  child.kill();
  await exited;
}

export async function startProofServer() {
  const child = fork(fileURLToPath(new URL('./serve-proof.mjs', import.meta.url)), ['--ephemeral'], {
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  try {
    const port = await new Promise((resolve, reject) => {
      const cleanup = () => {
        clearTimeout(timer);
        child.off('message', onMessage);
        child.off('exit', onExit);
        child.off('error', onError);
      };
      const finish = (callback, value) => { cleanup(); callback(value); };
      const onMessage = message => {
        if (message?.type === 'proof-listening' && Number.isInteger(message.port) &&
            message.port > 0 && message.port <= 65535) {
          finish(resolve, message.port);
        }
      };
      const onExit = () => finish(reject, new Error('Proof server exited before listening'));
      const onError = error => finish(reject, error);
      const timer = setTimeout(() => finish(reject, new Error('Proof server did not listen')), 5000);
      child.on('message', onMessage);
      child.once('exit', onExit);
      child.once('error', onError);
    });
    assertProofServerRunning(child);
    return { child, url: `http://127.0.0.1:${port}/` };
  } catch (error) {
    await stopProofServer(child);
    throw error;
  }
}
