import { isProxy } from "node:util/types";

export const isCallable = (value) => {
  if (!isProxy(value)) {
    if (Array.isArray(value)) {
      return false;
    }

    const prototype = Object.getPrototypeOf(value);

    if ((prototype === Object.prototype || prototype === null) && !(Symbol.toStringTag in value)) {
      // A plain prototype alone does not exclude functions with a replaced prototype.
      return Object.prototype.toString.call(value) === "[object Function]";
    }
  }

  try {
    // This intrinsic checks callability without invoking the value or reading its properties.
    Function.prototype.toString.call(value);

    return true;
  } catch {
    return false;
  }
};
