const operationIdentity = (operation) => JSON.stringify(operation ?? null);

const assertNoConflict = (plan, operation, mutationError) => {
  if (plan.status === "blocked") {
    const detail = mutationError ? `; ${mutationError.message}` : "";

    throw new Error(`Reconciliation conflict after ${operation.type}: ${plan.reason}${detail}`);
  }
};

export const observeAfterMutation = ({
  operation,
  mutationError,
  maxObservationRetries,
  waitBeforeObserve,
  observe,
  planFor,
}) => {
  const identity = operationIdentity(operation);

  for (let retry = 0; retry <= maxObservationRetries; retry += 1) {
    if (retry > 0) {
      waitBeforeObserve(retry, operation);
    }

    const observation = observe();
    const plan = planFor(observation);

    assertNoConflict(plan, operation, mutationError);

    if (plan.status === "satisfied" || operationIdentity(plan.operations[0]) !== identity) {
      return { observation, plan };
    }
  }

  const detail = mutationError ? `: ${mutationError.message}` : "";

  throw new Error(
    `Remote state remains safely incomplete after ${operation.type}; rerun the workflow${detail}`,
  );
};
