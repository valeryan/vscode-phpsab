// Process execution for the tools: spawns the executable and returns its raw result. Making sense of the result is the job of the caller.
// For now only the fixer uses it.

import { spawnSync, SpawnSyncOptions } from 'node:child_process';
import { OriginalCommand, ToolType } from '../interfaces/common';
import { ConsoleError } from '../interfaces/console-error';
import { ProcessRequest, ProcessResult } from '../interfaces/process';
import { logger } from '../services/logger';
import { addWindowsEnoentError } from './error-handling/windows-enoent-error';
import { constructCommandString, parseArgs } from './helpers';

/**
 * Runs the executable with the input on stdin and waits for it to finish.
 *
 * @param {ProcessRequest} request What to run, and with which input.
 * @param {ToolType} toolType The tool that runs the process (e.g. 'fixer'), used in the log.
 * @returns {ProcessResult} The raw result of the process.
 */
export const runProcess = (
  request: ProcessRequest,
  toolType: ToolType,
): ProcessResult => {
  const options: SpawnSyncOptions = {
    cwd: request.cwd,
    env: request.env,
    encoding: 'utf8',
    input: request.input,
    // Shell is required to prevent EINVAL errors when spawning .bat files on Windows.
    // https://github.com/valeryan/vscode-phpsab/issues/128
    // https://github.com/nodejs/node/issues/52554
    // It can be a string to test with a specific shell like 'C:\\Program Files\\Git\\bin\\bash.exe'
    shell: true,
  };

  const parsedArgs = parseArgs(request.args);

  const command = constructCommandString(request.executablePath, parsedArgs);

  logger.info(`${toolType.toUpperCase()} COMMAND: ${command}`);

  const childProcess = spawnSync(command, options);

  const exitCode = childProcess.status;
  const stdout = childProcess.stdout.toString();
  const stderr = childProcess.stderr.toString();

  // Set the original command information (not parsed) for Windows ENOENT error handling
  const originalCommand: OriginalCommand = {
    commandPath: request.executablePath,
    args: request.args,
  };

  // The spawn error, or on Windows the "command not found" that cmd.exe only reports as exit code 1.
  const nodeError =
    (childProcess.error as ConsoleError) ||
    addWindowsEnoentError(childProcess, originalCommand, 'spawnSync') ||
    null;

  return { exitCode, stdout, stderr, nodeError };
};
