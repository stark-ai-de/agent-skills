export const isString = function isString(value) {
  return Object.prototype.toString.call(value) === "[object String]" && value.valueOf() === value;
};

export const isJsonObject = function isJsonObject(value) {
  return Object.prototype.toString.call(value) === "[object Object]";
};

export const isNonemptyString = function isNonemptyString(value) {
  return isString(value) && value.length > 0;
};

