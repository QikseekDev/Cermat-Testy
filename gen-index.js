// Vytvoří public/cermat/index.json se seznamem všech PDF ve složce (Vercel nezobrazuje výpis složky).
const fs = require('fs'), path = require('path');
const dir = path.join(__dirname, '..', 'public', 'cermat');
fs.mkdirSync(dir, { recursive: true });
const files = fs.readdirSync(dir).filter(f => /\.pdf$/i.test(f)).sort();
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify(files, null, 2));
console.log('cermat/index.json:', files.length, 'souborů');
