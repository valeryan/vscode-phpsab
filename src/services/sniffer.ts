import { debounce } from 'lodash';
import { ChildProcess, spawn, SpawnOptions } from 'node:child_process';
import {
  CancellationTokenSource,
  Disposable,
  TextDocument,
  TextDocumentChangeEvent,
  window,
  workspace,
} from 'vscode';
import { OriginalCommand } from '../interfaces/common';
import { ConsoleError } from '../interfaces/console-error';
import { SettingsManager, SnifferMode } from '../interfaces/settings';
import { SnifferRunner } from '../interfaces/sniffer';
import { createStandardsPathResolver } from '../resolvers/standards-path-resolver';
import {
  determineNodeError,
  getPhpNotFoundRegex,
} from '../utils/error-handling/error-helpers';
import { addWindowsEnoentError } from '../utils/error-handling/windows-enoent-error';
import {
  constructCommandString,
  getArgs,
  parseArgs,
  shouldProcess,
} from '../utils/helpers';
import {
  clearAllDiagnostics,
  clearDocumentDiagnostics,
  constructDiagnostics,
  disposeDiagnostics,
} from './diagnostics';
import { logger } from './logger';

/**
 * The shared settings manager instance used by the sniffer throughout the file.
 * @type {SettingsManager}
 */
let settingsManager: SettingsManager;

/**
 * The active validator listener.
 * @type {Disposable}
 */
let validatorListener: Disposable;

/**
 * A map of cancellation sources and processes for running validations.
 * @type {Map<string, SnifferRunner>}
 */
const runnerCancellations: Map<string, SnifferRunner> = new Map();

/**
 * Cleans up the runner and removes it from the cancellation map.
 * @param {string} key The key corresponding to the document URI.
 * @param {SnifferRunner} runner The runner to clean up.
 */
const cleanupRunner = (key: string, runner: SnifferRunner): void => {
  if (runnerCancellations.get(key) === runner) {
    runnerCancellations.delete(key);
    runner.cancellation.dispose();
  }
};

/**
 * Cancels the validation for the given document URI.
 * @param {string} key The key corresponding to the document URI.
 */
const cancelValidation = (key: string): void => {
  const runner = runnerCancellations.get(key);
  if (runner) {
    runner.cancellation.cancel();
    cleanupRunner(key, runner);
  }
};

/**
 * Cancels and cleans up all active validations.
 */
const cancelAllValidations = (): void => {
  for (const key of runnerCancellations.keys()) {
    cancelValidation(key);
  }
};

/**
 * Validates and lints a document.
 *
 * @param document - The document to lint.
 * @returns {Promise<void>} A void promise that resolves once the validation is complete.
 */
const validate = async (document: TextDocument): Promise<void> => {
  const workspaceFolder = workspace.getWorkspaceFolder(document.uri);

  const settings = settingsManager.current;
  const resourceConf = settings.resources[workspaceFolder?.index ?? 0];
  const key = document.uri.toString();

  // Cancel any ongoing validation for this document before starting a new one.
  cancelValidation(key);

  // If the document should not be processed, clear any existing
  // diagnostics in the document and return early.
  if (shouldProcess(document, resourceConf, 'sniffer') === false) {
    clearDocumentDiagnostics(document);
    return;
  }

  logger.startTimer('Sniffer');

  const runner: SnifferRunner = {
    cancellation: new CancellationTokenSource(),
  };
  runnerCancellations.set(key, runner);
  const { token } = runner.cancellation;

  let standard: string;

  // Attempt to resolve the standards path for the sniffer, otherwise handle errors gracefully.
  try {
    standard = await createStandardsPathResolver(
      document,
      resourceConf,
    ).resolve();
  } catch (error: unknown) {
    // If an error occurs and the cancellation token has not been cancelled,
    // handle the error, and clear stale diagnostics.
    if (!token.isCancellationRequested) {
      clearDocumentDiagnostics(document);

      // Construct and display the error message for the user.
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      window.showErrorMessage(errorMessage, 'OK');
      logger.error(errorMessage);
    }

    // Clean up and return early to prevent further processing.
    cleanupRunner(key, runner);
    logger.endTimer('Sniffer');
    return;
  }

  // If the cancellation token has been cancelled (ie. the validation was cancelled or
  // the document was closed), clean up and return early to prevent further processing.
  if (token.isCancellationRequested) {
    cleanupRunner(key, runner);
    logger.endTimer('Sniffer');
    return;
  }

  const CSExecutable = resourceConf.executablePathCS;
  let lintArgs: string[];
  let fileText: string;
  let sniffer: ChildProcess;

  // Attempt to spawn the sniffer process with the arguments
  // and options, otherwise handle errors gracefully.
  try {
    // Get the arguments for the sniffer command.
    lintArgs = getArgs(
      document.fileName,
      standard,
      resourceConf.snifferArguments,
      'sniffer',
    );
    // Get the text content of the document to be processed by the sniffer.
    fileText = document.getText();

    // Construct the spawn options.
    const options: SpawnOptions = {
      cwd:
        resourceConf.workspaceRoot !== null
          ? resourceConf.workspaceRoot
          : undefined,
      env: settings.environment,
      // Required to prevent EINVAL errors when spawning .bat files on Windows.
      // https://github.com/valeryan/vscode-phpsab/issues/128
      // https://github.com/nodejs/node/issues/52554
      shell: true,
    };

    // Construct the full command string.
    const command = constructCommandString(CSExecutable, parseArgs(lintArgs));
    logger.info(`SNIFFER COMMAND: ${command}`);

    // Spawn the sniffer process with the constructed command and options.
    sniffer = spawn(command, options);
    // Store the spawned sniffer process in the runner for later reference and management.
    runner.process = sniffer;
  } catch (error: unknown) {
    // Clear any existing diagnostics for the document before handling the error.
    clearDocumentDiagnostics(document);

    // Log the error and show an error message to the user.
    const errorMessage = error instanceof Error ? error.message : String(error);
    logger.error(`Unable to start PHPCS: ${errorMessage}`);
    window.showErrorMessage(`Unable to start PHPCS: ${errorMessage}`, 'OK');

    // Clean up and return early.
    cleanupRunner(key, runner);
    logger.endTimer('Sniffer');
    return;
  }

  // Set the original command information (not parsed) for Windows ENOENT error handling
  const originalCommand: OriginalCommand = {
    commandPath: CSExecutable,
    args: lintArgs,
  };

  addWindowsEnoentError(sniffer, originalCommand, 'spawn');

  let nodeError: ConsoleError | null = null;
  if (sniffer.stdin) {
    sniffer.stdin.on('error', (error) => (nodeError = error as ConsoleError));
    sniffer.stdin.write(fileText);
    sniffer.stdin.end();
  } else {
    // Kill the process if we can't write to its `stdin`. We use `SIGKILL` to forcefully
    // terminate the process, and prevent it from hanging indefinitely.
    // This allows the `done` promise to resolve.
    sniffer.kill('SIGKILL');
  }

  let stdout = '';
  let stderr = '';

  if (sniffer.stdout) {
    sniffer.stdout.on('data', (data) => (stdout += data));
  }
  if (sniffer.stderr) {
    sniffer.stderr.on('data', (data) => (stderr += data));
  }

  sniffer.on('error', (error) => (nodeError = error as ConsoleError));

  /**
   * Promise that resolves when the sniffer process has finished executing.
   * Handles process exit, errors, and cancellation.
   */
  const done = new Promise<void>((resolve) => {
    // Listen for cancellation requests and kill the sniffer process if needed.
    sniffer.on('close', (exitcode, signal) => {
      logger.info(`SNIFFER EXIT CODE: ${exitcode}`);

      if (stderr) {
        logger.error(`SNIFFER STDERR: ${stderr.trim()}`);
      }

      // If the process was cancelled, clean up and resolve the promise early.
      if (token.isCancellationRequested) {
        cleanupRunner(key, runner);
        resolve();
        return;
      }

      // If the process was killed, encountered an error, received a close signal,
      // or produced no output, handle it as an error.
      if (sniffer.killed || nodeError || signal || !stdout) {
        // Clear any existing diagnostics for the document.
        clearDocumentDiagnostics(document);

        // Handle different error scenarios and construct appropriate error messages.
        let errorMsg = '';
        let extraLoggerMsg = '';

        // If the process was killed manually, we log an error message and inform the user.
        if (sniffer.killed) {
          errorMsg =
            'Unable to communicate with PHPCS. Please check your installation/configuration and try again.';
          extraLoggerMsg = `\nSniffer stdin is null - cannot send file content to phpcs`;
        }
        // Check if there was a node error during the spawn process.
        else if (nodeError) {
          // Destructure the returned object and assign to variables.
          ({ errorMsg, extraLoggerMsg } = determineNodeError(
            nodeError,
            'sniffer',
          ));
        }
        // Check if stderr returns with the "php is not recognized" or equivalent error.
        // If it does, then show an error message to the user because PHP is not on the
        // system's environment path.
        else if (getPhpNotFoundRegex().test(stderr)) {
          errorMsg = `Please add PHP to your system's environment path, or use the extension setting "phpExecutablePath". - PHPCS error: ${stderr}`;
        }
        // Check if the process was terminated by a signal.
        else if (signal) {
          errorMsg = `PHPCS terminated by signal ${signal}.`;
        }
        // Otherwise, PHPCS did not produce a report.
        else {
          errorMsg = `PHPCS did not produce a report (exit code: ${exitcode}).`;
        }

        logger.error(`${errorMsg}${extraLoggerMsg}`);
        window.showErrorMessage(errorMsg, 'OK');

        // Clean up, resolve the promise, and return early.
        cleanupRunner(key, runner);
        resolve();
        return;
      }

      // Attempt to construct diagnostics from the PHPCS output.
      try {
        constructDiagnostics(stdout, document, settingsManager.current);
      } catch (error) {
        const message = 'Unable to process the PHPCS report.';
        logger.error(
          `${message}\n${error instanceof Error ? (error.stack ?? error.message) : String(error)}\n${stdout}\n${stderr}`,
        );
        // Show an Error message to the user, and offer to open the output channel.
        window
          .showErrorMessage(
            `${message} See the output channel for details.`,
            'OK',
            'Open Output Channel',
          )
          .then((selection) => {
            // If user chose to open output channel, then show it.
            if (selection === 'Open Output Channel') {
              logger.showChannel();
            }
          });
      } finally {
        cleanupRunner(key, runner);
        resolve();
      }
    });
  });

  window.setStatusBarMessage('PHP Sniffer: validating…', done);
  logger.endTimer('Sniffer');
};

/**
 * Refreshes validation on any open documents.
 */
const refresh = (): void => {
  clearAllDiagnostics();

  workspace.textDocuments.forEach(validate);
};

/**
 * Sets the validation event listening.
 */
const setValidatorListener = (): void => {
  if (validatorListener) {
    validatorListener.dispose();
  }
  const settings = settingsManager.current;
  const run: SnifferMode = settings.snifferMode;
  const delay: number = settings.snifferTypeDelay;

  if (run === 'onType') {
    const validator = debounce(
      ({ document }: TextDocumentChangeEvent): void => {
        validate(document);
      },
      delay,
    );
    validatorListener = workspace.onDidChangeTextDocument(validator);
  } else {
    validatorListener = workspace.onDidSaveTextDocument(validate);
  }
};

/**
 * Dispose Sniffer diagnostics.
 */
export const disposeSniffer = (): void => {
  cancelAllValidations();
  clearAllDiagnostics();
  disposeDiagnostics();
};

/**
 * Activates the Sniffer and register the event listeners.
 * @param {Disposable[]} subscriptions The array of disposables to which the event listeners will be added.
 * @param {SettingsManager} manager The shared settings manager.
 */
export const activateSniffer = (
  subscriptions: Disposable[],
  manager: SettingsManager,
): void => {
  settingsManager = manager;

  // On settings reload, update the validator listener if necessary,
  // and re-validate/re-lint open documents.
  manager.onDidChange(
    ({ shouldUpdateSnifferValidatorListener }) => {
      // If the sniffer validator listener needs to be updated, set it accordingly.
      if (shouldUpdateSnifferValidatorListener) {
        setValidatorListener();
      }
      refresh();
    },
    null,
    subscriptions,
  );

  // On text document open, validate the document.
  workspace.onDidOpenTextDocument(validate, null, subscriptions);

  // On text document close, cancel validation and clear diagnostics.
  workspace.onDidCloseTextDocument(
    (document) => {
      cancelValidation(document.uri.toString());
      clearDocumentDiagnostics(document);
    },
    null,
    subscriptions,
  );

  refresh();
  setValidatorListener();
  subscriptions.push(new Disposable(() => validatorListener.dispose()));
};
