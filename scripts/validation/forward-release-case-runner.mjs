const cases = [];

export const test = (name, run) => {
  cases.push({ name, run });
};

const runCase = async ({ name, run }) => {
  try {
    await run();
  } catch (error) {
    throw new Error(`Forward release contract failed: ${name}`, { cause: error });
  }
};

export const runForwardCases = async () => {
  let pending = Promise.resolve();

  for (const entry of cases) {
    pending = pending.then(() => runCase(entry));
  }

  await pending;
  console.log(`Forward release preparation contracts passed: ${cases.length} cases.`);
};
