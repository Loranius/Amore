// Нові перепустки «Зони» (ADR-0303, поправка 15). Старі посилання й QR після
// цього не діють. Друкує два рядки: SQL для бази — у ньому лише хеші — і
// посилання на пульт. Посилання — секрет: у репозиторій, журнали й коміти воно
// не йде.
//   node scripts/zone-passes.mjs https://<адреса порталу>/
import { hashOf, keyFrom, passOf, STAGE_PASSES } from '../supabase/functions/_shared/zoneVault.ts';

const site = process.argv[2];
if (!site) throw new Error('zone-passes: потрібна адреса порталу');
const owner = keyFrom(crypto.getRandomValues(new Uint8Array(16)));
const rows = [['owner', await hashOf(owner)]];
for (const kind of STAGE_PASSES) rows.push([kind, await hashOf(await passOf(owner, kind))]);
console.log(`insert into public.zone_passes (kind, token_hash) values ${rows.map(([kind, hash]) => `('${kind}', '${hash}')`).join(', ')} on conflict (kind) do update set token_hash = excluded.token_hash;`);
console.log(new URL(`zone-pult.html#k=${owner}`, site).href);
