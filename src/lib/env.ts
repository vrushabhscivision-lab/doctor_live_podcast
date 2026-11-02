export type MysqlPoolConfig = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  connectionLimit: number;
  connectTimeout: number;
  acquireTimeout: number;
  allowPublicKeyRetrieval: boolean;
  ssl?: { rejectUnauthorized: boolean };
};

function mysqlEnv() {
  return {
    host: process.env.MYSQL_HOST,
    user: process.env.MYSQL_USER,
    password: process.env.MYSQL_PASSWORD,
    database: process.env.MYSQL_DB,
    port: process.env.MYSQL_PORT ?? "3306",
    sslEnabled: process.env.MYSQL_SSL === "true",
  };
}

function wantsSsl(searchParams: URLSearchParams, envSsl: boolean) {
  if (envSsl) return true;
  const sslaccept = searchParams.get("sslaccept");
  if (sslaccept === "accept_invalid_certs" || sslaccept === "strict") return true;
  if (searchParams.has("ssl") || searchParams.has("sslcert")) return true;
  return false;
}

export function getDatabaseUrl(): string {
  if (process.env.DATABASE_URL) {
    return process.env.DATABASE_URL;
  }

  const { host, user, password, database, port, sslEnabled } = mysqlEnv();

  if (!host || !user || !password || !database) {
    // During `next build` in CI/Docker, server modules can be evaluated while
    // collecting page data before runtime env vars exist. Return a placeholder
    // URL so the build can complete; runtime still requires real DB env vars.
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return "mysql://root:root@127.0.0.1:3306/app";
    }

    throw new Error(
      "Database is not configured. Set DATABASE_URL or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DB.",
    );
  }

  // Kept for tooling/scripts. Runtime pool uses getMysqlPoolConfig() instead —
  // the mariadb driver ignores Prisma's sslaccept= URL param.
  const ssl = sslEnabled ? "?sslaccept=accept_invalid_certs" : "";

  return `mysql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}${ssl}`;
}

/**
 * Object config for @prisma/adapter-mariadb.
 * DigitalOcean managed MySQL requires SSL; URL query flags like sslaccept are ignored
 * by the mariadb Node driver and show up as pool timeout (active=0 idle=0).
 */
export function getMysqlPoolConfig(): MysqlPoolConfig {
  const connectionLimit = Number(process.env.MYSQL_CONNECTION_LIMIT ?? "20");
  const connectTimeout = Number(process.env.MYSQL_CONNECT_TIMEOUT_MS ?? "10000");
  const acquireTimeout = Number(process.env.MYSQL_ACQUIRE_TIMEOUT_MS ?? "10000");

  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    const sslEnabled = wantsSsl(url.searchParams, process.env.MYSQL_SSL === "true");

    return {
      host: url.hostname,
      port: url.port ? Number(url.port) : 3306,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.replace(/^\//, ""),
      connectionLimit: Number.isFinite(connectionLimit) ? connectionLimit : 20,
      connectTimeout: Number.isFinite(connectTimeout) ? connectTimeout : 10_000,
      acquireTimeout: Number.isFinite(acquireTimeout) ? acquireTimeout : 10_000,
      allowPublicKeyRetrieval: true,
      ...(sslEnabled ? { ssl: { rejectUnauthorized: false } } : {}),
    };
  }

  const { host, user, password, database, port, sslEnabled } = mysqlEnv();

  if (!host || !user || !password || !database) {
    if (process.env.NEXT_PHASE === "phase-production-build") {
      return {
        host: "127.0.0.1",
        port: 3306,
        user: "root",
        password: "root",
        database: "app",
        connectionLimit: 5,
        connectTimeout: 1000,
        acquireTimeout: 1000,
        allowPublicKeyRetrieval: true,
      };
    }

    throw new Error(
      "Database is not configured. Set DATABASE_URL or MYSQL_HOST, MYSQL_USER, MYSQL_PASSWORD, and MYSQL_DB.",
    );
  }

  return {
    host,
    port: Number(port) || 3306,
    user,
    password,
    database,
    connectionLimit: Number.isFinite(connectionLimit) ? connectionLimit : 20,
    connectTimeout: Number.isFinite(connectTimeout) ? connectTimeout : 10_000,
    acquireTimeout: Number.isFinite(acquireTimeout) ? acquireTimeout : 10_000,
    allowPublicKeyRetrieval: true,
    ...(sslEnabled ? { ssl: { rejectUnauthorized: false } } : {}),
  };
}
