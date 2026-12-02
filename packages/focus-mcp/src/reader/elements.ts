export const $ = (id: string): HTMLElement => {
  const node = document.querySelector(`#${id}`);

  if (!node) {
    throw new Error(`Missing Reader element: ${id}`);
  }

  if (!(node instanceof HTMLElement)) {
    throw new TypeError(`Reader element is not HTML: ${id}`);
  }

  return node;
};

export const inputElement = (id: string): HTMLInputElement => {
  const node = $(id);

  if (!(node instanceof HTMLInputElement)) {
    throw new TypeError(`Reader element is not an input: ${id}`);
  }

  return node;
};

export const textAreaElement = (id: string): HTMLTextAreaElement => {
  const node = $(id);

  if (!(node instanceof HTMLTextAreaElement)) {
    throw new TypeError(`Reader element is not a text area: ${id}`);
  }

  return node;
};

export const buttonElement = (id: string): HTMLButtonElement => {
  const node = $(id);

  if (!(node instanceof HTMLButtonElement)) {
    throw new TypeError(`Reader element is not a button: ${id}`);
  }

  return node;
};
