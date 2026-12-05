import { ConsoleError } from './console-error';

/** Everything needed to run PHPCBF once for a single file. */
export interface FixerProcessRequest {
  /** The path to the PHPCBF executable. */
  executablePath: string;
  /** The raw (unquoted) arguments to pass to PHPCBF. */
  args: string[];
  /** The file contents, passed to PHPCBF via stdin. */
  input: string;
  /** The working directory of the process. */
  cwd?: string;
  /** The environment of the process. */
  env?: Readonly<NodeJS.ProcessEnv>;
}

/** The raw result of a PHPCBF run, before anyone made sense of it. */
export interface FixerProcessResult {
  /** The exit code of the process, or `null` if it did not exit normally. */
  exitCode: number | null;
  /** Everything the process wrote to stdout. */
  stdout: string;
  /** Everything the process wrote to stderr. */
  stderr: string;
  /** The spawn error (incl. the Windows ENOENT detection), or `null` if none. */
  nodeError: ConsoleError | null;
}

/** What a PHPCBF run means for the extension. */
export type FixerOutcome =
  // PHP wasn't found: show `error` and format nothing.
  | { status: 'phpNotFound'; error: string }
  // No exit code and no error: do nothing.
  | { status: 'noResult' }
  // The run was fine: apply `text` (empty = nothing to apply) and show `message` (may be empty).
  | { status: 'completed'; text: string; message: string }
  // The run failed: show `error`, `extraLoggerMsg` is extra info for the log only.
  | { status: 'failed'; error: string; extraLoggerMsg: string };
