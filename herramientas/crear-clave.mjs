// Genera la huella (hash) de una contraseña para el super admin del panel.
//
//     node herramientas/crear-clave.mjs
//
// Te pide la contraseña (no se ve al escribirla) y muestra el texto que hay que pegar en
// Cloudflare Pages › Settings › Variables and secrets como SUPERADMIN_PASSWORD_HASH (tipo Secret).
// Usa PBKDF2-SHA256 con 100.000 vueltas, igual que el panel (lib/panel.js).
// También sugiere un SESSION_SECRET al azar.
import crypto from 'node:crypto';
import readline from 'node:readline';

function preguntar(texto) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    const escribir = rl._writeToOutput.bind(rl);
    rl._writeToOutput = (s) => { if (s.includes(texto)) escribir(s); else escribir(s.replace(/[^\r\n]/g, '•')); };
    rl.question(texto, (r) => { rl.close(); process.stdout.write('\n'); ok(r); });
  });
}

const clave = process.argv[2] || await preguntar('Contraseña nueva (mínimo 10 caracteres): ');
if (clave.length < 10) { console.error('La contraseña tiene que tener al menos 10 caracteres.'); process.exit(1); }
if (!process.argv[2]) {
  const otra = await preguntar('Repetila: ');
  if (otra !== clave) { console.error('No coinciden.'); process.exit(1); }
}
const sal = crypto.randomBytes(16).toString('hex');
const huella = crypto.pbkdf2Sync(clave, Buffer.from(sal, 'hex'), 100000, 32, 'sha256').toString('hex');
console.log('\nSUPERADMIN_PASSWORD_HASH =');
console.log(`pbkdf2$100000$${sal}$${huella}`);
console.log('\nSESSION_SECRET (si todavía no tenés uno) =');
console.log(crypto.randomBytes(32).toString('hex'));
console.log('\nCargalos como "Secret" en Cloudflare Pages › Settings › Variables and secrets (Production).');
