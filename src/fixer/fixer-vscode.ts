/**
 * VS Code side of the fixer: registers the command and the formatter, reads the document and settings, shows notifications and logs.
 * PHPCBF itself is run by `fixer-process.ts`, and `fixer-logic.ts` decides what its result means.
 */

import {
  commands,
  Disposable,
  languages,
  Position,
  ProviderResult,
  Range,
  TextDocument,
  TextEdit,
  window,
  workspace,
} from 'vscode';
import { SettingsManager } from '../interfaces/settings';
import { logger } from '../logger';
import { createStandardsPathResolver } from '../resolvers/standards-path-resolver';
import { getArgs, getEOL, shouldProcess } from '../utils/helpers';
import { evaluateFixerRun, shouldLogStdout } from './fixer-logic';
import { runFixerProcess } from './fixer-process';

/**
 * The shared settings manager instance used by the fixer throughout the file.
 *
 * @type {SettingsManager}
 */
let settingsManager: SettingsManager;

/**
 * Get the document range
 *
 * @param {TextDocument} document TextDocument
 * @returns {Range} The full range of the document.
 */
const documentFullRange = (document: TextDocument) =>
  new Range(
    new Position(0, 0),
    document.lineAt(document.lineCount - 1).range.end,
  );

/**
 * Check if the given range covers the entire document.
 *
 * @param {Range} range The range to check.
 * @param {TextDocument} document he text document containing the range.
 * @returns {boolean} True if the range covers the entire document, false otherwise.
 */
const isFullDocumentRange = (range: Range, document: TextDocument): boolean =>
  range.isEqual(documentFullRange(document));

/**
 * Run the fixer process and format the document.
 *
 * @param {TextDocument} document The text document to format.
 * @param {boolean} fullDocument Whether to format the full document.
 * @returns {Promise<string>} A promise that resolves to the formatted document text.
 */
const format = async (
  document: TextDocument,
  fullDocument: boolean,
): Promise<string> => {
  const settings = settingsManager.current;
  const workspaceFolder = workspace.getWorkspaceFolder(document.uri);

  const resourceConf = settings.resources[workspaceFolder?.index ?? 0];

  // If the document should not be processed, return early.
  if (shouldProcess(document, resourceConf, 'fixer') === false) {
    // Only show information dialog if fixer is disabled.
    // (We don't want to spam users if it's not a PHP file or if it's excluded via glob patterns.)
    if (resourceConf.fixerEnable === false) {
      window.showInformationMessage(
        'Fixer is disabled for this workspace or PHPCBF was not found for this workspace.',
      );
    }

    return '';
  }

  logger.startTimer('Fixer');

  // Setup and spawn fixer process

  let standard: string;

  try {
    standard = await createStandardsPathResolver(
      document,
      resourceConf,
    ).resolve();
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    window.showErrorMessage(errorMessage, 'OK');
    logger.error(errorMessage);

    return '';
  }

  const lintArgs = getArgs(
    document.fileName,
    standard,
    resourceConf.fixerArguments,
    'fixer',
  );

  const fileText = document.getText();

  const run = runFixerProcess({
    executablePath: resourceConf.executablePathCBF,
    args: lintArgs,
    input: fileText,
    cwd:
      resourceConf.workspaceRoot !== null
        ? resourceConf.workspaceRoot
        : undefined,
    env: settings.environment,
  });

  const eol = getEOL();

  logger.info(`FIXER EXIT CODE: ${run.exitCode}`);

  if (shouldLogStdout(run.stdout, eol)) {
    logger.info(`FIXER STDOUT: ${run.stdout.trim()}`);
  }

  if (run.stderr) {
    logger.error(`FIXER STDERR: ${run.stderr.trim()}`);
  }

  // Let the logic decide what the run means, then show and log it here.
  const outcome = evaluateFixerRun(run, fileText, eol);

  if (outcome.status === 'phpNotFound') {
    window.showErrorMessage(outcome.error, 'OK');
    return '';
  }

  if (outcome.status === 'noResult') {
    return '';
  }

  logger.endTimer('Fixer');

  // A failed run has no message for the user, only an error.
  const message = outcome.status === 'completed' ? outcome.message : '';

  window.showInformationMessage(message);

  if (outcome.status === 'failed') {
    logger.error(`${outcome.error}${outcome.extraLoggerMsg}`);
    return Promise.reject(outcome.error);
  } else {
    logger.info(`FIXER MESSAGE: ${message}`);
  }

  return outcome.text;
};

/**
 * Activate the fixer.
 *
 * @param {Disposable[]} subscriptions The array of disposables.
 * @param {SettingsManager} manager The shared settings manager.
 */
export const activateFixer = (
  subscriptions: Disposable[],
  manager: SettingsManager,
) => {
  settingsManager = manager;

  // Register the fixer command to format from command palette.
  const fixerCommand = commands.registerTextEditorCommand(
    'fixer.fix',
    (textEditor) => {
      if (textEditor.document.languageId === 'php') {
        commands.executeCommand('editor.action.formatDocument');
      }
    },
  );

  // Register fixer as a document formatter for PHP.
  const formatter = languages.registerDocumentRangeFormattingEditProvider(
    { scheme: 'file', language: 'php' },
    {
      provideDocumentRangeFormattingEdits: async (document, range) => {
        logger.info(`Starting to format the document: ${document.fileName}`);
        try {
          return await registerFixerAsDocumentProvider(document, range);
        } catch (error) {
          logger.error(`DEBUG: Error in provider: ${error}`);
          throw error;
        }
      },
    },
  );

  subscriptions.push(fixerCommand);
  subscriptions.push(formatter);
};

/**
 * Setup wrapper to format for extension
 *
 * @param {TextDocument} document The text document to format.
 * @param {Range} range The range within the document to format.
 * @returns {ProviderResult<TextEdit[]>} The text edits to apply to the document.
 */
export const registerFixerAsDocumentProvider = (
  document: TextDocument,
  range: Range,
): ProviderResult<TextEdit[]> => {
  return new Promise((resolve, reject) => {
    const fullRange = documentFullRange(document);
    const isFullDocument = isFullDocumentRange(range, document);

    format(document, isFullDocument)
      .then((text) => {
        if (text.length > 0) {
          // Edit the document with the fixes.
          return resolve([new TextEdit(fullRange, text)]);
        } else {
          // Nothing to fix.
          return resolve([]);
        }
      })
      .catch((err) => {
        window.showErrorMessage(err, 'OK');
        return reject(err);
      });
  });
};
