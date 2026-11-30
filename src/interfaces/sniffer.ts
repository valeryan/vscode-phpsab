import { ChildProcess } from 'node:child_process';
import { CancellationTokenSource } from 'vscode';

export interface SnifferRunner {
  /**
   * The cancellation token source for the sniffer process.
   */
  cancellation: CancellationTokenSource;

  /**
   * The child process for the sniffer, if it has been spawned.
   */
  process?: ChildProcess;
}
