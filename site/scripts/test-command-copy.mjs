import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const sourcePath = new URL("../src/components/command-copy-behavior.astro", import.meta.url);
const source = readFileSync(sourcePath, "utf-8");
const inlineScript = source.match(/<script is:inline>(?<body>[\s\S]*?)<\/script>/u)?.groups.body;

assert.ok(inlineScript, "Command copy behavior must expose its production inline script");

const script = new Script(inlineScript, { filename: sourcePath.pathname });

const command =
  "npx skills@1.5.23 add stark-ai-de/agent-skills --skill grepai-repo-setup -a pi --copy";

class Button {
  dataset = { copyCommand: command };
  status = { textContent: "" };
  label = { textContent: "Copy" };

  closest(selector) {
    return selector === "[data-command-block]" ? { querySelector: () => this.status } : this;
  }

  querySelector() {
    return this.label;
  }
}

const createTextarea = () => ({
  attached: false,
  selected: false,
  readonly: false,
  style: {},
  setAttribute(name) {
    assert.equal(name, "readonly");
    this.readonly = true;
  },
  select() {
    this.selected = true;
  },
  remove() {
    this.attached = false;
  },
});

const createDocument = function createDocument(calls, fallbackCopy) {
  return {
    body: {
      append(textarea) {
        textarea.attached = true;
      },
    },
    createElement(tag) {
      assert.equal(tag, "textarea");
      const textarea = createTextarea();
      calls.textareas.push(textarea);

      return textarea;
    },
    execCommand(action) {
      calls.fallback.push(action);

      return fallbackCopy();
    },
    addEventListener(event, listener) {
      assert.equal(event, "click");
      this.onClick = listener;
    },
  };
};

const copyFixture = function copyFixture({ clipboardWrite, fallbackCopy, secure = true }) {
  const calls = { clipboard: [], fallback: [], textareas: [] };
  const timers = new Set();
  const button = new Button();
  const document = createDocument(calls, fallbackCopy);
  document.documentElement = { ownerDocument: document };

  const navigator = clipboardWrite
    ? {
        clipboard: {
          writeText(text) {
            calls.clipboard.push(text);

            return clipboardWrite(text);
          },
        },
      }
    : {};

  script.runInNewContext({
    document,
    navigator,
    window: {
      isSecureContext: secure,
      setTimeout(reset) {
        timers.add(reset);

        return reset;
      },
    },
    clearTimeout: (timer) => timers.delete(timer),
    Element: Button,
    HTMLButtonElement: Button,
  });

  return {
    calls,
    label: button.label,
    status: button.status,
    button,
    click: () => document.onClick({ target: button }),
    reset() {
      for (const reset of timers) {
        reset();
      }

      timers.clear();
    },
  };
};

const assertFeedback = function assertFeedback(fixture, copied) {
  assert.equal(fixture.button.dataset.copied, copied ? "true" : undefined);
  assert.equal(fixture.button.dataset.copyFailed, copied ? undefined : "true");
  assert.equal(fixture.label.textContent, copied ? "Copied" : "Retry");
  assert.equal(
    fixture.status.textContent,
    copied ? "Copied to clipboard." : "Copy failed. Select the text and copy it manually.",
  );
};

let clipboardAllowed = false;

const secureFixture = copyFixture({
  clipboardWrite: () =>
    clipboardAllowed ? Promise.resolve() : Promise.reject(new Error("Clipboard denied")),
  fallbackCopy: () => assert.fail("Secure clipboard must not use the legacy fallback"),
});

await secureFixture.click();

assertFeedback(secureFixture, false);

clipboardAllowed = true;

await secureFixture.click();

assertFeedback(secureFixture, true);

assert.deepEqual(secureFixture.calls.clipboard, [command, command]);

assert.deepEqual(secureFixture.calls.textareas, []);

secureFixture.reset();

assert.equal(secureFixture.label.textContent, "Copy");

assert.equal(secureFixture.status.textContent, "");

assert.equal(secureFixture.button.dataset.copied, undefined);

assert.equal(secureFixture.button.dataset.copyFailed, undefined);

await Promise.all(
  [true, false, new Error("Legacy clipboard denied")].map(async (result) => {
    const fixture = copyFixture({
      fallbackCopy: () => {
        if (result instanceof Error) {
          throw result;
        }

        return result;
      },
    });

    await fixture.click();
    assertFeedback(fixture, result === true);
    assert.deepEqual(fixture.calls.fallback, ["copy"]);
    const [textarea] = fixture.calls.textareas;
    assert.equal(textarea.value, command);
    assert.equal(textarea.readonly, true);
    assert.equal(textarea.selected, true);
    assert.equal(textarea.attached, false, "Temporary clipboard text must always be removed");
  }),
);

const insecureFixture = copyFixture({
  secure: false,
  clipboardWrite: () => assert.fail("Insecure contexts must not invoke navigator.clipboard"),
  fallbackCopy: () => true,
});

await insecureFixture.click();

assertFeedback(insecureFixture, true);

assert.deepEqual(insecureFixture.calls.clipboard, []);

assert.deepEqual(insecureFixture.calls.fallback, ["copy"]);

console.log(
  "Command copy: secure success/failure, retry/reset, fallback true/false/throw and cleanup passed.",
);
