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
