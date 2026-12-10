export const requireBenchmarkValue = <T>(element: T | null | undefined, selector: string): T => {
  if (element === null || element === undefined) {
    throw new Error(`Benchmark markup is missing ${selector}`);
  }

  return element;
};
