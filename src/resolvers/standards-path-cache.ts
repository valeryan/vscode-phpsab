import path from 'node:path';
import { Disposable, TextDocument, Uri, workspace } from 'vscode';
import { StandardsPathCache } from '../interfaces/path-resolver';
import { ResourceSettings, SettingsManager } from '../interfaces/settings';
import { createStandardsPathResolver } from './standards-path-resolver';

/**
 * Creates a standards path cache that caches resolved standards paths
 * for documents and shares them between sniffer and fixer.
 * @param {SettingsManager} settingsManager The settings manager.
 * @returns {StandardsPathCache} A {@link StandardsPathCache} instance that manages cached standards path resolutions.
 */
export const createStandardsPathCache = (
  settingsManager: SettingsManager,
): StandardsPathCache => {
  // Map of resource settings to their corresponding cache of resolved standards paths.
  const cache = new Map<ResourceSettings, Map<string, Promise<string>>>();

  // An event handler function to clear the cache of resolved standards paths.
  const clearCache = (): void => cache.clear();

  // Create a file system watcher to monitor external changes in the workspace.
  const watcher = workspace.createFileSystemWatcher('**/*');

  // Handle changes to ruleset files and clear the cache if necessary.
  const handleRulesetFileChange = (uri: Uri) => {
    const fileName = path.basename(uri.fsPath).toLowerCase();
    const isAllowedAutoRuleset: boolean =
      settingsManager.current.resources.some((settings) =>
        settings.allowedAutoRulesets.some(
          (allowed) => path.basename(allowed).toLowerCase() === fileName,
        ),
      );

    // Only clear the cache if the changed file is an allowed auto ruleset.
    if (isAllowedAutoRuleset) {
      clearCache();
    }
  };

  // Create an array of disposables to manage cleanup of event listeners.
  // The event listeners that should trigger cache clearing include:
  // files changed externally (including allowed auto rulesets), settings changes,
  // workspace folder changes, and file changes by VS Code user actions (create, delete, rename).
  const disposables: Disposable[] = [
    watcher,
    watcher.onDidCreate(clearCache),
    watcher.onDidDelete(clearCache),
    watcher.onDidChange(handleRulesetFileChange),
    settingsManager.onDidChange(clearCache),
    workspace.onDidChangeWorkspaceFolders(clearCache),
    workspace.onDidCreateFiles(clearCache),
    workspace.onDidDeleteFiles(clearCache),
    workspace.onDidRenameFiles(clearCache),
  ];

  const resolve = (
    document: TextDocument,
    config: ResourceSettings,
  ): Promise<string> => {
    const folder = workspace.getWorkspaceFolder(document.uri);

    // If auto ruleset search is disabled or there is no workspace folder,
    // use the default resolver.
    if (!config.autoRulesetSearch || !folder) {
      return createStandardsPathResolver(document, config).resolve();
    }

    let resourceCache = cache.get(config);
    // If there's no cache for this configuration, create a new one.
    if (!resourceCache) {
      resourceCache = new Map();
      cache.set(config, resourceCache);
    }

    // Generate a unique key for the cache based on the workspace folder
    // and the directory of the document.
    const key = JSON.stringify([
      folder.uri.toString(),
      path.dirname(document.uri.fsPath),
    ]);

    // Check if there is an existing cached resolver for this key, and return it if found.
    const existing = resourceCache.get(key);
    if (existing) {
      return existing;
    }

    // Create a new standards path resolver and cache it as a pending promise,
    // so both sniffer and fixer requests share the same filesystem search.
    const pending = createStandardsPathResolver(document, config).resolve();
    resourceCache.set(key, pending);

    // If the promise rejects, remove it from the cache to prevent stale entries.
    void pending.catch(() => {
      if (resourceCache.get(key) === pending) {
        resourceCache.delete(key);
      }
    });

    // Return the pending promise, which will resolve to the standards path resolver.
    return pending;
  };

  return {
    resolve,
    dispose: () => {
      clearCache();
      // Release all filesystem and settings listeners owned by this cache.
      disposables.forEach((disposable) => disposable.dispose());
    },
  };
};
