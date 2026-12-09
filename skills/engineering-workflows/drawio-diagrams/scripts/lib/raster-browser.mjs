import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const CHROMIUM_VERSION = /\b(?:chromium|google chrome|microsoft edge)\b/iu;

export const probeBrowserVersion = function probeBrowserVersion(browser) {
  const result = spawnSync(browser, ["--version"], {
    encoding: "utf-8",
    maxBuffer: 64 * 1024,
    timeout: 5000,
  });

  if (result.error || result.status !== 0) {
    return false;
  }

  return CHROMIUM_VERSION.test(`${result.stdout}\n${result.stderr}`);
};

const isPathCandidate = function isPathCandidate(candidate) {
  return path.isAbsolute(candidate) || candidate.includes("/") || candidate.includes("\\");
};

const windowsPath = function windowsPath(file) {
  if (process.platform === "win32") {
    return file;
  }

  const result = spawnSync("wslpath", ["-w", file], {
    encoding: "utf-8",
    timeout: 5000,
  });

  if (result.error || result.status !== 0 || !result.stdout.trim()) {
    throw new Error("Windows browser selected, but wslpath could not translate the raster path");
  }

  return result.stdout.trim();
};

const windowsFileUrl = function windowsFileUrl(file) {
  const normalized = windowsPath(file).replaceAll("\\", "/");

  if (/^[A-Za-z]:\//u.test(normalized)) {
    return `file:///${normalized}`;
  }

  if (normalized.startsWith("//")) {
    return `file:${normalized}`;
  }

  throw new Error("wslpath returned an unsupported Windows path");
};

const browserPaths = function browserPaths(browser, input, output, profile) {
  const windowsBrowser = process.platform === "win32" || /\.exe$/iu.test(browser);

  return windowsBrowser
    ? {
        inputUrl: windowsFileUrl(input),
        output: windowsPath(output),
        profile: windowsPath(profile),
      }
    : { inputUrl: pathToFileURL(input).href, output, profile };
};

export const isolatedBrowserProfile = function isolatedBrowserProfile(browser, stagingDirectory) {
  const windowsBrowser = process.platform === "win32" || /\.exe$/iu.test(browser);

  if (!windowsBrowser || process.platform === "win32") {
    return fs.mkdtempSync(path.join(stagingDirectory, "browser-profile-"));
  }

  let windowsTemp = null;

  for (const powershell of [
    "powershell.exe",
    "/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe",
  ]) {
    if (isPathCandidate(powershell) && !fs.existsSync(powershell)) {
      continue;
    }

    const result = spawnSync(
      powershell,
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", "[IO.Path]::GetTempPath()"],
      {
        cwd: os.tmpdir(),
        encoding: "utf-8",
        timeout: 5000,
      },
    );

    if (!result.error && result.status === 0 && result.stdout?.trim()) {
      windowsTemp = result.stdout.trim();
      break;
    }
  }

  if (!windowsTemp) {
    throw new Error("Windows browser selected, but its local temp path could not be resolved");
  }

  const translated = spawnSync("wslpath", ["-u", windowsTemp], {
    encoding: "utf-8",
    timeout: 5000,
  });

  if (translated.error || translated.status !== 0 || !translated.stdout.trim()) {
    throw new Error("Windows browser selected, but its local temp path could not be translated");
  }

  const localTemp = fs.realpathSync(translated.stdout.trim());

  return fs.mkdtempSync(path.join(localTemp, "drawio-themed-svg-profile-"));
};

export const runBrowser = function runBrowser(browser, { input, output, profile, width, height }) {
  const browserPath = browserPaths(browser, input, output, profile);

  const args = [
    "--headless=new",
    "--disable-component-update",
    "--disable-gpu",
    "--disable-background-networking",
    "--disable-extensions",
    "--disable-javascript",
    "--disable-sync",
    "--hide-scrollbars",
    "--metrics-recording-only",
    "--no-default-browser-check",
    "--no-first-run",
    "--force-device-scale-factor=1",
    "--force-color-profile=srgb",
    "--host-resolver-rules=MAP * ~NOTFOUND",
    "--run-all-compositor-stages-before-draw",
    `--user-data-dir=${browserPath.profile}`,
    "--virtual-time-budget=1000",
    `--window-size=${width},${height}`,
    `--screenshot=${browserPath.output}`,
    browserPath.inputUrl,
  ];

  const result = spawnSync(browser, args, {
    encoding: "utf-8",
    maxBuffer: 1024 * 1024,
    timeout: 30_000,
  });

  if (result.error?.code === "ETIMEDOUT") {
    throw new Error("browser rasterization exceeded the 30s timeout");
  }

  if (result.error || result.status !== 0) {
    throw new Error(
      [
        `browser rasterization failed: ${browser}`,
        result.error?.message,
        result.stderr?.trim(),
        result.stdout?.trim(),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  }
};

export const publishNoClobber = function publishNoClobber(staged, destination) {
  try {
    fs.linkSync(staged, destination);
  } catch (error) {
    if (error?.code === "EEXIST") {
      throw new Error(`refusing to replace existing output: ${destination}`, { cause: error });
    }

    try {
      fs.copyFileSync(staged, destination, fs.constants.COPYFILE_EXCL);
    } catch (copyError) {
      if (copyError?.code === "EEXIST") {
        throw new Error(`refusing to replace existing output: ${destination}`, {
          cause: copyError,
        });
      }

      throw copyError;
    }
  }
};
