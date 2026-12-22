import { PrismaClient, BookingStatus, BookingSource, BookingAmountStatus } from '@prisma/client';
import * as jwt from 'jsonwebtoken';
import * as fs from 'fs';
import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config({ path: path.resolve(__dirname, '../backend/.env') });

const prisma = new PrismaClient();

function moscowYmd(date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Moscow',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function moscowLocalToUtc(ymd: string, hhmm: string): Date {
  return new Date(`${ymd}T${hhmm}:00+03:00`);
}

function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function reference(): string {
  return String(Math.floor(1_000_000_000 + Math.random() * 9_000_000_000));
}

async function main() {
  const jwtSecret = process.env.JWT_SECRET || 'visitly-p0-mock-jwt-secret-min-32ch';

  await prisma.bookingService.deleteMany();
  await prisma.booking.deleteMany();
  await prisma.service.deleteMany();
  await prisma.client.deleteMany();
  await prisma.master.deleteMany();
  await prisma.user.deleteMany();

  const user = await prisma.user.create({
    data: {
      id: 1,
      firstName: 'Алина',
      lastName: 'Мастерова',
      username: 'alina_nails',
      phone: '+79001112233',
    },
  });

  const master = await prisma.master.create({
    data: {
      id: 1,
      userId: user.id,
      name: 'Алина',
      username: 'alina_nails',
      slug: 'alina-nails',
      description: 'Маникюр и покрытие, тестовый мастер P0',
      timezone: 'Europe/Moscow',
      currency: 'RUB',
    },
  });

  const services = await Promise.all([
    prisma.service.create({
      data: {
        id: 1,
        masterId: master.id,
        name: 'Маникюр',
        price: 180000,
        durationMinutes: 60,
        description: 'Классический маникюр без покрытия',
      },
    }),
    prisma.service.create({
      data: {
        id: 2,
        masterId: master.id,
        name: 'Маникюр с покрытием',
        price: 250000,
        durationMinutes: 90,
        description: 'Маникюр + гель-лак',
      },
    }),
    prisma.service.create({
      data: {
        id: 3,
        masterId: master.id,
        name: 'Педикюр',
        price: 280000,
        durationMinutes: 90,
      },
    }),
    prisma.service.create({
      data: {
        id: 4,
        masterId: master.id,
        name: 'Снятие покрытия',
        price: 50000,
        durationMinutes: 30,
      },
    }),
    prisma.service.create({
      data: {
        id: 5,
        masterId: master.id,
        name: 'Наращивание ногтей',
        price: 350000,
        durationMinutes: 120,
      },
    }),
  ]);

  const manicureCoat = services[1];

  const clientsData = [
    { name: 'Анна Иванова', phone: '+79010000001', telegramUsername: 'anna_ivanova' },
    { name: 'Анна Петрова', phone: '+79010000002', telegramUsername: 'anna_petrova' },
    { name: 'Анна Смирнова', phone: '+79010000003', telegramUsername: 'anna_smirnova' },
    { name: 'Мария Козлова', phone: '+79010000004', telegramUsername: 'maria_k' },
    { name: 'Екатерина Орлова', phone: '+79010000005', telegramUsername: null },
    { name: 'Ольга Новикова', phone: '+79010000006', telegramUsername: 'olga_n' },
    { name: 'Дарья Соколова', phone: '+79010000007', telegramUsername: null },
  ];

  const clients = [];
  for (const [index, item] of clientsData.entries()) {
    const client = await prisma.client.create({ data: { id: index + 1, ...item } });
    await prisma.master.update({
      where: { id: master.id },
      data: { clients: { connect: { id: client.id } } },
    });
    clients.push(client);
  }

  const today = moscowYmd();
  const tomorrow = addDaysYmd(today, 1);
  const dayAfter = addDaysYmd(today, 2);

  const demoBookings = [
    {
      client: clients[3],
      service: services[0],
      ymd: tomorrow,
      hhmm: '11:00',
    },
    {
      client: clients[4],
      service: services[2],
      ymd: tomorrow,
      hhmm: '17:00',
    },
    {
      client: clients[5],
      service: manicureCoat,
      ymd: dayAfter,
      hhmm: '12:00',
    },
  ];

  for (const item of demoBookings) {
    const start = moscowLocalToUtc(item.ymd, item.hhmm);
    const end = addMinutes(start, item.service.durationMinutes);
    await prisma.booking.create({
      data: {
        reference: reference(),
        clientId: item.client.id,
        masterId: master.id,
        startTime: start,
        endTime: end,
        status: BookingStatus.CONFIRMED,
        source: BookingSource.MASTER,
        actualAmount: item.service.price,
        amountStatus: BookingAmountStatus.AUTO,
        bookingServices: {
          create: [
            {
              serviceId: item.service.id,
              sortOrder: 0,
              name: item.service.name,
              durationMinutes: item.service.durationMinutes,
              price: item.service.price,
              description: item.service.description,
            },
          ],
        },
      },
    });
  }

  const token = jwt.sign(
    {
      sub: master.id,
      userId: user.id,
      telegramId: null,
      slug: master.slug,
      epoch: 0,
    },
    jwtSecret,
    { expiresIn: (process.env.JWT_EXPIRES_IN || '365d') as jwt.SignOptions['expiresIn'] },
  );

  const dataDir = path.resolve(__dirname, '../data');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'master-token.txt'), token, 'utf8');

  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"User"', 'id'), 1)`);
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Master"', 'id'), 1)`);
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Client"', 'id'), 7)`);
  await prisma.$executeRawUnsafe(`SELECT setval(pg_get_serial_sequence('"Service"', 'id'), 5)`);

  console.log('Seed OK');
  console.log(`Master: ${master.name} id=${master.id} slug=${master.slug}`);
  console.log(`Clients: ${clients.length}`);
  console.log(`Services: ${services.length}`);
  console.log(`MASTER TOKEN:\n${token}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
