import { Pool } from "pg";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client";
import "dotenv/config";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
	throw new Error("DATABASE_URL is not set");
}

const requiresSsl =
	process.env.RENDER === "true" || databaseUrl.includes("render.com");

const pool = new Pool({
	connectionString: databaseUrl,
	...(requiresSsl ? { ssl: { rejectUnauthorized: false } } : {}),
});
const adapter = new PrismaPg(pool);

export const prisma = new PrismaClient({ adapter } as any);
