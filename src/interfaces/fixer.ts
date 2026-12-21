// What a PHPCBF run means for the extension.
export type FixerOutcome =
  // PHP wasn't found: show `error` and format nothing.
  | { status: 'phpNotFound'; error: string }
  // No exit code and no error: do nothing.
  | { status: 'noResult' }
  // The run was fine: apply `text` (empty = nothing to apply) and show `message` (may be empty).
  | { status: 'completed'; text: string; message: string }
  // The run failed: show `error`, `extraLoggerMsg` is extra info for the log only.
  | { status: 'failed'; error: string; extraLoggerMsg: string };
