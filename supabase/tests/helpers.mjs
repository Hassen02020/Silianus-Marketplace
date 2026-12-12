// Banc d'essai : PostgreSQL JETABLE EN MÉMOIRE (PGlite). Aucune base persistante, aucun réseau, données FICTIVES.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
const root = new URL('../', import.meta.url)
export const USERS = { super: '00000000-0000-0000-0000-000000000001', admin: '00000000-0000-0000-0000-000000000002', catalog: '00000000-0000-0000-0000-000000000003', orders: '00000000-0000-0000-0000-000000000004', commercial: '00000000-0000-0000-0000-000000000005', purchasing: '00000000-0000-0000-0000-000000000006', nobody: '00000000-0000-0000-0000-000000000009' }
const ROLE = { super: 'super_admin', admin: 'admin', catalog: 'catalog_manager', orders: 'order_manager', commercial: 'commercial_manager', purchasing: 'purchasing_manager' }
export async function freshDb({ seed = true } = {}) {
  const db = new PGlite()
  await db.exec(`create role anon nologin; create role authenticated nologin; create role service_role nologin;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated; grant usage on schema public to anon, authenticated;`)
  await db.exec(readFileSync(new URL('migrations/20261213000001_r2_fondations.sql', root), 'utf8'))
  await db.exec('grant usage on schema app to anon, authenticated; grant execute on function app.has_perm(text), app.staff_role() to anon, authenticated;')
  for (const id of Object.values(USERS)) await db.exec(`insert into auth.users values ('${id}');`)
  for (const [k, role] of Object.entries(ROLE)) await db.exec(`insert into staff_profiles values ('${USERS[k]}', 'Compte démo · ${k}', '${role}', true);`)
  if (seed) await db.exec(readFileSync(new URL('seed.sql', root), 'utf8'))
  return db
}
export const as = (db, who) => ({
  q: async (sql, params) => { await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub','${USERS[who]}',false);`); try { return (await db.query(sql, params)).rows } finally { await db.exec(`reset role; select set_config('request.jwt.claim.sub','',false);`) } },
  rpc: async (fn, params = []) => { const ph = params.map((_, i) => `$${i + 1}`).join(','); const rows = await as(db, who).q(`select public.${fn}(${ph}) as r`, params); return rows[0].r },
  fails: async (fn, params = []) => { try { await as(db, who).rpc(fn, params); return null } catch (e) { return e.message } },
})
export const anon = (db) => ({ q: async (sql) => { await db.exec(`set role anon; select set_config('request.jwt.claim.sub','',false);`); try { return (await db.query(sql)).rows } finally { await db.exec('reset role;') } } })
