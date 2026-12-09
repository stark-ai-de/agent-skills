const withoutPadding = (value) => {
  if (value.endsWith("==")) {
    return value.slice(0, -2);
  }

  return value.endsWith("=") ? value.slice(0, -1) : value;
};

export const decodeBase64 = (payload) => {
  const compact = payload.trim();

  if (!compact || !/^[A-Za-z0-9+/]*={0,2}$/u.test(compact) || compact.length % 4 === 1) {
    return null;
  }

  try {
    const decoded = Buffer.from(compact, "base64");
    const canonical = withoutPadding(decoded.toString("base64"));

    return canonical === withoutPadding(compact) ? decoded : null;
  } catch {
    return null;
  }
};
