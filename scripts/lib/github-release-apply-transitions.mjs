import { observeAfterMutation } from "./github-release-observation-retry.mjs";

const isCallable = (value) => {
  try {
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};

export const validateApplyOptions = ({
  observe,
  execute,
  maxTransitions,
  maxObservationRetries,
  waitBeforeObserve,
}) => {
  if (![observe, execute].every(isCallable)) {
    throw new TypeError("Release reconciliation requires observe and execute callbacks");
  }

  if (!Number.isInteger(maxTransitions) || maxTransitions < 1) {
    throw new Error("Release reconciliation maxTransitions must be a positive integer");
  }

  if (!Number.isInteger(maxObservationRetries) || maxObservationRetries < 0) {
    throw new Error("Release reconciliation maxObservationRetries must be a non-negative integer");
  }

  if (!isCallable(waitBeforeObserve)) {
    throw new TypeError("Release reconciliation waitBeforeObserve must be a function");
  }
};

const nextOperation = (plan) => {
  if (plan.requiresAttestation) {
    throw new Error(
      "Publish Release attestations must exist before apply mode mutates remote state",
    );
  }

  const [operation] = plan.operations;

  if (!operation) {
    throw new Error("Reconciliation plan contains no executable operation");
  }

  return operation;
};

const mutate = (operation, observation, execute) => {
  try {
    execute(operation, observation);

    return null;
  } catch (error) {
    return error;
  }
};

const satisfiedPlan = (plan, dispatch) => ({
  ...plan,
  postReleaseDispatchRequired: dispatch.required || plan.postReleaseDispatchRequired === true,
});

const needsDispatch = (plan, operation) =>
  operation.type === "publish_draft" ||
  (plan.releasePublished && operation.type === "upload_asset");

export const runReleaseTransitions = ({
  observe,
  execute,
  maxTransitions,
  maxObservationRetries,
  waitBeforeObserve,
  planFor,
  dispatch,
}) => {
  let observation = observe();

  for (let attempt = 0; attempt < maxTransitions; attempt += 1) {
    const plan = planFor(observation);

    if (plan.status === "blocked") {
      throw new Error(plan.reason);
    }

    if (plan.status === "satisfied") {
      return satisfiedPlan(plan, dispatch);
    }

    const operation = nextOperation(plan);

    dispatch.required ||= needsDispatch(plan, operation) === true;

    const mutationError = mutate(operation, observation, execute);

    const next = observeAfterMutation({
      operation,
      mutationError,
      maxObservationRetries,
      waitBeforeObserve,
      observe,
      planFor,
    });

    if (next.plan.status === "satisfied") {
      return satisfiedPlan(next.plan, dispatch);
    }

    ({ observation } = next);
  }

  throw new Error("Release reconciliation exceeded its bounded transition count");
};
