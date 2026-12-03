import { Slider } from "@openai/apps-sdk-ui/components/Slider";
import type { SliderProps } from "@openai/apps-sdk-ui/components/Slider";
import { SegmentedControl } from "@openai/apps-sdk-ui/components/SegmentedControl";
import { localized } from "./localization.js";
import { h, render } from "preact";
import { Button } from "@openai/apps-sdk-ui/components/Button";

import { Input } from "@openai/apps-sdk-ui/components/Input";
import { Textarea } from "@openai/apps-sdk-ui/components/Textarea";
import { inputElement, textAreaElement } from "./elements.js";

const replaceField = (original: HTMLElement, field: ReturnType<typeof h>) => {
  const host = document.createElement("span");
  original.replaceWith(host);
  render(field, host);
};

export const mountReaderControls = () => {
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
        children: original.textContent,
      }),
      host,
    );
    const button = host.querySelector("button");

    if (button && original.dataset.i18n) {
      button.dataset.i18n = original.dataset.i18n;
    }

    original.remove();
  }
};

export const renderReaderView = (
  host: HTMLElement,
  enabled: boolean,
  disabled: boolean,
  onChange: (enabled: boolean) => void,
) => {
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
      onChange: (value) => onChange(value === "formatted"),
      // SAFETY: The browser build aliases React to preact/compat, so both options use the same runtime element contract.
      children: choices as typeof choices & Parameters<typeof SegmentedControl>[0]["children"],
    }),
    host,
  );
};

const ReaderSlider: (props: SliderProps) => ReturnType<typeof Slider> = Slider;

export const renderReaderRatio = (
  host: HTMLElement,
  ratio: number,
  disabled: boolean,
  onChange: (ratio: number) => void,
) => {
  render(
    h(ReaderSlider, {
      label: localized("ratio"),
      value: Math.round(ratio * 100),
      min: 10,
      max: 90,
      step: 10,
      unit: "%",
      disabled,
      onChange: (value) => onChange(value / 100),
    }),
    host,
  );
};
