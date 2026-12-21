import { omit } from 'lodash';
import { Uri, WorkspaceConfiguration, window, workspace } from 'vscode';
import { ToolExecutable, toolNames } from '../interfaces/common';
import {
  ResourceSettings,
  Settings,
  SnifferMode,
} from '../interfaces/settings';
import {
  resolveExecutablePath,
  resolvePhpExecutablePath,
} from '../resolvers/executable-path-resolver';
import { createEnv, executableExists } from '../resolvers/path-resolver-utils';
import { getExtensionInfo } from '../utils/helpers';
import { checkCompatibility } from './compatibility';
import { logger } from './logger';

/**
 * Check if the editor is in single file mode.
 * @returns {boolean} `true` if no workspace folders are open
 */
export const isSingleFileMode = (): boolean => {
  return !workspace.workspaceFolders;
};

/**
 * Attempt to find the root path for a workspace or resource
 * @param {Uri} resource The workspace resource URI
 * @returns {string} The resolved root path for the given resource,
 * or an empty string if none is found.
 */
const resolveRootPath = (resource: Uri): string => {
  // Try to get a valid folder from resource
  let folder = workspace.getWorkspaceFolder(resource);

  // One last safety check
  return folder ? folder.uri.fsPath : '';
};

/**
 * Validate the PHPCS and PHPCBF executables, ensuring that they exist
 * at the specified paths and disabling sniffer or fixer if necessary.
 * @param {ResourceSettings} settings The resource-specific settings to validate.
 * @param {string} resource The resource (workspace folder or single file) for which the settings are being validated.
 * @returns {Promise<ResourceSettings>} The validated resource settings.
 */
const validate = async (
  settings: ResourceSettings,
  resource: string,
): Promise<ResourceSettings> => {
  const disabledTools: ToolExecutable[] = [];

  if (
    settings.snifferEnable &&
    !(await executableExists(settings.executablePathCS))
  ) {
    settings.snifferEnable = false;
    disabledTools.push('phpcs');
  }
  if (
    settings.fixerEnable &&
    !(await executableExists(settings.executablePathCBF))
  ) {
    settings.fixerEnable = false;
    disabledTools.push('phpcbf');
  }

  if (disabledTools.length > 0) {
    // Map disabled toolnames to their service names, ie. 'phpcs' -> 'Sniffer', 'phpcbf' -> 'Fixer'
    const toolNamesList = disabledTools.map((tool) => {
      const name = toolNames[tool] ?? tool;
      return name.charAt(0).toUpperCase() + name.slice(1);
    });

    let msg = `The ${disabledTools.join(' and ')} `;
    msg += disabledTools.length > 1 ? 'executables were' : 'executable was';
    msg += ` not found for the "${resource}" workspace. ${toolNamesList.join(' and ')} will be disabled for this workspace.`;

    logger.warn(msg);
    window.showWarningMessage(msg, 'OK');
  }

  return settings;
};

/**
 * Load and validate the extension settings.
 * @returns {Promise<Settings>} The loaded and validated settings.
 */
export const loadSettings = async (): Promise<Settings> => {
  const resourcesSettings: Array<ResourceSettings> = [];

  const globalConfig = workspace.getConfiguration('phpsab', null);
  const PHPconfig = workspace.getConfiguration('php', null);

  // Handle case where no workspace folders exist (single file mode).
  if (isSingleFileMode()) {
    const { displayName } = getExtensionInfo();

    const warningMsg = `No workspace folder open. ${displayName} will run with limited functionality. Please open a folder or workspace.`;

    logger.warn(warningMsg);
    window.showWarningMessage(warningMsg, 'OK');

    let settings = await getSettings(globalConfig);
    settings = await validate(settings, 'Single File Mode');

    resourcesSettings.push(settings);
  } else {
    // Handle per Workspace settings

    // We know workspaceFolders is not null from the isSingleFileMode check above,
    // so we can assert it with the non-null assertion operator `!`.
    // https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#non-null-assertion-operator-postfix-
    const workspaceFolders = workspace.workspaceFolders!;

    for (let index = 0; index < workspaceFolders.length; index++) {
      const resource = workspaceFolders[index].uri;
      const config = workspace.getConfiguration('phpsab', resource);
      const rootPath = resolveRootPath(resource);

      let settings = await getSettings(config, rootPath);

      settings = await validate(settings, workspaceFolders[index].name);

      resourcesSettings.push(settings);
    }
  }

  // Resolve PHP executable path before updating settings.
  const phpExecutablePath = await resolvePhpExecutablePath(
    globalConfig,
    PHPconfig,
  );

  // Update settings from config
  const settings: Settings = {
    resources: resourcesSettings,
    snifferMode: globalConfig.get<SnifferMode>('snifferMode', 'onSave'),
    snifferShowSources: globalConfig.get<boolean>('snifferShowSources', false),
    snifferShowFixabilityIcons: globalConfig.get<boolean>(
      'snifferShowFixabilityIcons',
      true,
    ),
    snifferTypeDelay: globalConfig.get<number>('snifferTypeDelay', 250),
    debug: globalConfig.get<boolean>('debug', false),
    phpExecutablePath,
    environment: createEnv(phpExecutablePath),
  };

  await checkCompatibility(settings);

  logger.setDebugMode(settings.debug);

  // Log the configuration without the environment property for debugging purposes.
  const configuration = omit(settings, 'environment');
  logger.debug('CONFIGURATION', configuration);

  return settings;
};

/**
 * Get settings from the workspace configuration.
 * @param {WorkspaceConfiguration} config The workspace configuration to retrieve settings from.
 * @param {string | null} rootPath The root path of the workspace or `null` if in single file mode.
 * @returns {Promise<ResourceSettings>} The resource settings for the workspace.
 */
const getSettings = async (
  config: WorkspaceConfiguration,
  rootPath: string | null = null,
): Promise<ResourceSettings> => {
  let settings: ResourceSettings = {
    fixerEnable: config.get<boolean>('fixerEnable', true),
    fixerArguments: config.get<string[]>('fixerArguments', []),
    workspaceRoot: rootPath,
    executablePathCBF: config.get<string>('executablePathCBF', ''),
    executablePathCS: config.get<string>('executablePathCS', ''),
    composerJsonPath: config.get<string>('composerJsonPath', 'composer.json'),
    standard: config.get<string | null>('standard', ''),
    autoRulesetSearch: config.get<boolean>('autoRulesetSearch', true),
    allowedAutoRulesets: config.get<string[]>('allowedAutoRulesets', [
      '.phpcs.xml',
      'phpcs.xml',
      'phpcs.dist.xml',
      'ruleset.xml',
    ]),
    snifferEnable: config.get<boolean>('snifferEnable', true),
    snifferArguments: config.get<string[]>('snifferArguments', []),
    excludeGlobs: config.get<string[]>('excludeGlobs', [
      '**/vendor/**',
      '**/node_modules/**',
    ]),
  };

  settings = await resolveExecutablePath(settings, 'phpcbf');
  settings = await resolveExecutablePath(settings, 'phpcs');

  return settings;
};
