/** Fixer process execution: spawns PHPCBF and returns its raw result. Making sense of the result is the job of `fixer-logic.ts`. */

import { spawnSync, SpawnSyncOptions } from 'node:child_process';
import { OriginalCommand } from '../interfaces/common';
import { ConsoleError } from '../interfaces/console-error';
import { FixerProcessRequest, FixerProcessResult } from '../interfaces/fixer';
import { logger } from '../services/logger';
import { addWindowsEnoentError } from '../utils/error-handling/windows-enoent-error';
import { constructCommandString, parseArgs } from '../utils/helpers';

/**
 * Runs PHPCBF with the file text on stdin and waits for it to finish.
 *
 * @param {FixerProcessRequest} request What to run, and with which input.
 * @returns {FixerProcessResult} The raw result of the process.
 */
export const runFixerProcess = (
  request: FixerProcessRequest,
): FixerProcessResult => {
  const options: SpawnSyncOptions = {
    cwd: request.cwd,
    env: request.env,
    encoding: 'utf8',
    input: request.input,
    // Required to prevent EINVAL errors when spawning .bat files on Windows.
    // https://github.com/valeryan/vscode-phpsab/issues/128
    // https://github.com/nodejs/node/issues/52554
    shell: true,
  };

  const parsedArgs = parseArgs(request.args);

  const command = constructCommandString(request.executablePath, parsedArgs);

  logger.info(`FIXER COMMAND: ${command}`);

  const fixer = spawnSync(command, options);

  const exitCode = fixer.status;
  const stdout = fixer.stdout.toString();
  const stderr = fixer.stderr.toString();

  // Set the original command information (not parsed) for Windows ENOENT error handling
  const originalCommand: OriginalCommand = {
    commandPath: request.executablePath,
    args: request.args,
  };

  // The spawn error, or on Windows the "command not found" that cmd.exe only reports as exit code 1.
  const nodeError =
    (fixer.error as ConsoleError) ||
    addWindowsEnoentError(fixer, originalCommand, 'spawnSync') ||
    null;

  return { exitCode, stdout, stderr, nodeError };
};
