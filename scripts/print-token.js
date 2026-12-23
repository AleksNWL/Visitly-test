// Token generator for the isolated test API, run inside the backend container.
const { PrismaClient } = require('@prisma/client');
const jwt = require('jsonwebtoken');
const prisma = new PrismaClient();
(async () => {
  const id = Number(process.argv[2] || 1);
  if (!Number.isSafeInteger(id) || id < 1 || !process.env.JWT_SECRET) throw new Error('Invalid master ID or missing test JWT secret');
  const master = await prisma.master.findUnique({ where: { id }, include: { user: true } });
  if (!master?.isActive || !master.user) throw new Error('Active test master not found');
  const token = jwt.sign({ sub: master.id, userId: master.user.id, telegramId: null, slug: master.slug, epoch: master.user.authEpoch }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '365d' });
  process.stdout.write(token + '\n');
})().catch(err => { console.error(err.message); process.exitCode = 1; }).finally(() => prisma.$disconnect());
