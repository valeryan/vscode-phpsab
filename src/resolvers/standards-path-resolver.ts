import fs from 'node:fs/promises';
import path from 'node:path';
import { TextDocument, window, workspace } from 'vscode';
import { ConsoleError } from '../interfaces/console-error';
import { PathResolver } from '../interfaces/path-resolver';
import { ResourceSettings } from '../interfaces/settings';
import { logger } from '../services/logger';
import { isSingleFileMode } from '../services/settings';
import { getErrorCodeDescription } from '../utils/error-handling/error-helpers';
import {
  expandHomeDir,
  isFile,
  isPathValid,
  normalizePath,
} from './path-resolver-utils';

/**
 * Create a path resolver for the coding standard ruleset
 * based on the provided document and configuration.
 * @param {TextDocument} document The text document for which to resolve the coding standard.
 * @param {ResourceSettings} config The resource settings containing the coding standard configuration.
 * @returns {PathResolver} A {@link PathResolver} object for the specified document and configuration, which resolves the path to the appropriate coding standard ruleset.
 */
export const createStandardsPathResolver = (
  document: TextDocument,
  config: ResourceSettings,
): PathResolver => {
  const resolve = async (): Promise<string> => {
    // Normalize the possible comma-separated configured standard.
    const configuredStandard = normalizeStandards(config.standard);

    // Check if the standard(s) is valid, and throw an error if not.
    if (!isStandardValid(configuredStandard)) {
      throw new Error(`Invalid coding standard:\n"${configuredStandard}".`);
    }

    // If auto ruleset search is disabled, single file mode is active, or standard is a simple name,
    // return the configured standard as-is.
    if (
      config.autoRulesetSearch === false ||
      isSingleFileMode() ||
      isAllStandardNames(configuredStandard)
    ) {
      return configuredStandard;
    }

    const resolved = await startAutoRulesetSearch(
      document,
      config,
      configuredStandard,
    );

    // Return the resolved path if found, otherwise fall back to the configured standard.
    return resolved ?? configuredStandard;
  };

  return {
    resolve,
  };
};

/**
 * Normalize the comma-separated coding standards string by splitting it into individual
 * entries, and for each entry, trim whitespace, remove empty entries, expand the home
 * directory (~) and normalize the path, and rejoin them as a comma-separated string.
 * @param {string | null} standard The coding standard string to normalize.
 * @returns {string} The normalized coding standard string.
 */
const normalizeStandards = (standard: string | null): string => {
  return (standard ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean) // Remove empty entries.
    .map((entry) => normalizePath(expandHomeDir(entry)))
    .join(',');
};

/**
 * Start the automatic search for the coding standard ruleset in the workspace.
 * @param {TextDocument} document The text document for which to search the coding standard ruleset for.
 * @param {ResourceSettings} config The resource settings containing the coding standard configuration.
 * @param {string} configuredStandard The normalized configured coding standard string.
 * @returns {Promise<string | undefined>} The resolved ruleset path if found, otherwise undefined.
 */
const startAutoRulesetSearch = async (
  document: TextDocument,
  config: ResourceSettings,
  configuredStandard: string,
): Promise<string | undefined> => {
  /**
   * Map to store errors encountered during the auto ruleset search.
   * The `key` is the error code and the `value` is an array of paths where the error occurred.
   */
  const errors = new Map<string, string[]>();

  const resource = document.uri;
  const folder = workspace.getWorkspaceFolder(resource);

  // If no workspace folder found, record an error and skip auto search.
  if (!folder) {
    errors.set('NO_WORKSPACE', [resource.fsPath]);
  }
  // Otherwise, start auto ruleset search.
  else {
    const searchPaths = createSearchPaths(resource.fsPath, folder.uri.fsPath);
    logger.debug('Standards Search paths: ', searchPaths);

    const candidateFiles = createFilesToCheck(
      searchPaths,
      config.allowedAutoRulesets,
    );

    // Attempt to find a ruleset in the search paths.
    const resolved = await findRuleset(candidateFiles, errors);

    // If a ruleset was resolved...
    if (resolved) {
      // Log any skipped ruleset candidates that had errors.
      logSkippedRulesetCandidates(errors);

      logger.info(`Using the found coding standard ruleset: "${resolved}"`);
      // Return the resolved ruleset.
      return resolved;
    }
  }

  // If we reach here, auto ruleset search could not resolve a ruleset path, report the failure.
  logSearchFailure(configuredStandard, errors);
  return undefined;
};

/**
 * Create an array of search paths for coding standard rulesets
 * based on the resource path and workspace root.
 * @param {string} resourcePath The path to the resource file.
 * @param {string} root The root directory of the workspace.
 * @returns {string[]} An array of search paths for the coding standard rulesets.
 */
const createSearchPaths = (resourcePath: string, root: string): string[] => {
  const searchPaths: string[] = [];
  // Get the relative path from the workspace root to the
  // directory containing the resource document.
  const localPath = path.relative(root, path.dirname(resourcePath));
  // Split the local path into its individual directories.
  const paths = localPath ? localPath.split(path.sep) : [];

  // Search from the document's directory up to the workspace root.
  for (let i = paths.length; i > 0; i--) {
    searchPaths.push(path.join(root, ...paths));
    paths.pop();
  }
  searchPaths.push(root);
  return searchPaths;
};

/**
 * Create an array of ruleset file paths to check.
 * @param {string[]} searchPaths The array of search paths to look for the rulesets.
 * @param {string[]} allowedRulesets The array of allowed ruleset filenames.
 * @returns {string[]} An array of file paths to check for the coding standard rulesets.
 */
const createFilesToCheck = (
  searchPaths: string[],
  allowedRulesets: string[],
): string[] => {
  const files: string[] = [];

  for (const searchPath of searchPaths) {
    for (const ruleset of allowedRulesets) {
      files.push(path.join(searchPath, ruleset));
    }
  }
  return files;
};

/**
 * Search for a coding standard ruleset in the specified search paths.
 * @param {string[]} candidateFiles The array of candidate ruleset file paths to check.
 * @param {Map<string, string[]>} errors The map to record errors encountered during the search.
 * The `key` is the error code and the `value` is an array of paths where the error occurred.
 * @returns {Promise<string | undefined>} The resolved ruleset path if found, otherwise undefined.
 */
const findRuleset = async (
  candidateFiles: string[],
  errors: Map<string, string[]>,
): Promise<string | undefined> => {
  // Iterate through the candidate files to find a valid ruleset file.
  for (const candidate of candidateFiles) {
    // Attempt to access the candidate ruleset file to check if it exists
    // and is readable, and return it if found.
    try {
      await fs.access(candidate, fs.constants.R_OK);

      // If the candidate is not a file, record it as an error and continue.
      if (!(await isFile(candidate))) {
        const paths = errors.get('NOT_A_FILE') ?? [];
        paths.push(candidate);
        errors.set('NOT_A_FILE', paths);
        continue;
      }

      return candidate;
    } catch (err) {
      // If accessing the file fails (eg. doesn't exist or is not readable),
      // record the error for later reporting.

      const error: ConsoleError = err as ConsoleError;
      const errorCode = error.code ?? 'UNKNOWN';
      const errorPath = error.path ?? candidate;

      // Add the current error path to the list of paths for this error code.
      const paths = errors.get(errorCode) ?? [];
      paths.push(errorPath);
      // Record the error.
      errors.set(errorCode, paths);
    }
  }

  // Return undefined as no valid ruleset was found.
  return undefined;
};

/**
 * Log any skipped ruleset candidates that had errors other than non-existent files.
 * @param {Map<string, string[]>} errors The map of errors encountered during the ruleset search.
 */
const logSkippedRulesetCandidates = (errors: Map<string, string[]>) => {
  for (const [code, paths] of errors) {
    // Only log errors that are not due to non-existent files (ENOENT).
    if (code !== 'ENOENT') {
      logger.warn(
        `Skipped ruleset candidates (${code}):\n${paths.map((file) => `  - "${file}"`).join('\n')}`,
      );
    }
  }
};

/**
 * Logs failures and errors to find a valid ruleset.
 * @param {string} configured The configured coding standard that was used as a fallback.
 * @param {Map<string, string[]>} errors The map of errors encountered during the search.
 * The `key` is the error code and the `value` is an array of paths where the error occurred.
 */
const logSearchFailure = (
  configured: string,
  errors: Map<string, string[]>,
): void => {
  let warning = 'Failed to automatically find a standard ruleset.\n';

  warning += configured
    ? `Using the "phpsab.standard" setting instead: "${configured}"`
    : 'Using a ruleset that PHPCS itself found automatically or the default standard instead (the "phpsab.standard" setting is not set).';

  logger.warn(warning);

  let message = 'Errors encountered while searching for rulesets:\n';

  // Iterate through the recorded auto search errors and append them to the message.
  for (const [code, paths] of errors) {
    const description = getErrorCodeDescription(code);

    // Append the error code and its description to the message.
    message += `${code}: ${description}\n`;

    // Append each associated error path.
    for (const errorPath of paths) {
      message += `  - "${errorPath}"\n`;
    }
  }

  logger.debug(message);
  window.showWarningMessage(warning);
};

/**
 * Validates that a coding standard contains only safe characters and only legitimate formats.
 *
 * Supports any legitimate standard format while blocking injection attacks:
 * - Standard names (`PSR1`, `PSR12`, `MyCustomStandard`, etc.)
 * - XML ruleset files (`./phpcs.xml`, `/path/to/ruleset.xml`)
 * - Directory paths to standards (`/path/to/MyStandard`)
 * @see https://github.com/PHPCSStandards/PHP_CodeSniffer/wiki/Usage#specifying-a-coding-standard
 *
 * @param {string} standard The coding standard to validate
 * @returns {boolean} `true` if the coding standard is valid, `false` otherwise
 */
const isStandardValid = (standard: string): boolean => {
  // Consider an empty string as valid (allows for phpcs default to be used).
  if (standard === '') return true;

  // Split the comma-separated standard string into individual entries,
  // validate each one, and return true only if all entries are valid.
  return standard.split(',').every((entry) => {
    // Standard is a simple standard name (e.g. PSR12, PEAR, WordPress),
    // OR an XML ruleset file path.
    if (isStandardName(entry) || isPathValid(entry, 'xml|xml.dist')) {
      return true;
    }

    // Standard is a directory path to a standard.

    // Remove any trailing slashes from the path to get a clean directory path.
    const cleanPath = entry.replace(/[\\/]+$/, '');

    // Check if the path is a valid directory path to a standard AND
    // if the last part of the path is a standard name.
    return (
      isPathValid(entry, '', true) && isStandardName(path.basename(cleanPath))
    );
  });
};

/**
 * Determines if a standard string is a simple standard name
 * @param {string} standard The coding standard string
 * @returns {boolean} `true` if the standard is a simple name, `false` otherwise
 */
const isStandardName = (standard: string): boolean => {
  // Standard name can only contain alphanumeric characters, underscores, and hyphens.
  return /^[a-zA-Z0-9_-]+$/.test(standard);
};

/**
 * Determines if a standard string consists entirely of simple standard names.
 * Supports comma-separated lists of standard names (e.g., "PSR12,WordPress").
 * @param {string} standard The coding standard string
 * @returns {boolean} `true` if every standard in the list is a simple name, `false` otherwise
 */
const isAllStandardNames = (standard: string): boolean => {
  if (standard === '') return false;
  return standard.split(',').every(isStandardName);
};
