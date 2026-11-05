// One shared database connection. Every file imports `prisma` from here.
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export const toId = (value) => (Number.isInteger(Number(value)) && value !== '' && value !== null ? Number(value) : 0);