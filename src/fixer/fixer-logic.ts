/**
 * Fixer logic: turns the raw result of a PHPCBF run into what the extension should do with it.
 * Must stay free of VS Code and process execution, so it can be unit tested on its own.
 * So don't import `vscode`, `node:child_process`, the logger or `utils/helpers` here (they all need VS Code).
 */

import { ConsoleError } from '../interfaces/console-error';
import { FixerOutcome, FixerProcessResult } from '../interfaces/fixer';
import {
  determineNodeError,
  getPhpNotFoundRegex,
} from '../utils/error-handling/error-helpers';

/** Error messages for the PHPCBF exit codes that mean something went wrong. */
export const fixerExitCodeErrors: { [key: number]: string } = {
  3: 'FIXER: A general script execution error occurred.',
  16: 'FIXER: Configuration error of the application.',
  32: 'FIXER: Configuration error of a Fixer.',
  64: 'FIXER: Exception raised within the application.',
  255: 'FIXER: A Fatal execution error occurred.',
};

/**
 * Should stdout go to the log? Only if it's an error (starts with "ERROR" or a newline), otherwise it's the whole file and clutters the log.
 * phpcbf 3.x prints errors to stdout. Can be removed once we require phpcbf 4.x, which prints them to stderr.
 *
 * @param {string} stdout The raw stdout
 * @param {string} eol The end-of-line marker of the operating system
 * @returns {boolean} Whether stdout should be logged
 */
export const shouldLogStdout = (stdout: string, eol: string): boolean => {
  return (
    stdout.length > 0 && (stdout.startsWith('ERROR') || stdout.startsWith(eol))
  );
};

/**
 * Is stdout really fixed code? It must be non-empty, differ from the original text and not start with a newline (all stdout errors do).
 *
 * @param {string} stdout The raw stdout
 * @param {string} originalFileText The original file text
 * @param {string} eol The end-of-line marker of the operating system
 * @returns {boolean} Whether fixes were successfully applied
 */
export const hasValidFixedOutput = (
  stdout: string,
  originalFileText: string,
  eol: string,
): boolean => {
  return (
    stdout.length > 0 && stdout !== originalFileText && !stdout.startsWith(eol)
  );
};

/**
 * Builds the `failed` outcome for a Node error.
 *
 * @param {ConsoleError} nodeError The Node error object.
 * @param {string} error The error message so far, the Node error message gets appended to it.
 * @returns {FixerOutcome} The `failed` outcome.
 */
const failedWithNodeError = (
  nodeError: ConsoleError,
  error: string = '',
): FixerOutcome => {
  const { errorMsg, extraLoggerMsg } = determineNodeError(nodeError, 'fixer');

  return { status: 'failed', error: error + errorMsg, extraLoggerMsg };
};

/**
 * Decides what a fixer run means: nothing to do, fixed text to apply, or an error to show.
 *
 * @param {FixerProcessResult} run The raw result of the fixer process.
 * @param {string} originalFileText The file text that was passed to the fixer.
 * @param {string} eol The end-of-line marker of the operating system.
 * @returns {FixerOutcome} What the extension has to do with the result.
 */
export const evaluateFixerRun = (
  run: FixerProcessResult,
  originalFileText: string,
  eol: string,
): FixerOutcome => {
  const { exitCode, stdout, stderr, nodeError } = run;

  // stderr says PHP wasn't found ("php is not recognized" or similar), so tell the user to put PHP on the path.
  if (getPhpNotFoundRegex().test(stderr)) {
    return {
      status: 'phpNotFound',
      error: `Please add PHP to your system's environment path, or use the extension setting "phpExecutablePath". - PHPCBF error: ${stderr}`,
    };
  }

  // PHPCBF exit codes: 0 = nothing to fix, 1 = everything fixed, 2 = some fixes failed, 3 = general script execution error.
  switch (exitCode) {
    case null: {
      // No exit code and no error: nothing to report.
      if (!nodeError) {
        return { status: 'noResult' };
      }

      // The process didn't run properly, report the Node error.
      return failedWithNodeError(nodeError);
    }
    case 0:
    case 1: {
      // We got fixed code back, so everything fixable was fixed.
      if (hasValidFixedOutput(stdout, originalFileText, eol)) {
        return {
          status: 'completed',
          text: stdout,
          message: 'All fixable errors were fixed correctly.',
        };
      }

      // No usable output, but a Node error.
      if (nodeError) {
        return failedWithNodeError(nodeError);
      }

      // Otherwise there was nothing to fix.
      return {
        status: 'completed',
        text: '',
        message: 'No fixable errors were found.',
      };
    }
    case 2: {
      // We got fixed code back, but some fixable errors are still in there.
      if (hasValidFixedOutput(stdout, originalFileText, eol)) {
        return {
          status: 'completed',
          text: stdout,
          message: 'FIXER failed to fix some of the fixable errors.',
        };
      }

      // No usable output, but a Node error.
      if (nodeError) {
        return failedWithNodeError(nodeError);
      }

      // No usable output and no error: nothing to apply and nothing to tell the user.
      return { status: 'completed', text: '', message: '' };
    }
    default: {
      // Any other exit code is a PHPCBF error. Start with the message for the exit code.
      const error =
        fixerExitCodeErrors[exitCode] ||
        `FIXER: An unknown error occurred with exit code ${exitCode}.`;

      // PHPCBF printed something, that's the best explanation we have.
      if (stdout.length > 0) {
        return {
          status: 'failed',
          error: `${error}\n${stdout}\n`,
          extraLoggerMsg: '',
        };
      }

      // No output, but a Node error.
      if (nodeError) {
        return failedWithNodeError(nodeError, error);
      }

      // Nothing to go on at all, so a generic fatal error.
      return {
        status: 'failed',
        error: `${error}FATAL: Unknown error occurred.`,
        extraLoggerMsg: '',
      };
    }
  }
};
