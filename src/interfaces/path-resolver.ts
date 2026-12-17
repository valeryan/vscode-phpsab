import type { Disposable, TextDocument } from 'vscode';
import type { ResourceSettings } from './settings';

/**
 * Shared, cached resolution of coding standards for documents.
 */
export interface StandardsPathCache extends Disposable {
  /**
   * Resolves the standards path resolver and adds the result to the cache.
   * @param {TextDocument} document The text document for which to resolve the standards path.
   * @param {ResourceSettings} config The resource settings.
   * @returns {Promise<string>} A {@link PathResolver} that resolves to the absolute path of the standards path.
   */
  resolve(document: TextDocument, config: ResourceSettings): Promise<string>;
}

/**
 * A path resolver.
 */
export interface PathResolver {
  /**
   * Resolves the path.
   * @returns {Promise<string>} A promise that resolves to the absolute path.
   */
  resolve: () => Promise<string>;
}

/**
 * Path resolver options.
 */
export interface PathResolverOptions {
  /**
   * The root directory of the workspace. Can be null if not applicable.
   */
  workspaceRoot: string | null;

  /**
   * The path to the composer.json file.
   */
  composerJsonPath: string;
}
