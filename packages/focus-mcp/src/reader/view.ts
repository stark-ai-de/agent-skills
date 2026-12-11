import { Slider } from "@openai/apps-sdk-ui/components/Slider";
import { SegmentedControl } from "@openai/apps-sdk-ui/components/SegmentedControl";
import { localized } from "./localization.js";
import { createElement as h } from "react";
import type { ReactNode } from "react";
import { createRoot } from "react-dom/client";
import type { Root } from "react-dom/client";
import { flushSync } from "react-dom";
import { Button } from "@openai/apps-sdk-ui/components/Button";

import { Input } from "@openai/apps-sdk-ui/components/Input";
import { Textarea } from "@openai/apps-sdk-ui/components/Textarea";
import { inputElement, textAreaElement } from "./elements.js";

const roots = new WeakMap<HTMLElement, Root>();

const render = (element: ReactNode, host: HTMLElement) => {
  const root = roots.get(host) ?? createRoot(host);
  roots.set(host, root);
  // The DOM controller binds and reads the SDK controls immediately after rendering.
  flushSync(() => {
    root.render(element);
  });
};

const replaceField = (original: HTMLElement, field: ReactNode) => {
  const host = document.createElement("span");
  original.replaceWith(host);
  render(field, host);
};

export const mountReaderControls = (): void => {
  const minimum = inputElement("minimum");
  replaceField(
    minimum,
    h(Input, {
      id: minimum.id,
      type: "number",
      min: minimum.min,
      step: minimum.step,
      defaultValue: minimum.value,
      variant: "outline",
    }),
  );

  for (const id of ["source", "copy-field"]) {
    const field = textAreaElement(id);
    replaceField(
      field,
      h(Textarea, {
        id,
        rows: field.rows,
        readOnly: field.readOnly,
        spellCheck: false,
        variant: "outline",
      }),
    );
  }

  for (const original of document.querySelectorAll<HTMLButtonElement>("main button[data-i18n]")) {
    const host = document.createElement("span");
    original.before(host);

    render(
      h(Button, {
        id: original.id,
        size: "sm",
        color: "primary",
        variant: original.id === "copy-formatted" || original.id === "retry" ? "solid" : "outline",
        hidden: original.hidden === true,
        children: h("span", { "data-i18n": original.dataset.i18n }, original.textContent),
      }),
      host,
    );
    original.remove();
  }
};

export const renderReaderView = (
  host: HTMLElement,
  enabled: boolean,
  disabled: boolean,
  onChange: (enabled: boolean) => void,
): void => {
  const choices = [
    h(SegmentedControl.Option, { value: "original", children: localized("original") }),
    h(SegmentedControl.Option, { value: "formatted", children: localized("formatted") }),
  ];

  render(
    h(SegmentedControl, {
      "aria-label": localized("view"),
      value: enabled ? "formatted" : "original",
      disabled,
      pill: true,
      onChange: (value) => {
        onChange(value === "formatted");
      },
      children: choices,
    }),
    host,
  );
};

export const renderReaderRatio = (
  host: HTMLElement,
  ratio: number,
  disabled: boolean,
  onChange: (ratio: number) => void,
): void => {
  render(
    h(Slider, {
      label: localized("ratio"),
      value: Math.round(ratio * 100),
      min: 10,
      max: 90,
      step: 10,
      unit: "%",
      disabled,
      onChange: (value) => {
        onChange(value / 100);
      },
    }),
    host,
  );

  host.querySelector('[role="slider"]')?.setAttribute("aria-label", localized("ratio"));
  const value = host.querySelector<HTMLInputElement>("input");

  if (value) {
    // Keep the SDK value display out of its independent, uncancellable text-edit debounce.
    value.readOnly = true;
  }
};
