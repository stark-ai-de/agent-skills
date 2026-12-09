// SPDX-License-Identifier: Apache-2.0
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parseMarkdown } from "../scripts/lib/markdown-input.mjs";

export const createClick = (page, evaluate) =>
  async function click(selector) {
    await evaluate(
      `document.querySelector(${JSON.stringify(selector)}).scrollIntoView({block:'center'})`,
    );

    const point = await evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(selector)}),r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {x,y,w:r.width,h:r.height,hit:el.contains(document.elementFromPoint(x,y))}})()`,
    );

    assert.ok(point.w > 0 && point.h > 0, `Control is not visible: ${selector}`);
    assert.equal(point.hit, true, `Control is clipped or covered: ${selector}`);
    await page("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });
    await page("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: point.x,
      y: point.y,
      button: "left",
      clickCount: 1,
    });
  };

export const createPress = (page) =>
  async function press(key, keyCode, code = key) {
    const printable = key.length === 1 ? key : "";
    const text = key === "Enter" ? "\r" : printable;

    const down = {
      type: text ? "keyDown" : "rawKeyDown",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
    };

    if (text) {
      Object.assign(down, { text, unmodifiedText: text });
    }

    await page("Input.dispatchKeyEvent", down);
    await page("Input.dispatchKeyEvent", {
      type: "keyUp",
      key,
      code,
      windowsVirtualKeyCode: keyCode,
    });
  };

export const createState = (evaluate) =>
  async function state() {
    return evaluate(
      `(()=>({visible:[...document.querySelectorAll('.topic-panel')].filter(x=>getComputedStyle(x).display!=='none').map(x=>x.id), checked:document.querySelector('.topic-radio:checked')?.dataset.topicId, slider:document.querySelector('.topic-slider').value,sliderHidden:document.querySelector('.topic-slider').hidden,position:[...document.querySelectorAll('.topic-position')].filter(x=>getComputedStyle(x).display!=='none').map(x=>x.textContent),hash:location.hash}))()`,
    );
  };

export const createLayoutWait = (evaluate) =>
  async function settleLayout() {
    await evaluate(
      "new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))",
    );
  };

export const readTopicReport = async () =>
  parseMarkdown(
    await readFile(new URL("../assets/completion-example.md", import.meta.url), "utf-8"),
  );
