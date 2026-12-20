import assert from 'node:assert';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sinon from 'sinon';
import { constructCommandString, parseArgs } from '../../utils/helpers';

suite('Command quoting', () => {
  let platformStub: sinon.SinonStub | undefined;

  teardown(() => {
    platformStub?.restore();
    platformStub = undefined;
  });

  test('escapes single quotes in *nix arguments and command', () => {
    platformStub = sinon.stub(process, 'platform').value('linux');

    assert.deepStrictEqual(
      parseArgs(["--stdin-path=/repo/x'$(touch pwned)'.php"]),
      [`'--stdin-path=/repo/x'\\''$(touch pwned)'\\''.php'`],
    );
    assert.strictEqual(
      constructCommandString("/path/it's/phpcs", []),
      `'/path/it'\\''s/phpcs' `,
    );
  });

  test('escapes Windows percent signs and cmd special characters', () => {
    platformStub = sinon.stub(process, 'platform').value('win32');

    assert.deepStrictEqual(parseArgs(['C:\\a b\\%USERNAME%.php', 'dir\\']), [
      '^"C:\\a^ b\\^%USERNAME^%.php^"',
      '^"dir\\\\^"',
    ]);
  });
});

suite('Command quoting - real shell', () => {
  let root: string;

  setup(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'phpsab-quoting-'));
  });

  teardown(() => {
    fs.rmSync(root, { recursive: true, force: true });
  });

  test('passes paths and shell metacharacters through unchanged', () => {
    const fixture = path.join(root, 'capture.js');
    fs.writeFileSync(
      fixture,
      'process.stdout.write(JSON.stringify(process.argv.slice(2)))',
    );

    // The executable path includes characters that are special to the shell,
    // because the path can contain the workspace folder names.
    const win = process.platform === 'win32';
    const directory = path.join(
      root,
      win ? '%USERNAME% & dir' : `it's $(touch injection-marker) dir`,
    );
    fs.mkdirSync(directory);
    const executable = path.join(directory, win ? 'tool.bat' : 'tool');
    fs.writeFileSync(
      executable,
      win
        ? `@echo off\r\n"${process.execPath}" "${fixture}" %*\r\n`
        : `#!/bin/sh\nexec "${process.execPath}" "${fixture}" "$@"\n`,
      { mode: 0o755 },
    );

    // Double quotes can't be in Windows file paths, so they're only tested on *nix.
    const args = [
      "--stdin-path=/repo/x'$(touch injection-marker)'.php",
      '--standard=/a b/`touch injection-marker`/%USERNAME%/ruleset.xml',
      win ? '--ignore=a&b|c<d>e;f' : '--ignore=a&b|c<d>e;f"g',
      "it's",
      win ? 'trailing\\' : 'a\\b',
      '-',
    ];

    const command = constructCommandString(executable, parseArgs(args));
    const result = spawnSync(command, {
      cwd: root,
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      encoding: 'utf8',
      shell: true,
    });

    assert.strictEqual(result.status, 0, result.stderr);
    assert.deepStrictEqual(JSON.parse(result.stdout), args);
    assert.strictEqual(
      fs.existsSync(path.join(root, 'injection-marker')),
      false,
    );
  });
});
