import { createHash, randomBytes } from 'node:crypto';
const code=randomBytes(24).toString('base64url');
console.log('Código (entregue em canal seguro): '+code);
console.log('Verificador (coluna E no Sheets): '+createHash('sha256').update(code).digest('hex'));
