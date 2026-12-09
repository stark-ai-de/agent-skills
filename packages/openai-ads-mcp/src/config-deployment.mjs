const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);

const parseUrl = (value, label) => {
  if (
    Object(value) === value ||
    String(value) !== value ||
    value.length > 2048 ||
    /[\s\\*]/u.test(value)
  ) {
    throw new Error(`Invalid ${label} URL.`);
  }

  try {
    return new URL(value);
  } catch {
    // Constructor errors can include the original input.
    return null;
  }
};

const validateProtocol = (url, label, allowHttpLocalhost) => {
  if (url.protocol !== "https:" && !allowHttpLocalhost) {
    throw new Error(`${label} requires HTTPS.`);
  }

  if (url.protocol !== "https:" && (url.protocol !== "http:" || !loopback.has(url.hostname))) {
    throw new Error(`${label} permits HTTP only on loopback during explicit local development.`);
  }
};

export const checkedUrl = (value, label, allowHttpLocalhost, originOnly = false) => {
  const url = parseUrl(value, label);

  if (!url) {
    throw new Error(`Invalid ${label} URL.`);
  }

  if ([url.username, url.password, url.hash].some(Boolean)) {
    throw new Error(`${label} must not contain credentials or a fragment.`);
  }

  validateProtocol(url, label, allowHttpLocalhost);

  if (originOnly && (url.pathname !== "/" || url.search)) {
    throw new Error(`${label} must be an origin without path or query.`);
  }

  return url;
};

const validateVercel = (env, deploymentEnvironment) => {
  if (deploymentEnvironment !== env.VERCEL_ENV) {
    throw new Error("ADS_DEPLOYMENT_ENVIRONMENT must match VERCEL_ENV.");
  }

  if (deploymentEnvironment !== "production" && env.ADS_ENABLE_NON_PRODUCTION !== "1") {
    throw new Error(
      "Non-production Vercel execution requires ADS_ENABLE_NON_PRODUCTION=1 and isolated credentials/database.",
    );
  }

  for (const name of ["DATABASE_URL", "ADS_ENCRYPTION_KEY", "ADS_OAUTH_CLIENTS", "CRON_SECRET"]) {
    if (env[`${name}_FILE`]) {
      throw new Error(`${name}_FILE is unavailable on Vercel; configure its environment value.`);
    }
  }
};

const configuredOrigin = (env, { isVercel, deploymentEnvironment, allowHttpLocalhost }) => {
  if (!env.ADS_PUBLIC_ORIGIN) {
    throw new Error("ADS_PUBLIC_ORIGIN is required.");
  }

  const publicOrigin = checkedUrl(
    env.ADS_PUBLIC_ORIGIN,
    "public origin",
    allowHttpLocalhost,
    true,
  ).origin;

  if (
    isVercel &&
    deploymentEnvironment !== "production" &&
    env.VERCEL_PROJECT_PRODUCTION_URL &&
    new URL(publicOrigin).host === env.VERCEL_PROJECT_PRODUCTION_URL
  ) {
    throw new Error("Non-production deployments require their own ADS_PUBLIC_ORIGIN.");
  }

  return publicOrigin;
};

export const deploymentConfig = (env) => {
  const isVercel = env.VERCEL === "1";
  const deploymentEnvironment = env.ADS_DEPLOYMENT_ENVIRONMENT || (isVercel ? "" : "development");

  if (!["production", "preview", "development"].includes(deploymentEnvironment)) {
    throw new Error("ADS_DEPLOYMENT_ENVIRONMENT must be production, preview or development.");
  }

  if (isVercel) {
    validateVercel(env, deploymentEnvironment);
  }

  const allowHttpLocalhost = env.ADS_ALLOW_HTTP_LOCALHOST === "1";

  if (isVercel && allowHttpLocalhost) {
    throw new Error("ADS_ALLOW_HTTP_LOCALHOST is unavailable on Vercel.");
  }

  const publicOrigin = configuredOrigin(env, {
    isVercel,
    deploymentEnvironment,
    allowHttpLocalhost,
  });

  return { deploymentEnvironment, isVercel, allowHttpLocalhost, publicOrigin };
};
