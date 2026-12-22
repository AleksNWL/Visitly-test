const fs = require('fs');
const path = require('path');

const file = path.resolve(__dirname, '../data/master-token.txt');
if (!fs.existsSync(file)) {
  console.error('Сначала выполните npm run seed');
  process.exit(1);
}
process.stdout.write(fs.readFileSync(file, 'utf8').trim() + '\n');
