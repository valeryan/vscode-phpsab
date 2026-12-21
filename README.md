# PHP Sniffer & Beautifier for VS Code

![Current Version](https://img.shields.io/open-vsx/v/ValeryanM/vscode-phpsab?label=version)
![VS Marketplace Installs](https://img.shields.io/badge/VS_Marketplace_Installs-~300k-brightgreen)
![Open VSX Registry Installs](https://img.shields.io/open-vsx/dt/ValeryanM/vscode-phpsab?label=VSX%20Installs)
![GitHub issues](https://img.shields.io/github/issues-raw/valeryan/vscode-phpsab)

This linter plugin for [Visual Studio Code](https://code.visualstudio.com/) provides an interface to [phpcs & phpcbf](https://github.com/PHPCSStandards/PHP_CodeSniffer). It will be used with files that have the “PHP” language mode. This extension is designed to use auto configuration search mechanism to apply rulesets to files within a workspace. This is useful for developers who work with many different projects that have different coding standards.

This extension is available on both [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ValeryanM.vscode-phpsab) and [Open VSX Registry](https://open-vsx.org/extension/ValeryanM/vscode-phpsab).

<details open>
<summary><b>Table of Contents</b></summary>

- [PHPCS Version Support](#phpcs-version-support)
- [Maintenance Status](#maintenance-status)
    - [Active Maintainers](#active-maintainers)
- [Installation](#installation)
- [Usage](#usage)
    - [Format on save](#format-on-save)
- [Multi-Root Workspace Support](#multi-root-workspace-support)
- [Single File Mode Support](#single-file-mode-support)
- [Linter Installation](#linter-installation)
    - [System-wide Installation](#system-wide-installation)
    - [Project-wide Installation](#project-wide-installation)
    - [Plugin Installation](#plugin-installation)
    - [Docker support](#docker-support)
- [Basic Configuration](#basic-configuration)
    - [**phpsab.fixerEnable**](#phpsabfixerenable)
    - [**phpsab.fixerArguments**](#phpsabfixerarguments)
    - [**phpsab.snifferEnable**](#phpsabsnifferenable)
    - [**phpsab.snifferArguments**](#phpsabsnifferarguments)
    - [**phpsab.executablePathCS**](#phpsabexecutablepathcs)
    - [**phpsab.executablePathCBF**](#phpsabexecutablepathcbf)
    - [**phpsab.standard**](#phpsabstandard)
    - [**phpsab.autoRulesetSearch**](#phpsabautorulesetsearch)
    - [**phpsab.allowedAutoRulesets**](#phpsaballowedautorulesets)
    - [**phpsab.snifferMode**](#phpsabsniffermode)
    - [**phpsab.snifferTypeDelay**](#phpsabsniffertypedelay)
    - [**phpsab.snifferShowSources**](#phpsabsniffershowsources)
    - [**phpsab.snifferShowFixabilityIcons**](#phpsabsniffershowfixabilityicons)
- [Advanced Configuration](#advanced-configuration)
    - [**phpsab.composerJsonPath**](#phpsabcomposerjsonpath)
    - [**phpsab.phpExecutablePath**](#phpsabphpexecutablepath)
    - [**phpsab.excludeGlobs**](#phpsabexcludeglobs)
- [Diagnosing common errors](#diagnosing-common-errors)
    - [**phpsab.debug**](#phpsabdebug)
    - [The phpcs report contains invalid json](#the-phpcs-report-contains-invalid-json)
- [Acknowledgements](#acknowledgements)
- [Contributing and Licensing](#contributing-and-licensing)

</details>

## PHPCS Version Support

This extension supports the [latest stable version of PHPCS 3.x](https://github.com/PHPCSStandards/PHP_CodeSniffer/releases/). If you are using an older version of PHPCS, please upgrade to the latest 3.x version.

> **NOTE:** PHPCS 4.x is not currently supported.
>
> As of v0.0.22, the extension will detect if PHPCS/PHPCBF version 4.x is being used and will display a warning message to the user. Some features may not work as expected when using version 4.x. Please consider downgrading to the latest 3.x version.

## Maintenance Status

My focus has shifted away from PHP to .NET development, I'm currently unable to dedicate much time to maintaining this project. However, the extension is fully operational in its current state. If you're interested in contributing as a co-maintainer to address any outstanding issues, please feel free to get in touch with me.

### Active Maintainers

In Sept of 2025 [yCodeTech](https://github.com/yCodeTech) was added as a maintainer.

In June 2023 [jonathanbossenger](https://github.com/jonathanbossenger) reached out to me and offered to help with maintaining the extension. I have added him as a contributor and he will be monitoring new issues and helping me review PRs. I will still be around to help out if needed.

In January 2024 [seebeen](https://github.com/seebeen) signed on to be a maintainer for this project and has been granted contributor status. (Currently Inactive)

## Installation

Visual Studio Code (VS Code) must be installed in order to use this plugin. If VS Code is not installed, please follow [VS Code's instructions](https://code.visualstudio.com/Docs/editor/setup).

## Usage

<kbd>F1</kbd> -> `PHPCBF: Fix this file`

or keyboard shortcut `alt+shift+f` vs code default formatter shortcut

or right mouse context menu `Format Document`.

### Format on save

You can also use this formatter with Format on Save enabled via the setting `editor.formatOnSave`.

Format on save has two modes: `File` and `Modified`, via the setting `editor.formatOnSaveMode`. To enable usage of the modified mode, this extension supports the `Git Modified` filter argument provided by PHPCBF: `--filter=GitModified`. Just add it to the extension's `phpsab.fixerArguments` setting.

## Multi-Root Workspace Support

This extension now fully supports Multi-Root Workspaces. The extension previously used the first root folder in your workspace to configure and run both phpcs and phpcbf. The new system allows each workspace to be configured and run independently with respect to the root folder of the open file being sniffed. This means you can have phpcs functionality in one folder and have it disabled in another within a workspace.

## Single File Mode Support

This extension now supports formatting single files without needing a workspace folder open (single file mode). Both phpcs and phpcbf will work in this mode.

When in single file mode:

- The global user settings are used instead of workspace settings.
- The `phpsab.autoRulesetSearch` setting is ignored, and will essentially act as if it was set to `false` (and just return the value as set in `phpsab.standard`).

A global composer setup is required:

- The `phpsab.executablePathCS` and `phpsab.executablePathCBF` settings **must** be set to the full absolute path of phpcs and phpcbf respectively, *OR* set them to empty strings to allow the extension to automatically find the global composer installation and resolve the paths to the globally installed phpcs/phpcbf.

- If the `phpsab.standard` setting is used for a ruleset file then it **must** be the full absolute path.

## Linter Installation

Before using this plugin, you must ensure that `phpcs` is installed on your system. The preferred method is using [composer](https://getcomposer.org/) for both system-wide and project-wide installations.

Once phpcs is installed, you can proceed to install the vscode-phpsab plugin if it is not yet installed.

> **NOTE:** This plugin can detect whether your project has been set up to use phpcbf via composer and use the project specific `phpcs & phpcbf` over the system-wide installation of `phpcs & phpcbf` automatically. This feature requires that both composer.json and composer.lock file exist in your workspace root or the `phpsab.composerJsonPath` in order to check for the composer dependency. If you wish to bypass this feature you can set the `phpsab.executablePathCS` and `phpsab.executablePathCBF` configuration settings.

> **NOTE:** `phpcbf` is installed along with `phpcs`.

### System-wide Installation

The `phpcs` linter can be installed globally using the Composer Dependency Manager for PHP.

1. Install [composer](https://getcomposer.org/doc/00-intro.md).
2. Require `phpcs` package by typing the following in a terminal:

    ```bash
    composer global require squizlabs/php_codesniffer
    ```

3. You must specifically add the phpcs and phpcbf that you want to used to the global PATH on your system for the extension to auto detect them or set the executablePath for phpcs and phpcbf manually.

### Project-wide Installation

The `phpcs` linter can be installed in your project using the Composer Dependency Manager for PHP.

1. Install [composer](https://getcomposer.org/doc/00-intro.md).
2. Require `phpcs` package by typing the following at the root of your project in a terminal:

    ```bash
    composer require --dev squizlabs/php_codesniffer
    ```

### Plugin Installation

1. Open Visual Studio Code.
2. Press <kbd>Ctrl + P</kbd> on Windows or <kbd>Cmd + P</kbd> on Mac to open the Quick Open dialog.
3. Type `ext install phpsab` to find the extension.
4. Press <kbd>Enter</kbd> or click the cloud icon to install it.
5. Restart Visual Studio Code!

This extension is available on both [VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=ValeryanM.vscode-phpsab) and [Open VSX Registry](https://open-vsx.org/extension/ValeryanM/vscode-phpsab).

### Docker support

If you would like to run phpcs in your docker containers using this extension, a [fork exists](https://github.com/mtbdata711/vscode-phpsab-docker) that will provide you with Docker support.

## Basic Configuration

There are various options that can be configured to control how the plugin operates which can be set
in your user, workspace or folder preferences.

### **phpsab.fixerEnable**

[ *Scope:* Resource | Optional | *Type:* boolean | *Default:* true ]

This setting controls whether `phpcbf` fixer is enabled.

### **phpsab.fixerArguments**

[ *Scope:* Resource | Optional | *Type:* string[] | *Default:* [] ]

Passes additional arguments to `phpcbf` runner.

> **IMPORTANT:**
> The only additional arguments this extension supports are:
>
> - `--filter` (values either `GitModified`, `GitStaged`, or a path to a custom filter class.)
> - `--ignore` (a comma-separated list of glob patterns matching files and/or directories, see [PHPCS docs](https://github.com/PHPCSStandards/PHP_CodeSniffer/wiki/Advanced-Usage#ignoring-files-and-folders).)
> - `--severity` (0-10)
> - `--error-severity` (0-10)
> - `--warning-severity` (0-10)
> - `--ignore-annotations` (just a boolean flag.)
> - `--exclude` (a comma-separated list of sniffs to exclude.)
>
> Any other arguments passed or values will be ignored. This is to prevent malicious code from being executed.

> **NOTE:** All arguments passed will be surrounded in double quotes automatically.

*Example*

```bash
{
    phpsab.fixerArguments: ["--ignore=tests/*"]
}

# Translated
phpcbf "--ignore=tests/*" <file>
```

### **phpsab.snifferEnable**

[ *Scope:* Resource | Optional | *Type:* boolean | *Default:* true ]

This setting controls whether `phpcs` sniffer is enabled.

### **phpsab.snifferArguments**

[ *Scope:* Resource | Optional | *Type:* string[] | *Default:* [] ]

Passes additional arguments to `phpcs` runner.

> **IMPORTANT:**
> The only additional arguments this extension supports are:
>
> - `--filter` (values either `GitModified`, `GitStaged`, or a path to a custom filter class.)
> - `--ignore` (a comma-separated list of glob patterns matching files and/or directories, see [PHPCS docs](https://github.com/PHPCSStandards/PHP_CodeSniffer/wiki/Advanced-Usage#ignoring-files-and-folders).)
> - `--severity` (0-10)
> - `--error-severity` (0-10)
> - `--warning-severity` (0-10)
> - `--ignore-annotations` (just a boolean flag.)
> - `--exclude` (a comma-separated list of sniffs to exclude.)
>
> Any other arguments passed or values will be ignored. This is to prevent malicious code from being executed.

> **NOTE:** All arguments passed will be surrounded in double quotes automatically.

*Example*

```bash
{
    phpsab.snifferArguments: ["--ignore=tests/*"]
}

# Translated
phpcs "--ignore=tests/*" <file>
```

### **phpsab.executablePathCS**

[ *Scope:* Resource | Optional | *Type:* string | *Default:* null ]

This setting controls the executable path for `phpcs`. You may specify the absolute path or workspace relative path to the `phpcs` executable.
If omitted, the plugin will try to locate `phpcs` using you local composer.json, then your global environment path.

> **NOTE:** `phpcbf` is installed along with `phpcs`.

```json
{
    "phpsab.executablePathCS": "C:\\Users\\enter-your-username-here\\AppData\\Roaming\\Composer\\vendor\\bin\\phpcs.bat"
}
```

> **NOTE:** If you are setting this value in the extension settings user interface, make sure to leave out the quotes

```
C:\\Users\\enter-your-username-here\\AppData\\Roaming\\Composer\\vendor\\bin\\phpcs.bat
```

> **NOTE:** A leading `~` is automatically expanded to your home directory.

```
~/.composer/vendor/bin/phpcs
```

### **phpsab.executablePathCBF**

[ *Scope:* Resource | Optional | *Type:* string | *Default:* null ]

This setting controls the executable path for the `phpcbf`. You may specify the absolute path or workspace relative path to the `phpcbf` executable.
If omitted, the extension will try to locate `phpcbf` using you local composer.json, then your global environment path.

```json
{
    "phpsab.executablePathCBF": "C:\\Users\\enter-your-username-here\\AppData\\Roaming\\Composer\\vendor\\bin\\phpcbf.bat"
}
```

> **NOTE:** If you are setting this value in the extension settings user interface, make sure to leave out the quotes

```
C:\\Users\\enter-your-username-here\\AppData\\Roaming\\Composer\\vendor\\bin\\phpcbf.bat
```

> **NOTE:** A leading `~` is automatically expanded to your home directory.

```
~/.composer/vendor/bin/phpcbf
```

### **phpsab.standard**

[ *Scope:* Resource | Optional | *Type:* string | *Default:* null ]

This setting controls the coding standard used by `phpcs` and `phpcbf`. You may specify the name, absolute path or workspace relative path of the coding standard to use; and also multiple standards separated by commas (as supported by PHPCS), eg. `"PSR2,WordPress,/path/to/project/phpcs.xml"`.

> **NOTE:** While using composer dependency manager over global installation make sure you use the phpcbf commands under your project scope!

The following values are applicable:

1. This setting can be set to `null`, which is the default behavior and uses the `default_standard` when set in the `phpcs` configuration or fallback to the `Pear` coding standard. `phpcs` may find a ruleset through it's own auto search, in which case that ruleset will be used instead.

    ```json
    {
        "phpsab.standard": null
    }
    ```

    You may set the `default_standard` used by phpcbf using the following command:

    ```bash
    phpcs --config-set default_standard <value>
    ```

    or when using composer dependency manager from the root of your project issue the following command:

    ```bash
    ./vendor/bin/phpcs --config-set default_standard <value>
    ```

2. The setting can be set to the name of a built-in coding standard ( ie. `PEAR`, `PSR1`, `PSR2`, `PSR12`, `Squiz`, `Zend` ) and you are good to go.

    ```json
    {
        "phpsab.standard": "PSR2"
    }
    ```

3. The setting can be set to the name of a custom coding standard ( ie. `WordPress`, `Drupal`, etc. ). In this case you must ensure that the specified coding standard is installed and accessible by `phpcbf`.

    ```json
    {
        "phpsab.standard": "WordPress"
    }
    ```

    After you install the custom coding standard, you can make it available to phpcbf by issuing the following command:

    ```bash
    phpcs --config-set installed_paths <path/to/custom/coding/standard>
    ```

    or when using composer dependency manager from the root of your project issue the following command:

    ```bash
    ./vendor/bin/phpcs --config-set installed_paths <path/to/custom/coding/standard>
    ```

4. The setting can be set to the absolute path to a custom coding standard:

    ```json
    {
        "phpsab.standard": "/path/to/coding/standard"
    }
    ```

    or you can use the path to a custom ruleset:

    ```json
    {
        "phpsab.standard": "/path/to/project/phpcs.xml"
    }
    ```

    A leading `~` will be expanded to your home directory:

    ```json
    {
        "phpsab.standard": "~/rulesets/custom-standard.xml"
    }
    ```

5. The setting can be set to your workspace relative path to a custom coding standard:

    ```json
    {
        "phpsab.standard": "./vendor/path/to/coding/standard"
    }
    ```

    or you can use the path to your project's custom ruleset:

    ```json
    {
        "phpsab.standard": "./phpcs.xml"
    }
    ```

### **phpsab.autoRulesetSearch**

[ *Scope:* Resource | Optional | *Type:* boolean | *Default:* true ]

Automatically search for any allowed ruleset file, as defined in the [`phpsab.allowedAutoRulesets`](#phpsaballowedautorulesets) setting, to use as configuration. A found ruleset overrides `phpsab.standard` when the setting is empty or includes a path. If the setting contains only standard names, auto-search is skipped and those names are used instead. If `phpcs` finds a ruleset file through it's own auto search, this extension should similarly find that configuration file and apply fixes based on the same ruleset.

If a ruleset candidate cannot be read or is not a file, the search continues until a valid ruleset is found or all candidates are exhausted. When a later candidate is used, skipped candidates other than non-existent files are reported in the extension output.

The auto ruleset search is cached and the results are shared by the sniffer and fixer for files in the same directory. The cache is cleared when settings or workspace folders change, and when VS Code detects relevant file changes. If no ruleset is found, a warning is shown after the cache is cleared. Changes excluded from VS Code's file watcher may require a settings or workspace reload.

> **NOTE:** This option does not apply for unsaved documents (in-memory).

### **phpsab.allowedAutoRulesets**

[ *Scope:* Resource | Optional | *Type:* array | *Default:* [
".phpcs.xml",
".phpcs.xml.dist",
"phpcs.xml",
"phpcs.xml.dist",
"phpcs.ruleset.xml",
"ruleset.xml"] ]

An array of filenames that could contain a valid phpcs ruleset to automatically search for while [`phpsab.autoRulesetSearch`](#phpsabautorulesetsearch) is enabled.

As per PHPCS [documentation](https://github.com/PHPCSStandards/PHP_CodeSniffer/wiki/Annotated-Ruleset):

> This XML file can be named anything you like, as long as it has an xml extension and complies to the ruleset.xml format.

In addition to `.xml`, the extension can also be `.dist.xml`.

```json
{
    "phpsab.allowedAutoRulesets": ["phpcs.xml", "special.xml.dist"]
}
```


The default is the same as what PHPCS would also automatically search for:

```json
{
    "phpsab.allowedAutoRulesets": [
        ".phpcs.xml",
        ".phpcs.xml.dist",
        "phpcs.xml",
        "phpcs.xml.dist",
        "phpcs.ruleset.xml",
        "ruleset.xml"
    ]
}
```

### **phpsab.snifferMode**

[ *Scope:* All | Optional | *Type:* string | *Default:* onSave ]

Enum dropdown options to set Sniffer Mode to `onSave` or `onType`.

1. `onSave`: The Sniffer will only update diagnostics when the document is saved.

2. `onType`: The Sniffer will update diagnostics as you type in a document.

### **phpsab.snifferTypeDelay**

[ *Scope:* All | Optional | *Type:* number | *Default:* 250 ]

When `snifferMode` is `onType` this setting controls how long to wait after typing stops to update. The number represents milliseconds.

### **phpsab.snifferShowSources**

[ *Scope:* All | Optional | *Type:* boolean | *Default:* false ]

Determines if the Sniffer includes the source error code of the diagnostic data with error messages (eg. `Squiz.WhiteSpace.FunctionSpacing.Before`).

### **phpsab.snifferShowFixabilityIcons**

[ *Scope:* All | Optional | *Type:* boolean | *Default:* true ]

Determines if the Sniffer shows auto-fixable icons in the Problems panel (and on-hover intellisense) for each diagnostic.

A check mark (✔️) indicates that the issue is auto-fixable by phpcbf, while a cross mark (❌) indicates that it is not and must be fixed manually.

By default, the icons will be shown, but can be disabled by setting this option to `false`.

## Advanced Configuration

### **phpsab.composerJsonPath**

[ *Scope:* Resource | Optional | *Type:* string | *Default:* composer.json ]

This setting allows you to override the path to your composer.json file when it does not reside at the workspace root. You may specify the absolute path or workspace relative path to the `composer.json` file. A leading `~` is automatically expanded to your home directory.

```json
{
    "phpsab.composerJsonPath": "~/projects/my-app/composer.json"
}
```

### **phpsab.phpExecutablePath**

[ *Scope:* All | Optional | *Type:* string | *Default:* null ]

This setting controls the path for the `php` executable. If you don't have PHP in your system `PATH` and the extension errors that it cannot find PHP, then you may specify the absolute path to the PHP executable or its containing directory. A leading `~` is expanded to your home directory. 

This setting will only be used if PHP isn't set in VSCode's built-in PHP setting `php.validate.executablePath` or Devsense's "PHP Tools" extension setting `php.executablePath`.

The order of precedence for finding PHP path in the settings is as follows:

1. VSCode's built-in "PHP Language Features" extension setting `php.validate.executablePath`.
2. Devsense's "PHP Tools" extension setting `php.executablePath`.
3. This extension's `phpsab.phpExecutablePath` setting.

When the setting points to the executable file (`php` on Unix-like systems or `php.exe` on Windows), the executable is removed from the path and its containing directory is used.

The resolved directory is placed first in the `PATH` to ensure PHPCS/PHPCBF finds the correct PHP executable.

> **Note:** The process environment and `PATH` are cloned and modified for child processes only, and doesn't affect the system or extension host's `PATH`, this is to ensure it can easily be reverted to the original state if no configured path is resolved. This also allows it to be updated dynamically when settings change.

Example using the PHP executable:

```json
// Unix-like systems
{
    "phpsab.phpExecutablePath": "path/to/executable/directory/php"
}

// Windows
{
    "phpsab.phpExecutablePath": "C:\\path\\to\\executable\\directory\\php.exe"
}
```

Example using its directory:

```json
// Unix-like systems
{
    "phpsab.phpExecutablePath": "path/to/executable/directory"
}

// Windows
{
    "phpsab.phpExecutablePath": "C:\\path\\to\\executable\\directory"
}
```

### **phpsab.excludeGlobs**

[ *Scope:* Resource | Optional | *Type:* array | *Default:* [
"\*\*/vendor/\*\*",
"\*\*/node_modules/\*\*"
] ]

This setting allows you to specify an array of glob patterns to exclude PHP files from being processed by the Sniffer and Fixer. By default, the `vendor` and `node_modules` directories are excluded.

This is useful for excluding third-party libraries, dependencies, and intellisense stub files that you do not want to be checked or modified by phpcs/phpcbf.

## Diagnosing common errors

### **phpsab.debug**

[ *Scope:* All | Optional | *Type:* boolean | Default: false ]

Write debug information to the `PHP Sniffer & Beautifier` output channel and enable the display of extra notices.

### The phpcs report contains invalid json

This error occurs when something goes wrong in phpcs execution such as PHP Notices, PHP Fatal Exceptions, Other Script Output, etc, most of which can be detected as follows:

Execute the `phpcbf` command in your terminal with `--report=json` and see whether the output contains anything other than valid json.

## Acknowledgements

This extension is based off of the `phpcs` extension created by [Ioannis Kappas](https://github.com/ikappas/vscode-phpcs/), the `PHP Sniffer` extension create by [wongjn](https://github.com/wongjn/vscode-php-sniffer) and the existing `phpcbf` extension by [Per Søderlind](https://github.com/soderlind/vscode-phpcbf). It uses some portions of these extensions to provide the `phpcs & phpcbf` functionality with auto config search.

## Contributing and Licensing

The project is hosted on [GitHub](https://github.com/valeryan/vscode-phpsab) where you can [report issues](https://github.com/valeryan/vscode-phpsab/issues), fork
the project and submit pull requests. See the [development guide](https://github.com/valeryan/vscode-phpsab/blob/main/DEVELOPMENT.md) for details.

The project is available under [MIT license](https://github.com/valeryan/vscode-phpsab/blob/main/LICENSE.md), which allows modification and redistribution for both commercial and non-commercial purposes.
