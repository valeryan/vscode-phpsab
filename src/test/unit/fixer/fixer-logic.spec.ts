import assert from 'assert';
import {
  evaluateFixerRun,
  hasValidFixedOutput,
  shouldLogStdout,
} from '../../../fixer/fixer-logic';
import { ConsoleError } from '../../../interfaces/console-error';
import { FixerProcessResult } from '../../../interfaces/fixer';

// Plain unit test: needs no VS Code, no PHP and no phpcbf. The fake results are modelled on what phpcbf 3 prints and returns.

const eol = '\n';
const original = '<?php\necho "a";\n';
const fixed = "<?php\necho 'a';\n";

// phpcbf 3 prints its own errors to stdout, and they always start with a newline.
const errorStdout =
  '\nERROR: Referenced sniff "Foo.Bar" does not exist\n\nRun "phpcbf --help" for usage information\n\n';

/** Runs the logic on a fake phpcbf result. Whatever is left out means "exit code 0, no output, no error". */
const evaluate = (result: Partial<FixerProcessResult>) =>
  evaluateFixerRun(
    { exitCode: 0, stdout: '', stderr: '', nodeError: null, ...result },
    original,
    eol,
  );

/** A Node error as `spawnSync` (or the Windows ENOENT detection) would hand it over. */
const nodeError = (code: string): ConsoleError =>
  Object.assign(new Error(`spawnSync phpcbf ${code}`), {
    code,
    path: 'phpcbf',
    stack: 'STACK',
  });

// What the user sees and what only goes to the log for the two Node errors used below.
const enoentMessage =
  'FIXER NODE ERROR: The path "phpcbf" was not found [ENOENT no such file or directory].\n\n';
const enoentLog =
  'Internal message: spawnSync phpcbf ENOENT.\n\n[Stack trace]: STACK\n';
const timeoutMessage =
  'FIXER NODE ERROR: The fixer process timed out [ETIMEDOUT connection timed out].\n\n';
const timeoutLog =
  'Internal message: spawnSync phpcbf ETIMEDOUT.\n\n[Stack trace]: STACK\n';

suite('Fixer Logic Test Suite', () => {
  suite('shouldLogStdout', () => {
    test('does not log empty stdout', () => {
      assert.strictEqual(shouldLogStdout('', eol), false);
    });

    test('does not log the file contents', () => {
      assert.strictEqual(shouldLogStdout(fixed, eol), false);
    });

    test('logs stdout that starts with ERROR', () => {
      assert.strictEqual(shouldLogStdout('ERROR: No files', eol), true);
    });

    test('logs stdout that starts with a newline', () => {
      assert.strictEqual(shouldLogStdout(errorStdout, '\n'), true);
      assert.strictEqual(shouldLogStdout('\r\nERROR: No files', '\r\n'), true);
    });
  });

  suite('hasValidFixedOutput', () => {
    test('accepts text that differs from the original', () => {
      assert.strictEqual(hasValidFixedOutput(fixed, original, eol), true);
    });

    test('rejects empty stdout', () => {
      assert.strictEqual(hasValidFixedOutput('', original, eol), false);
    });

    test('rejects text that is the same as the original', () => {
      assert.strictEqual(hasValidFixedOutput(original, original, eol), false);
    });

    test('rejects stdout that starts with a newline, as that is an error text', () => {
      assert.strictEqual(
        hasValidFixedOutput(errorStdout, original, '\n'),
        false,
      );
      assert.strictEqual(
        hasValidFixedOutput('\r\nERROR: No files', original, '\r\n'),
        false,
      );
    });
  });

  suite('evaluateFixerRun: PHP not found', () => {
    const phpNotFoundErrors = [
      "'php' is not recognized as an internal or external command,\r\noperable program or batch file.",
      'sh: 1: php: command not found',
    ];

    for (const stderr of phpNotFoundErrors) {
      test(`asks for PHP on the path when stderr is: ${stderr.split('\r\n')[0]}`, () => {
        assert.deepStrictEqual(evaluate({ exitCode: 1, stderr }), {
          status: 'phpNotFound',
          error: `Please add PHP to your system's environment path, or use the extension setting "phpExecutablePath". - PHPCBF error: ${stderr}`,
        });
      });
    }

    test('wins over the exit code, the output and a Node error', () => {
      const outcome = evaluate({
        exitCode: 1,
        stdout: fixed,
        stderr: phpNotFoundErrors[1],
        nodeError: nodeError('ENOENT'),
      });

      assert.strictEqual(outcome.status, 'phpNotFound');
    });

    test('ignores any other stderr', () => {
      const outcome = evaluate({
        exitCode: 1,
        stdout: fixed,
        stderr: 'PHP Deprecated: something unrelated',
      });

      assert.strictEqual(outcome.status, 'completed');
    });
  });

  suite('evaluateFixerRun: no exit code', () => {
    test('does nothing without a Node error', () => {
      assert.deepStrictEqual(evaluate({ exitCode: null }), {
        status: 'noResult',
      });
    });

    test('fails with the Node error', () => {
      assert.deepStrictEqual(
        evaluate({ exitCode: null, nodeError: nodeError('ETIMEDOUT') }),
        {
          status: 'failed',
          error: timeoutMessage,
          extraLoggerMsg: timeoutLog,
        },
      );
    });
  });

  // phpcbf 3: 0 = nothing to fix, 1 = everything fixed. The logic treats both the same and looks at stdout.
  for (const exitCode of [0, 1]) {
    suite(`evaluateFixerRun: exit code ${exitCode}`, () => {
      test('applies fixed code', () => {
        assert.deepStrictEqual(evaluate({ exitCode, stdout: fixed }), {
          status: 'completed',
          text: fixed,
          message: 'All fixable errors were fixed correctly.',
        });
      });

      test('applies fixed code even if there is a Node error', () => {
        const outcome = evaluate({
          exitCode,
          stdout: fixed,
          nodeError: nodeError('ENOENT'),
        });

        assert.strictEqual(outcome.status, 'completed');
      });

      for (const stdout of ['', original]) {
        test(`finds nothing to fix when stdout is ${stdout ? 'the unchanged file' : 'empty'}`, () => {
          assert.deepStrictEqual(evaluate({ exitCode, stdout }), {
            status: 'completed',
            text: '',
            message: 'No fixable errors were found.',
          });
        });
      }

      test('fails with the Node error when there is no fixed code', () => {
        assert.deepStrictEqual(
          evaluate({ exitCode, nodeError: nodeError('ENOENT') }),
          {
            status: 'failed',
            error: enoentMessage,
            extraLoggerMsg: enoentLog,
          },
        );
      });
    });
  }

  // phpcbf 3: 2 = some fixable errors could not be fixed.
  suite('evaluateFixerRun: exit code 2', () => {
    test('applies the partly fixed code', () => {
      assert.deepStrictEqual(evaluate({ exitCode: 2, stdout: fixed }), {
        status: 'completed',
        text: fixed,
        message: 'FIXER failed to fix some of the fixable errors.',
      });
    });

    // Nothing is applied and the user gets no message at all here, that's how the code works today.
    const unusableStdouts: [string, string][] = [
      ['empty', ''],
      ['the unchanged file', original],
      ['an error text', errorStdout],
    ];

    for (const [label, stdout] of unusableStdouts) {
      test(`stays silent when stdout is ${label}`, () => {
        assert.deepStrictEqual(evaluate({ exitCode: 2, stdout }), {
          status: 'completed',
          text: '',
          message: '',
        });
      });
    }

    test('fails with the Node error when there is no fixed code', () => {
      assert.deepStrictEqual(
        evaluate({ exitCode: 2, nodeError: nodeError('ENOENT') }),
        {
          status: 'failed',
          error: enoentMessage,
          extraLoggerMsg: enoentLog,
        },
      );
    });
  });

  suite('evaluateFixerRun: error exit codes', () => {
    const exitCodeMessages: [number, string][] = [
      [3, 'FIXER: A general script execution error occurred.'],
      [16, 'FIXER: Configuration error of the application.'],
      [32, 'FIXER: Configuration error of a Fixer.'],
      [64, 'FIXER: Exception raised within the application.'],
      [255, 'FIXER: A Fatal execution error occurred.'],
      [5, 'FIXER: An unknown error occurred with exit code 5.'],
    ];

    for (const [exitCode, message] of exitCodeMessages) {
      test(`exit code ${exitCode} fails with its message and what phpcbf printed`, () => {
        assert.deepStrictEqual(evaluate({ exitCode, stdout: errorStdout }), {
          status: 'failed',
          error: `${message}\n${errorStdout}\n`,
          extraLoggerMsg: '',
        });
      });
    }

    test('prefers what phpcbf printed over a Node error', () => {
      assert.deepStrictEqual(
        evaluate({
          exitCode: 3,
          stdout: errorStdout,
          nodeError: nodeError('ENOENT'),
        }),
        {
          status: 'failed',
          error: `FIXER: A general script execution error occurred.\n${errorStdout}\n`,
          extraLoggerMsg: '',
        },
      );
    });

    // The two parts of the message are joined without a space or newline, that's how the code works today.
    test('adds the Node error when phpcbf printed nothing', () => {
      assert.deepStrictEqual(
        evaluate({ exitCode: 3, nodeError: nodeError('ENOENT') }),
        {
          status: 'failed',
          error: `FIXER: A general script execution error occurred.${enoentMessage}`,
          extraLoggerMsg: enoentLog,
        },
      );
    });

    // Same here: no space or newline between the two parts.
    test('falls back to a generic fatal error when there is nothing else', () => {
      assert.deepStrictEqual(evaluate({ exitCode: 3 }), {
        status: 'failed',
        error:
          'FIXER: A general script execution error occurred.FATAL: Unknown error occurred.',
        extraLoggerMsg: '',
      });
    });
  });
});
