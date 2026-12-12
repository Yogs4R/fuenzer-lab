import { spinner } from '@clack/prompts';
import pc from 'picocolors';
import { AGENT_ICON, AGENT_LABEL, type Progress, type ProgressEvent } from '../core/progress.js';

function format(e: ProgressEvent): string {
  return `${AGENT_ICON[e.agent]} ${pc.bold(AGENT_LABEL[e.agent])}: ${e.text}`;
}

/**
 * Show pipeline progress in the terminal. In a TTY a spinner shows the latest update and
 * finished steps stay on screen; otherwise every event is printed as a line (logs, CI).
 */
export function attachTerminalProgress(progress: Progress): () => void {
  const tty = process.stdout.isTTY;
  const s = tty ? spinner() : null;
  let spinning = false;

  const onEvent = (e: ProgressEvent) => {
    const line = format(e);
    if (!s) {
      console.log(e.kind === 'error' ? pc.red(line) : line);
      return;
    }
    if (e.kind === 'done' || e.kind === 'error') {
      if (spinning) s.stop(e.kind === 'error' ? pc.red(line) : line);
      else console.log(line);
      spinning = false;
      return;
    }
    if (spinning) s.message(line);
    else {
      s.start(line);
      spinning = true;
    }
  };

  progress.on('event', onEvent);
  return () => {
    progress.off('event', onEvent);
    if (spinning) s?.stop();
  };
}
