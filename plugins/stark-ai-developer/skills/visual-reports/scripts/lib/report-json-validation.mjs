import { isProxy } from "node:util/types";

const assert = (condition, message) => {
  if (!condition) {
    throw new TypeError(message);
  }
};

const visitArrayProperties = function visitArrayProperties(value, label, visitDescriptor) {
  assert(Object.getPrototypeOf(value) === Array.prototype, `${label}: unsupported array type`);

  const keys = Reflect.ownKeys(value);

  assert(
    keys.length === value.length + 1 && keys.includes("length"),
    `${label}: array properties must be JSON representable`,
  );

  for (let index = 0; index < value.length; index += 1) {
    visitDescriptor(Object.getOwnPropertyDescriptor(value, String(index)), `${label}[${index}]`);
  }
};

const visitObjectProperties = function visitObjectProperties(value, label, visitDescriptor) {
  const prototype = Object.getPrototypeOf(value);

  assert(
    prototype === Object.prototype || prototype === null,
    `${label}: plain JSON object required`,
  );

  for (const key of Reflect.ownKeys(value)) {
    assert(String(key) === key, `${label}: symbol key is not JSON representable`);
    visitDescriptor(Object.getOwnPropertyDescriptor(value, key), `${label}.${key}`);
  }
};

const assertJsonPrimitive = (value, label) => {
  switch (Object.getPrototypeOf(new Object(value))) {
    case String.prototype:
    case Boolean.prototype: {
      return;
    }

    case Number.prototype: {
      assert(
        Number.isFinite(value) && !Object.is(value, -0),
        `${label}: finite JSON number required`,
      );

      return;
    }

    default: {
      throw new TypeError(`${label}: value is not JSON representable`);
    }
  }
};

const isCallable = (value) => {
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

const visitJsonValue = function visitJsonValue(value, label, ancestors) {
  if (value === null) {
    return;
  }

  if (Object(value) !== value) {
    assertJsonPrimitive(value, label);

    return;
  }

  assert(!isCallable(value), `${label}: value is not JSON representable`);
  assert(!ancestors.has(value), `${label}: cyclic value is not JSON representable`);
  ancestors.add(value);

  const visitDescriptor = (descriptor, childLabel) => {
    assert(
      descriptor && descriptor.enumerable && Object.hasOwn(descriptor, "value"),
      `${childLabel}: enumerable data property required`,
    );
    visitJsonValue(descriptor.value, childLabel, ancestors);
  };

  if (Array.isArray(value)) {
    visitArrayProperties(value, label, visitDescriptor);
  } else {
    visitObjectProperties(value, label, visitDescriptor);
  }

  ancestors.delete(value);
};

export const assertJsonRepresentable = function assertJsonRepresentable(value) {
  visitJsonValue(value, "report", new Set());
};
