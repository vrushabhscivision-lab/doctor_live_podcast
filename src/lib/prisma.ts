import { PrismaMariaDb } from "@prisma/adapter-mariadb";

import { PrismaClient } from "@/generated/prisma/client";
import { getMysqlPoolConfig } from "@/lib/env";

// Both the adapter AND the client must live on globalThis.
// Next.js/Turbopack re-evaluates modules on every HMR reload.
// Without caching the adapter, each reload creates a fresh PrismaMariaDb pool
// that is never closed → MySQL hits max_connections (1040).
/** Bump when Prisma schema / pool config shape changes so HMR does not keep an old client. */
const PRISMA_CLIENT_CACHE_KEY = "prisma-client-v11-mariadb-object-ssl";

const g = globalThis as unknown as {
  prismaAdapter?: PrismaMariaDb;
  prismaClient?: PrismaClient;
  prismaClientCacheKey?: string;
};

if (!g.prismaAdapter || g.prismaClientCacheKey !== PRISMA_CLIENT_CACHE_KEY) {
  // Object config (not URL): mariadb driver ignores sslaccept= in connection strings,
  // which breaks DigitalOcean managed MySQL (pool timeout active=0 idle=0).
  g.prismaAdapter = new PrismaMariaDb(getMysqlPoolConfig());
}

if (!g.prismaClient || g.prismaClientCacheKey !== PRISMA_CLIENT_CACHE_KEY) {
  g.prismaClient = new PrismaClient({
    adapter: g.prismaAdapter,
    log: process.env.NODE_ENV === "production" ? ["error"] : ["error", "warn"],
  });
  g.prismaClientCacheKey = PRISMA_CLIENT_CACHE_KEY;
}

export const prisma = g.prismaClient;
