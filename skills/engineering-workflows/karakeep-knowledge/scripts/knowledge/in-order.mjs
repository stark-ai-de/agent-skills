export const inOrder = (items, visit) => {
  let pending = Promise.resolve();

  for (const item of items) {
    pending = pending.then(() => visit(item));
  }

  return pending;
};
