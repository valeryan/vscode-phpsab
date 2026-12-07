// Exit codes of the tools and what they mean. Must stay free of VS Code, the fixer logic and its unit test use it.

// PHPCBF exit codes. 0-2 mean the run did its job, all others mean something went wrong.
export enum FixerExitCode {
  NO_FIXABLE_ERRORS = 0,
  ALL_FIXED = 1,
  SOME_NOT_FIXED = 2,
  GENERAL_ERROR = 3,
  APPLICATION_CONFIG_ERROR = 16,
  FIXER_CONFIG_ERROR = 32,
  APPLICATION_EXCEPTION = 64,
  FATAL_ERROR = 255,
}

// Error messages for the PHPCBF exit codes that mean something went wrong.
export const fixerExitCodeErrors: { [key: number]: string } = {
  [FixerExitCode.GENERAL_ERROR]:
    'FIXER: A general script execution error occurred.',
  [FixerExitCode.APPLICATION_CONFIG_ERROR]:
    'FIXER: Configuration error of the application.',
  [FixerExitCode.FIXER_CONFIG_ERROR]: 'FIXER: Configuration error of a Fixer.',
  [FixerExitCode.APPLICATION_EXCEPTION]:
    'FIXER: Exception raised within the application.',
  [FixerExitCode.FATAL_ERROR]: 'FIXER: A Fatal execution error occurred.',
};

/**
 * Get the error message for a PHPCBF exit code that means something went wrong.
 *
 * @param {number} exitCode The exit code of the PHPCBF process.
 * @returns {string} The message for the exit code, or a generic one if the exit code is unknown.
 */
export const getFixerExitCodeError = (exitCode: number): string => {
  return (
    fixerExitCodeErrors[exitCode] ||
    `FIXER: An unknown error occurred with exit code ${exitCode}.`
  );
};
