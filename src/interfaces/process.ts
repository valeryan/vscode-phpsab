import { ConsoleError } from './console-error';

// Everything needed to run a tool (e.g. PHPCBF) once.
export interface ProcessRequest {
  // The path to the executable.
  executablePath: string;
  // The raw (unquoted) arguments to pass to the executable.
  args: string[];
  // The input passed to the process via stdin, e.g. the file contents.
  input: string;
  // The working directory of the process.
  cwd?: string;
  // The environment of the process.
  env?: Readonly<NodeJS.ProcessEnv>;
}

// The raw result of a process run, before anyone made sense of it.
export interface ProcessResult {
  // The exit code of the process, or `null` if it did not exit normally.
  exitCode: number | null;
  // Everything the process wrote to stdout.
  stdout: string;
  // Everything the process wrote to stderr.
  stderr: string;
  // The spawn error (incl. the Windows ENOENT detection), or `null` if none.
  nodeError: ConsoleError | null;
}
