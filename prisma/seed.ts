import { PrismaClient, BookingStatus, BookingSource, BookingAmountStatus } from '@prisma/client';

const prisma = new PrismaClient();
function moscowYmd(date = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}
function addDaysYmd(ymd: string, days: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

async function main() {
  // Explicit safeguard: never seed an arbitrary configured database.
  const url = new URL(process.env.DATABASE_URL || '');
  if (process.env.VISITLY_TEST_SEED !== 'true' || url.hostname !== 'db' || url.pathname !== '/visitly_test') {
    throw new Error('Refusing to seed: use the isolated Visitly-test Docker database.');
  }
  await prisma.$transaction(async tx => {
    for (const user of [
      { id: 1, firstName: 'Алина', lastName: 'Мастерова', username: 'alina_nails' },
      { id: 2, firstName: 'Марина', lastName: 'Тестова', username: 'marina_brows' },
    ]) {
      await tx.user.upsert({ where: { id: user.id }, create: user, update: {} });
    }
    for (const master of [
      { id: 1, userId: 1, name: 'Алина', username: 'alina_nails', slug: 'alina-nails', description: 'Маникюр и покрытие, тестовый мастер P0' },
      { id: 2, userId: 2, name: 'Марина', username: 'marina_brows', slug: 'marina-brows', description: 'Независимый тестовый мастер для проверки разграничения данных' },
    ]) {
      await tx.master.upsert({ where: { id: master.id }, create: master, update: {} });
    }
    const services = [
      { id: 1, masterId: 1, name: 'Маникюр', price: 180000, durationMinutes: 60, description: 'Классический маникюр без покрытия' },
      { id: 2, masterId: 1, name: 'Маникюр с покрытием', price: 250000, durationMinutes: 90, description: 'Маникюр + гель-лак' },
      { id: 3, masterId: 1, name: 'Педикюр', price: 280000, durationMinutes: 90 },
      { id: 4, masterId: 1, name: 'Снятие покрытия', price: 50000, durationMinutes: 30 },
      { id: 5, masterId: 1, name: 'Наращивание ногтей', price: 350000, durationMinutes: 120 },
      { id: 6, masterId: 2, name: 'Коррекция бровей', price: 120000, durationMinutes: 45 },
    ];
    for (const service of services) {
      await tx.service.upsert({ where: { id: service.id }, create: service, update: {} });
    }
    const clients = [
      { name: 'Анна Иванова', phone: '+79010000001', telegramUsername: 'anna_ivanova' },
      { name: 'Анна Петрова', phone: '+79010000002', telegramUsername: 'anna_petrova' },
      { name: 'Анна Смирнова', phone: '+79010000003', telegramUsername: 'anna_smirnova' },
      { name: 'Мария Козлова', phone: '+79010000004', telegramUsername: 'maria_k' },
      { name: 'Екатерина Орлова', phone: '+79010000005', telegramUsername: null },
      { name: 'Ольга Новикова', phone: '+79010000006', telegramUsername: 'olga_n' },
      { name: 'Дарья Соколова', phone: '+79010000007', telegramUsername: null },
      { name: 'Полина Тестова', phone: '+79010000008', telegramUsername: 'polina_test' },
    ];
    for (const [index, item] of clients.entries()) {
      const id = index + 1;
      await tx.client.upsert({
        where: { id },
        create: { id, ...item, masters: { connect: { id: id === 8 ? 2 : 1 } } },
        update: {},
      });
    }
    const today = moscowYmd();
    const bookings = [
      { ref: '9000000001', masterId: 1, clientId: 4, serviceId: 1, days: 1, hhmm: '11:00' },
      { ref: '9000000002', masterId: 1, clientId: 5, serviceId: 3, days: 1, hhmm: '17:00' },
      { ref: '9000000003', masterId: 1, clientId: 6, serviceId: 2, days: 2, hhmm: '12:00' },
      { ref: '9000000004', masterId: 2, clientId: 8, serviceId: 6, days: 1, hhmm: '11:00' },
    ];
    for (const b of bookings) {
      const service = services.find(s => s.id === b.serviceId)!;
      const start = new Date(`${addDaysYmd(today, b.days)}T${b.hhmm}:00+03:00`);
      const end = new Date(start.getTime() + service.durationMinutes * 60000);
      await tx.booking.upsert({
        where: { reference: b.ref },
        create: {
          reference: b.ref, clientId: b.clientId, masterId: b.masterId, startTime: start, endTime: end,
          status: BookingStatus.CONFIRMED, source: BookingSource.MASTER,
          actualAmount: service.price, amountStatus: BookingAmountStatus.AUTO,
          bookingServices: { create: [{
            serviceId: service.id, sortOrder: 0, name: service.name, durationMinutes: service.durationMinutes,
            price: service.price, description: service.description,
          }] },
        },
        update: {},
      });
    }
    // Explicit fixture IDs must not cause collisions in later automatic inserts.
    await tx.$executeRaw`SELECT setval(pg_get_serial_sequence('"User"', 'id'), GREATEST((SELECT MAX(id) FROM "User"), nextval(pg_get_serial_sequence('"User"', 'id'))))`;
    await tx.$executeRaw`SELECT setval(pg_get_serial_sequence('"Master"', 'id'), GREATEST((SELECT MAX(id) FROM "Master"), nextval(pg_get_serial_sequence('"Master"', 'id'))))`;
    await tx.$executeRaw`SELECT setval(pg_get_serial_sequence('"Client"', 'id'), GREATEST((SELECT MAX(id) FROM "Client"), nextval(pg_get_serial_sequence('"Client"', 'id'))))`;
    await tx.$executeRaw`SELECT setval(pg_get_serial_sequence('"Service"', 'id'), GREATEST((SELECT MAX(id) FROM "Service"), nextval(pg_get_serial_sequence('"Service"', 'id'))))`;
  });
  console.log('Seed OK: two test masters (1 and 2). Existing records were preserved.');
}
main().catch(err => { console.error(err); process.exitCode = 1; }).finally(() => prisma.$disconnect());
