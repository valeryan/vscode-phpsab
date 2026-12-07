import os from 'node:os';

/**
 * Get the operating system-specific end-of-line marker.
 * Lives in its own file, not in `helpers.ts`, because code that has to work without VS Code uses it.
 *
 * @returns {string} The operating system-specific end-of-line marker. `\n` on POSIX and `\r\n` on Windows.
 */
export const getEOL = (): string => {
  return os.EOL;
};
