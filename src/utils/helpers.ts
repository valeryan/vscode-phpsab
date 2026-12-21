import { minimatch } from 'minimatch';
import os from 'node:os';
import path from 'node:path';
import { ExtensionContext, extensions, TextDocument, window } from 'vscode';
import type {
  PHPCSAdditionalArgumentKey,
  PHPCSInternalArgumentKey,
} from '../interfaces/arguments';
import {
  PHPCSArgumentValidation,
  validAdditionalArguments,
  validAdditionalFlagArguments,
  validAdditionalValueArguments,
  validInternalArguments,
} from '../interfaces/arguments';
import { ToolType } from '../interfaces/common';
import { ExtensionInfo } from '../interfaces/extensionInfo';
import { ResourceSettings } from '../interfaces/settings';
import { isPathValid, isWin } from '../resolvers/path-resolver-utils';
import { logger } from '../services/logger';

// Set of allowed additional flag argument keys for quick lookup.
const allowedAdditionalFlagKeys: Set<string> = new Set(
  validAdditionalFlagArguments,
);
// Set of allowed additional value argument keys for quick lookup.
const allowedAdditionalValueKeys: Set<string> = new Set(
  validAdditionalValueArguments,
);
// Set of internal argument keys for quick lookup.
const internalArgumentKeys: Set<string> = new Set(validInternalArguments);
// Set of valid additional argument keys for quick lookup.
const additionalArgumentKeys: Set<string> = new Set(validAdditionalArguments);

const extensionInfo: ExtensionInfo = {
  id: '',
  displayName: '',
  version: '',
};

/**
 * Set the extension information based on the VS Code context.
 * @param {ExtensionContext} context The extension context provided by VS Code.
 */
export const setExtensionInfo = (context: ExtensionContext) => {
  // Get extension unique identifier from context
  const id = context.extension.id;
  const packageJSON = extensions.getExtension(id)?.packageJSON;

  extensionInfo.id = id;
  extensionInfo.displayName = String(packageJSON?.displayName ?? id);
  extensionInfo.version = String(packageJSON?.version ?? 'unknown');
};

/**
 * Get the extension information.
 * @returns {ExtensionInfo} The current extension information.
 */
export const getExtensionInfo = (): ExtensionInfo => {
  return extensionInfo;
};

/**
 * Build the arguments needed to execute sniffer or fixer.
 * @param {string} filePath The file path to be linted or fixed. (Note: The path is obtained via vscode's API, so it's already normalized.)
 * @param {string} standard The coding standard to use.
 * @param {string[]} additionalArguments Any additional arguments to pass to the executable.
 * @param {ToolType} toolType The type of tool being executed (e.g., 'sniffer', 'fixer').
 * @returns {string[]} The array of arguments to pass to the sniffer or fixer executable.
 */
export const getArgs = (
  filePath: string,
  standard: string,
  additionalArguments: string[],
  toolType: ToolType,
): string[] => {
  let args: string[] = [];

  // If sniffer, we need to add the JSON report argument.
  if (toolType === 'sniffer') {
    args.push('--report=json');
  }

  // Quiet output - no errors or warnings.
  args.push('-q');

  // If a standard is set, add it to the args.
  if (standard !== '') {
    args.push(`--standard=${standard}`);
  }

  // Add the file path argument for stdin path resolution.
  args.push(`--stdin-path=${filePath}`);

  // Validate additional arguments.
  const validatedAdditionalArguments =
    validateAdditionalArguments(additionalArguments);

  // Append any additional arguments.
  args = args.concat(validatedAdditionalArguments);

  // Indicate we will be passing the file contents via stdin.
  // This must be the last argument.
  args.push('-');

  return args;
};

/**
 * Validate and filter the additional arguments, ensuring they don't contain any malicious code.
 * @param {string[]} additionalArguments Array of additional arguments
 * @returns {string[]} Array of valid additional arguments, otherwise an empty array.
 */
const validateAdditionalArguments = (
  additionalArguments: string[],
): string[] => {
  // If no additional arguments are provided, return an empty array early (no need to continue).
  if (additionalArguments.length === 0) {
    return [];
  }

  // Set a variable with a default false value so we can keep track if there
  // were any invalid arguments. As soon as we encounter an invalid argument,
  // this variable will be set to true, and will not be reset back to false.
  let hasInvalidArguments: boolean = false;
  const argErrors: string[] = [];

  // Set a default warning message in case we need it later.
  let txt =
    'Some additional arguments were removed due to validation failure or they tried to overwrite internally-added arguments.';
  let warningMsg = txt;
  let logMsg = `${txt}\nThe supplied arguments were: "${additionalArguments.join(', ')}".`;

  // Filter the arguments.
  const filteredArguments = additionalArguments.filter((arg) => {
    // If the argument is an internally added argument, filter it out.
    if (isInternalArgumentKey(getArgumentKey(arg))) {
      // Set the variable to true to indicate that there was at least one invalid argument.
      hasInvalidArguments = true;
      argErrors.push(
        `Argument "${arg}" cannot be overwritten as it is managed internally.`,
      );
      return false;
    }

    // If we get here, the argument is not internally added, so we can continue to validate it.

    // Validate the argument.
    const { isValid, errors } = validateArgument(arg);

    // If there are any errors...
    if (!isValid) {
      // Set the variable to true to indicate that there was at least one invalid argument.
      hasInvalidArguments = true;
    }

    // Collect any errors for logging later.
    argErrors.push(...errors);

    // Then return it to the filtered array depending on it's validity.
    return isValid;
  });

  // If array is not empty (after filtering)...
  if (filteredArguments.length > 0) {
    // If any arguments were invalid, set some messages.
    if (hasInvalidArguments) {
      txt = '\nRunning with the filtered arguments';
      logMsg += `${txt}: "${filteredArguments.join(', ')}".`;
    }
  }
  // If the filtered arguments array is empty, it means all arguments were invalid.
  else {
    txt = `\nRunning without additional arguments`;
    logMsg += `${txt}.`;
  }

  logMsg +=
    argErrors.length > 0 ? `\nErrors:\n- ${argErrors.join('\n- ')}` : '';

  warningMsg += `${txt}, for more details please see the Output channel.`;

  // If any arguments were invalid...
  if (hasInvalidArguments) {
    // Log the warning messages and inform the user.
    logger.warn(logMsg);
    // Show a warning message to the user, and offer to open the output channel.
    window
      .showWarningMessage(warningMsg, 'OK', 'Open Output Channel')
      .then((selection) => {
        // If user chose to open output channel, then show it.
        if (selection === 'Open Output Channel') {
          logger.showChannel();
        }
      });
  }

  // Return the filtered array or an empty array.
  return filteredArguments;
};

/**
 * Quotes a command line argument based on the OS, so it reaches the shell as a single literal value.
 * Wraps the argument in the appropriate quotes for the OS;
 * Windows uses double quotes and *nix uses single quotes.
 *
 * - *nix: a single quote cannot be escaped inside single quotes, so each one is written as
 * `'\''` (close the quote, add an escaped quote, reopen the quote).
 * - Windows: `cmd.exe` expands `%VAR%` even inside double quotes, and there is no way to escape it
 * there. So the quotes are escaped as well as every `cmd.exe` special character, with a caret
 * (`^`), so that `cmd.exe` never treats any of the value as syntax. The `^` characters are removed
 * by `cmd.exe`, leaving the quoted value for the program to receive.
 *
 * @see https://ss64.com/nt/syntax-esc.html#quotes for Windows quoting rules
 * @see https://ss64.com/bash/syntax-quoting.html for *nix quoting rules
 *
 * @param {string} arg The argument to quote.
 * @returns {string} The quoted argument.
 */
const quoteArg = (arg: string): string => {
  if (!isWin()) {
    return `'${arg.replace(/'/g, `'\\''`)}'`;
  }

  // Double any backslashes at the end of the value, so they don't escape the closing quote.
  const value = arg.replace(/\\+$/, (backslashes) => backslashes + backslashes);

  return `"${value}"`.replace(/([()\][%!^"`<>&|;, \t*?])/g, '^$1');
};

/**
 * Parse command line arguments.
 * @param {string[]} args The command line arguments to parse.
 * @returns {string[]} The parsed arguments.
 */
export const parseArgs = (args: string[]): string[] => {
  // Wrap each argument in OS-appropriate quotes to preserve
  // spaces in paths and prevent command injection.
  return args.map(quoteArg);
};

/**
 * Validates a PHPCS argument against the whitelist
 * @param {string} arg The argument to validate
 * @returns {PHPCSArgumentValidation} The validation result
 */
const validateArgument = (arg: string): PHPCSArgumentValidation => {
  const errors: string[] = [];

  // Validate that argument starts with a dash
  if (!arg.startsWith('-')) {
    return { isValid: false, errors: [`Invalid argument: "${arg}"`] };
  }

  // Handle key-value arguments
  if (arg.includes('=')) {
    return validateKeyValueArgument(arg, errors);
  }

  // If a value-taking argument was passed without a value (e.g., "--severity")
  if (allowedAdditionalValueKeys.has(arg)) {
    return {
      isValid: false,
      errors: [`Argument "${arg}" requires a value (e.g., "${arg}=<value>").`],
    };
  }

  // Handle flag arguments (no value) and only allow known additional flags.
  if (!allowedAdditionalFlagKeys.has(arg)) {
    errors.push(`Invalid flag argument: "${arg}"`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Validates key-value arguments (e.g., --severity=5)
 * @param {string} arg The argument to validate
 * @param {string[]} errors The array to collect error messages
 * @returns {PHPCSArgumentValidation} The validation result
 */
const validateKeyValueArgument = (
  arg: string,
  errors: string[],
): PHPCSArgumentValidation => {
  // Split an argument like `--ignore=foo/**` into its name and value.
  // A value may be empty for malformed input, in which case it should be treated as invalid.
  const separatorIndex = arg.indexOf('=');
  const keyRaw = separatorIndex === -1 ? arg : arg.slice(0, separatorIndex);
  const value = separatorIndex === -1 ? '' : arg.slice(separatorIndex + 1);

  // If a flag argument was passed with a value (e.g., "--ignore-annotations=true")
  if (allowedAdditionalFlagKeys.has(keyRaw)) {
    return {
      isValid: false,
      errors: [
        `Flag argument "${keyRaw}" does not accept a value. Use "${keyRaw}" without '=${value}'.`,
      ],
    };
  }

  // If the key is NOT in the allowed additional argument keys map,
  // then return an invalid result immediately.
  if (!isAdditionalArgumentKey(keyRaw)) {
    return { isValid: false, errors: [`Invalid argument: "${arg}"`] };
  }

  // Check for an empty value (e.g. "--severity=")
  if (value === '') {
    return {
      isValid: false,
      errors: [`Argument "${keyRaw}" requires a non-empty value.`],
    };
  }

  // The key is now narrowed to the correct typing and is
  // guaranteed to be an allowed additional argument key.
  const key = keyRaw;

  // Validate specific argument values
  switch (key) {
    case '--filter':
      // Filter is either 'GitStaged', 'GitModified', or a path to a custom filter class.

      // Validate the filter value.
      if (!validateFilterValue(value)) {
        errors.push(
          `Invalid --filter argument value: "${value}". This must be either 'GitStaged', 'GitModified', or a valid path to a custom filter class.`,
        );
      }
      break;

    case '--ignore':
      // Ignore is a comma-separated list of glob patterns.

      // Validate the ignore value.
      if (!validateIgnoreValue(value)) {
        errors.push(
          `Invalid --ignore argument value: "${value}". The comma-separated list of glob patterns can only contain standard path characters, spaces, and wildcards.`,
        );
      }
      break;

    case '--severity':
    case '--error-severity':
    case '--warning-severity':
      // Validate severity levels, which are numeric 0-10

      // Validate the severity value.
      if (!/^(0|[1-9]|10)$/.test(value)) {
        errors.push(
          `Invalid ${key} argument value: "${value}". This must be 0-10.`,
        );
      }
      break;

    case '--exclude':
      // Exclude is a comma-separated list of sniffs (Standard.Category.Sniff).

      // Validate the exclude value.
      if (!validateExcludeValue(value)) {
        errors.push(
          `Invalid --exclude argument value: "${value}". This must be a comma-separated list of sniffs in the form of "Standard.Category.Sniff", containing only alphanumeric characters, underscores and dots.`,
        );
      }
      break;

    default:
      errors.push(`Invalid ${key} argument value: "${value}"`);
  }

  return {
    isValid: errors.length === 0,
    errors,
  };
};

/**
 * Validates `--filter` argument values.
 * @param {string} value The value to validate.
 * @returns {boolean} Whether the value is valid.
 */
const validateFilterValue = (value: string): boolean => {
  // Check for the special values 'GitStaged' and 'GitModified' first.
  if (value === 'GitStaged' || value === 'GitModified') {
    return true;
  }

  // Check if the value is a valid PHP file path.
  return isPathValid(value, 'php');
};

/**
 * Validates `--ignore` argument values.
 * @param {string} value The value to validate.
 * @returns {boolean} Whether the value is valid.
 */
const validateIgnoreValue = (value: string): boolean => {
  // Split the value into individual glob patterns to validate each one.
  const patterns = value
    .split(',')
    .map((pattern) => pattern.trim())
    .filter(Boolean);

  // Regex to validate each glob pattern. They must only contain
  // standard path characters, spaces, and wildcards.
  const globRegex = /^[a-zA-Z0-9.*/_\\:?\[\]() -]+$/;

  // Check that there are patterns to validate (ensuring the value is not empty) and
  // then validate that each pattern matches the glob regex to catch obvious errors.
  return (
    patterns.length > 0 && patterns.every((pattern) => globRegex.test(pattern))
  );
};

/**
 * Validates `--exclude` argument values.
 * @param {string} value The value to validate.
 * @returns {boolean} Whether the value is valid.
 */
const validateExcludeValue = (value: string): boolean => {
  // Exclude is a comma-separated list of sniffs (Standard.Category.Sniff).

  // Split the value into individual sniffs to validate each one.
  const sniffs = value
    .split(',')
    .map((sniff) => sniff.trim())
    .filter(Boolean);

  // Regex to validate each sniff. They must only contain alphanumeric
  // characters, underscores, and dots. (Hyphens are not allowed.)
  const sniffRegex = /^[a-zA-Z0-9_.]+$/;

  // Check that there are sniffs to validate (ensuring the value is not empty) and
  // then validate that each sniff matches the regex to catch obvious errors.
  return sniffs.length > 0 && sniffs.every((sniff) => sniffRegex.test(sniff));
};

/**
 * Extracts the argument key from a command line key-value argument.
 * @param {string} arg The argument (e.g., "--standard=PSR12" or "-q")
 * @returns {string} The key part (e.g., "--standard" or "-q")
 */
const getArgumentKey = (arg: string): string => {
  // If the argument contains an '=', split and return the key part.
  // Otherwise, return the argument as is.
  return arg.includes('=') ? arg.split('=', 2)[0] : arg;
};

/**
 * Determines whether an argument key is part of the internally-added argument set.
 * @param {string} key The argument key to test.
 * @returns {boolean} `true` when the key is an internal argument key.
 */
const isInternalArgumentKey = (
  key: string,
): key is PHPCSInternalArgumentKey => {
  return internalArgumentKeys.has(key);
};

/**
 * Determines whether an argument key is part of the additional argument set.
 * @param {string} key The argument key to test.
 * @returns {boolean} `true` when the key is an additional argument key.
 */
const isAdditionalArgumentKey = (
  key: string,
): key is PHPCSAdditionalArgumentKey => {
  return additionalArgumentKeys.has(key);
};

/**
 * Constructs a command string from a command and an array of arguments.
 *
 * When using `shell: true` in spawn and spawnSync, Node v24+ deprecates passing args as an array
 * and now emits a warning message. So we need to concatenate the command and args into a single
 * command string instead.
 *
 * @see https://github.com/nodejs/node/pull/57199
 *
 * @param {string} command The command to execute.
 * @param {string[]} args The array of arguments to pass to the command.
 * @returns {string} The constructed command string.
 */
export const constructCommandString = (command: string, args: string[]) => {
  // Wrap command in quotes to handle spaces in paths. The command path can contain
  // workspace folder names, so it must be quoted in the same injection-safe way as the args.
  command = quoteArg(command);

  // Concatenate the command and the arguments together delimited by spaces.
  return `${command} ${args.join(' ')}`;
};

/**
 * Get the operating system-specific end-of-line marker.
 * @returns {string} The operating system-specific end-of-line marker. `\n` on POSIX and `\r\n` on Windows.
 */
export const getEOL = (): string => {
  return os.EOL;
};

/**
 * Determines if a document should be processed.
 *
 * @param {TextDocument} document The document to check.
 * @param {ResourceSettings} resourceConf The resource-specific settings.
 * @param {ToolType} toolType The type of tool being executed (e.g., 'sniffer', 'fixer').
 * @returns {boolean} `true` if the document should be processed, `false` otherwise.
 */
export const shouldProcess = (
  document: TextDocument,
  resourceConf: ResourceSettings,
  toolType: ToolType,
): boolean => {
  let isEnabled = false;
  if (toolType === 'sniffer') {
    isEnabled = resourceConf.snifferEnable;
  } else if (toolType === 'fixer') {
    isEnabled = resourceConf.fixerEnable;
  }

  return (
    // Is it a PHP document?
    document.languageId === 'php' &&
    // Is the document scheme a file?
    document.uri.scheme === 'file' &&
    // Is the tool enabled in settings?
    isEnabled &&
    // Check if file doesn't match any exclude glob patterns
    !matchesExcludePatterns(
      document,
      resourceConf.excludeGlobs,
      resourceConf.workspaceRoot,
    )
  );
};

/**
 * Check if a document matches any of the provided glob patterns.
 * @param {TextDocument} document The document to check.
 * @param {string[]} patterns Array of glob patterns to match against.
 * @param {string | null} workspaceRoot The workspace root path for relative pattern matching.
 * @returns {boolean} `true` if the document matches any pattern, `false` otherwise.
 */
const matchesExcludePatterns = (
  document: TextDocument,
  patterns: string[],
  workspaceRoot: string | null,
): boolean => {
  if (!patterns || patterns.length === 0) {
    return false;
  }

  // Match against both the full absolute path and the workspace-relative path so
  // users can express exclude globs in either form without surprising failures.
  const absolutePath = document.uri.fsPath;
  const relativePath = workspaceRoot
    ? path.relative(workspaceRoot, document.uri.fsPath)
    : null;

  for (const pattern of patterns) {
    if (
      minimatch(absolutePath, pattern, { dot: true }) ||
      (relativePath !== null && minimatch(relativePath, pattern, { dot: true }))
    ) {
      logger.info(
        `Document "${document.fileName}" matches exclude pattern: "${pattern}", and will be ignored.`,
      );
      return true;
    }
  }

  return false;
};
