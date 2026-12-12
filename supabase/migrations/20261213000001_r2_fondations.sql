-- SILIANUS — Migration R2 « fondations » (PostgreSQL 15+, cible Supabase). NE PAS APPLIQUER avant la décision de création de l'organisation Supabase indépendante.
-- Aucune donnée réelle, aucun secret. Les données d'essai sont dans supabase/seed.sql (fictives, staging uniquement).
-- SILIANUS — SCHÉMA PROPOSÉ, LOT R2 « FONDATIONS » (PostgreSQL 15+, cible : Supabase). NON EXÉCUTÉ sur une base réelle.
-- Contenu : types, référentiels, RBAC, fournisseurs, catalogue, réglages, journal d'audit append-only, RLS.
-- Conventions : montants en MILLIMES (bigint, 1 TND = 1000) ; horodatages timestamptz (UTC) ; identifiants uuid ; tables métier en schéma public (RLS obligatoire),
-- fonctions internes en schéma app (non exposé). Aucune donnée réelle : les jeux d'essai sont fictifs.

create schema if not exists app;

-- ---------- Types ----------
create type staff_role      as enum ('super_admin', 'admin', 'catalog_manager', 'order_manager', 'commercial_manager', 'purchasing_manager');
create type supplier_status as enum ('pending', 'approved', 'rejected', 'suspended');
create type product_status  as enum ('draft', 'pending_review', 'published', 'archived');
create type evidence_kind   as enum ('producer_card', 'raw_material', 'local_attestation', 'sanitary', 'forest_lot');

-- ---------- Référentiels ----------
create table governorates (
  id           text primary key check (id ~ '^[a-z-]{2,24}$'),
  name_fr      text not null, name_ar text not null,
  shipping_fee bigint not null check (shipping_fee >= 0)            -- frais de livraison standard (millimes)
);
create table categories (
  id       text primary key check (id ~ '^[a-z0-9-]{2,24}$'),
  name_fr  text not null check (length(name_fr) between 2 and 60),
  name_ar  text not null check (length(name_ar) between 2 and 60),
  active   boolean not null default true,
  position int not null default 1 check (position between 1 and 99)
);
create table settings (                                             -- ligne unique
  id                        boolean primary key default true check (id),
  store_name                text not null,
  free_shipping_from        bigint not null default 0 check (free_shipping_from >= 0),
  cod_enabled               boolean not null default true,
  online_payments_enabled   boolean not null default false check (online_payments_enabled = false),   -- verrou : aucun prestataire validé
  updated_at                timestamptz not null default now()
);

-- ---------- Identité et droits (RBAC côté serveur) ----------
-- auth.users est géré par Supabase Auth. Un compte « staff » a une ligne ici ; les clients (lot R4) sont dans une autre table.
create table staff_profiles (
  user_id    uuid primary key references auth.users (id) on delete restrict,
  full_name  text not null check (length(full_name) between 2 and 120),
  role       staff_role not null,
  active     boolean not null default true,
  created_at timestamptz not null default now()
);
create table role_permissions (
  role       staff_role not null,
  permission text not null check (permission ~ '^[a-z]+\.[a-z]+$'),
  primary key (role, permission)
);
create function app.has_perm(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.staff_profiles s join public.role_permissions r on r.role = s.role
    where s.user_id = (select auth.uid()) and s.active and r.permission = p)
$$;
create function app.staff_role() returns staff_role
language sql stable security definer set search_path = '' as $$
  select s.role from public.staff_profiles s where s.user_id = (select auth.uid()) and s.active
$$;

-- ---------- Journal d'audit (ajout seul) ----------
create table audit_log (
  id        bigint generated always as identity primary key,
  at        timestamptz not null default now(),
  actor_id  uuid,                                                   -- null = système
  actor_role staff_role,
  action    text not null,
  entity    text not null,
  entity_id text,
  outcome   text not null check (outcome in ('ok', 'denied')),
  summary   text not null,
  before    jsonb, after jsonb                                      -- jamais de donnée personnelle de client : identifiants seulement
);
create function app.forbid_change() returns trigger language plpgsql as $$
begin raise exception 'table % en ajout seul : % interdit', tg_table_name, tg_op using errcode = '42501'; end $$;
create trigger audit_log_immutable before update or delete on audit_log for each row execute function app.forbid_change();
create trigger audit_log_no_truncate before truncate on audit_log for each statement execute function app.forbid_change();
create function app.audit(p_action text, p_entity text, p_entity_id text, p_summary text, p_before jsonb default null, p_after jsonb default null, p_outcome text default 'ok')
returns void language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, actor_role, action, entity, entity_id, outcome, summary, before, after)
  values ((select auth.uid()), app.staff_role(), p_action, p_entity, p_entity_id, p_outcome, p_summary, p_before, p_after)
$$;

-- ---------- Fournisseurs (modèle de revente : achat auprès de fournisseurs qualifiés) ----------
create table suppliers (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[A-Z0-9-]{2,20}$'),
  name        text not null check (length(name) between 2 and 120),
  governorate_id text references governorates (id),
  status      supplier_status not null default 'pending',
  applied_on  date not null default current_date,
  review_note text, reviewed_by uuid references staff_profiles (user_id), reviewed_at timestamptz,
  created_at  timestamptz not null default now()
);
create table supplier_documents (
  id           uuid primary key default gen_random_uuid(),
  supplier_id  uuid not null references suppliers (id) on delete cascade,
  kind         evidence_kind not null,
  provided     boolean not null default false,
  reference    text, issued_on date, expires_on date,
  storage_path text,                                                -- fichier dans un bucket PRIVÉ (lot R3) ; jamais d'URL publique
  unique (supplier_id, kind)
);

-- ---------- Catalogue ----------
create table products (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  category_id  text not null references categories (id),
  supplier_id  uuid not null references suppliers (id),             -- fournisseur habituel
  name_fr      text not null check (length(name_fr) between 2 and 120),
  name_ar      text not null check (length(name_ar) between 2 and 120),
  status       product_status not null default 'draft',
  origin_place text references governorates (id),
  created_at   timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table product_formats (
  id        uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (id) on delete cascade,
  code      text not null check (code ~ '^[a-z0-9]{1,8}$'),
  label_fr  text not null, label_ar text not null,
  price     bigint not null check (price between 100 and 10000000),   -- millimes
  position  int not null default 1,
  unique (product_id, code)
);
create table product_origin_evidence (
  id         uuid primary key default gen_random_uuid(),
  product_id uuid not null references products (id) on delete cascade,
  kind       evidence_kind not null,
  reference  text not null check (length(reference) between 3 and 60),
  issued_on  date not null,
  issuer_fr  text not null, issuer_ar text not null,
  is_demo    boolean not null default true
);
create index on products (category_id); create index on products (supplier_id); create index on product_formats (product_id); create index on product_origin_evidence (product_id);

-- ---------- RLS : refus par défaut ----------
do $$ declare t text; begin
  foreach t in array array['governorates','categories','settings','staff_profiles','role_permissions','audit_log','suppliers','supplier_documents','products','product_formats','product_origin_evidence'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop; end $$;

-- Lecture publique (boutique) : colonnes explicites seulement, produits publiés seulement. supplier_id n'est JAMAIS exposé au public.
grant select on governorates, categories to anon, authenticated;
create policy ref_read_gov on governorates for select using (true);
create policy ref_read_cat on categories   for select using (active);
grant select (id, slug, category_id, name_fr, name_ar, origin_place, status) on products to anon, authenticated;
create policy catalog_public on products for select to anon using (status = 'published');
grant select (id, product_id, code, label_fr, label_ar, price, position) on product_formats to anon, authenticated;
create policy formats_public on product_formats for select to anon using (exists (select 1 from products p where p.id = product_id and p.status = 'published'));
grant select (id, product_id, kind, reference, issued_on, issuer_fr, issuer_ar, is_demo) on product_origin_evidence to anon, authenticated;
create policy evidence_public on product_origin_evidence for select to anon using (exists (select 1 from products p where p.id = product_id and p.status = 'published'));

-- Lecture interne : permission requise. AUCUNE politique d'écriture : toute écriture passe par des fonctions (security definer) qui vérifient la permission et journalisent.
grant select on suppliers, supplier_documents, role_permissions, settings, staff_profiles, audit_log to authenticated;
grant select on products, product_formats, product_origin_evidence to authenticated;
create policy staff_read_self       on staff_profiles for select to authenticated using (user_id = (select auth.uid()) or app.has_perm('users.manage'));
create policy perms_read            on role_permissions for select to authenticated using (app.has_perm('users.manage') or app.staff_role() = role);
create policy suppliers_read        on suppliers for select to authenticated using (app.has_perm('suppliers.view'));
create policy supplier_docs_read    on supplier_documents for select to authenticated using (app.has_perm('suppliers.view'));
create policy settings_read         on settings for select to authenticated using (app.has_perm('settings.view'));
create policy audit_read            on audit_log for select to authenticated using (app.has_perm('audit.view'));
create policy products_staff_read   on products for select to authenticated using (app.has_perm('products.view'));
create policy formats_staff_read    on product_formats for select to authenticated using (app.has_perm('products.view'));
create policy evidence_staff_read   on product_origin_evidence for select to authenticated using (app.has_perm('products.view'));

-- ---------- Écritures R2 (exemples d'API : fonctions seulement) ----------
-- Convention d'API : un REFUS DE DROIT est journalisé PUIS renvoyé comme résultat {ok:false,code:'forbidden'} (une exception annulerait la transaction, donc le journal).
-- Les erreurs de validation métier lèvent une exception (aucune écriture) ; elles ne sont pas journalisées.
create function public.review_supplier(p_id uuid, p_decision text, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.suppliers%rowtype;
begin
  if not app.has_perm('suppliers.review') then perform app.audit('suppliers.review', 'supplier', p_id::text, 'permission suppliers.review requise', null, null, 'denied'); return jsonb_build_object('ok', false, 'code', 'forbidden'); end if;
  select * into s from public.suppliers where id = p_id for update;
  if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
  if s.status <> 'pending' then raise exception 'seule une demande en attente peut être examinée' using errcode = '23514'; end if;
  if p_decision not in ('approve', 'reject') then raise exception 'décision invalide' using errcode = '22023'; end if;
  if p_decision = 'approve' and exists (select 1 from unnest(array['producer_card','sanitary']::public.evidence_kind[]) k
       where not exists (select 1 from public.supplier_documents d where d.supplier_id = p_id and d.kind = k and d.provided)) then
    raise exception 'qualification impossible : documents manquants' using errcode = '23514'; end if;
  if p_decision = 'reject' and coalesce(length(trim(p_reason)), 0) < 10 then raise exception 'motif de refus (10 caractères minimum)' using errcode = '22023'; end if;
  update public.suppliers set status = case p_decision when 'approve' then 'approved'::public.supplier_status else 'rejected'::public.supplier_status end,
    review_note = nullif(trim(p_reason), ''), reviewed_by = (select auth.uid()), reviewed_at = now() where id = p_id;
  perform app.audit('suppliers.review', 'supplier', p_id::text, 'décision ' || p_decision, jsonb_build_object('status', s.status), jsonb_build_object('decision', p_decision));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.review_supplier(uuid, text, text) from public, anon;
grant execute on function public.review_supplier(uuid, text, text) to authenticated;


-- =====================================================================================================================
-- Fonctions d'aide (validation) — équivalents SQL des validateurs de src/admin/api.ts (str, int, oneOf)
-- =====================================================================================================================
create function app.req_text(v text, f text, lo int, hi int) returns text language plpgsql immutable set search_path = '' as $$
declare t text := btrim(v);
begin
  if t is null or length(t) < lo or length(t) > hi then raise exception '% : entre % et % caractères', f, lo, hi using errcode = '22023'; end if;
  if t ~ '[<>]' then raise exception '% : les caractères < et > sont interdits', f using errcode = '22023'; end if;
  return t;
end $$;
-- Refus de droit : journalise PUIS renvoie un résultat (une exception annulerait aussi le journal).
create function app.deny(p_action text, p_entity text, p_id text, p_perm text) returns jsonb language plpgsql security definer set search_path = '' as $$
begin perform app.audit(p_action, p_entity, p_id, 'permission ' || p_perm || ' requise', null, null, 'denied'); return jsonb_build_object('ok', false, 'code', 'forbidden'); end $$;
revoke all on function app.req_text(text, text, int, int) from public, anon, authenticated;
revoke all on function app.deny(text, text, text, text) from public, anon, authenticated;

-- =====================================================================================================================
-- API R2 (RPC) — équivalents de : categories.save, suppliers.*, products.*, shipping.setFee, settings.save, users.*
-- Chaque fonction : (1) permission, (2) validation, (3) écriture, (4) audit. Toutes réservées au rôle « authenticated ».
-- =====================================================================================================================
create function public.save_category(p_id text, p_name_fr text, p_name_ar text, p_active boolean, p_position int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.categories%rowtype; nf text; na text;
begin
  if not app.has_perm('categories.edit') then return app.deny('categories.save', 'category', p_id, 'categories.edit'); end if;
  nf := app.req_text(p_name_fr, 'name_fr', 2, 60); na := app.req_text(p_name_ar, 'name_ar', 2, 60);
  if p_id is null or p_id !~ '^[a-z0-9-]{2,24}$' then raise exception 'id : a-z 0-9 -' using errcode = '22023'; end if;
  if p_position is null or p_position not between 1 and 99 then raise exception 'position : entier entre 1 et 99' using errcode = '22023'; end if;
  select * into c from public.categories where id = p_id for update;
  if found then
    if c.active and not p_active and exists (select 1 from public.products where category_id = p_id and status = 'published') then raise exception 'désactivation impossible : des produits publiés utilisent cette catégorie' using errcode = '23514'; end if;
    update public.categories set name_fr = nf, name_ar = na, active = p_active, position = p_position where id = p_id;
    perform app.audit('categories.save', 'category', p_id, 'catégorie modifiée', to_jsonb(c), jsonb_build_object('name_fr', nf, 'active', p_active));
  else
    insert into public.categories (id, name_fr, name_ar, active, position) values (p_id, nf, na, p_active, p_position);
    perform app.audit('categories.save', 'category', p_id, 'catégorie créée');
  end if;
  return jsonb_build_object('ok', true);
end $$;

create function public.save_supplier(p_id uuid, p_code text, p_name text, p_governorate text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare nm text; sid uuid := p_id;
begin
  if not app.has_perm('suppliers.review') then return app.deny('suppliers.save', 'supplier', coalesce(p_id::text, '-'), 'suppliers.review'); end if;
  nm := app.req_text(p_name, 'name', 2, 120);
  if p_code is null or p_code !~ '^[A-Z0-9-]{2,20}$' then raise exception 'code : A-Z 0-9 -' using errcode = '22023'; end if;
  if sid is null then
    insert into public.suppliers (code, name, governorate_id) values (p_code, nm, p_governorate) returning id into sid;   -- statut « pending » : la qualification est une décision distincte
    perform app.audit('suppliers.save', 'supplier', sid::text, 'fournisseur créé (en attente de qualification)');
  else
    perform 1 from public.suppliers where id = sid for update; if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
    update public.suppliers set code = p_code, name = nm, governorate_id = p_governorate where id = sid;
    perform app.audit('suppliers.save', 'supplier', sid::text, 'fournisseur modifié');
  end if;
  return jsonb_build_object('ok', true, 'id', sid);
end $$;

create function public.set_supplier_document(p_supplier uuid, p_kind public.evidence_kind, p_provided boolean, p_reference text, p_issued_on date, p_expires_on date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_perm('suppliers.review') then return app.deny('suppliers.document', 'supplier', p_supplier::text, 'suppliers.review'); end if;
  perform 1 from public.suppliers where id = p_supplier; if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
  if p_provided and (p_reference is null or length(btrim(p_reference)) < 3) then raise exception 'référence du justificatif requise (3 caractères minimum)' using errcode = '22023'; end if;
  if p_expires_on is not null and p_issued_on is not null and p_expires_on < p_issued_on then raise exception 'expiration antérieure à l''émission' using errcode = '22023'; end if;
  insert into public.supplier_documents (supplier_id, kind, provided, reference, issued_on, expires_on)
    values (p_supplier, p_kind, p_provided, case when p_reference is null then null else app.req_text(p_reference, 'reference', 3, 60) end, p_issued_on, p_expires_on)
    on conflict (supplier_id, kind) do update set provided = excluded.provided, reference = excluded.reference, issued_on = excluded.issued_on, expires_on = excluded.expires_on;
  perform app.audit('suppliers.document', 'supplier', p_supplier::text, 'justificatif ' || p_kind || ' : ' || case when p_provided then 'fourni' else 'absent' end);
  return jsonb_build_object('ok', true);
end $$;

create function public.suspend_supplier(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.suppliers%rowtype; n int;
begin
  if not app.has_perm('suppliers.review') then return app.deny('suppliers.suspend', 'supplier', p_id::text, 'suppliers.review'); end if;
  select * into s from public.suppliers where id = p_id for update; if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
  if s.status <> 'approved' then raise exception 'seul un fournisseur qualifié peut être suspendu' using errcode = '23514'; end if;
  p_reason := app.req_text(p_reason, 'reason', 10, 300);
  update public.suppliers set status = 'suspended', review_note = p_reason, reviewed_by = (select auth.uid()), reviewed_at = now() where id = p_id;
  update public.products set status = 'draft', updated_at = now() where supplier_id = p_id and status = 'published';   -- plus aucun produit publié d'un fournisseur suspendu
  get diagnostics n = row_count;
  perform app.audit('suppliers.suspend', 'supplier', p_id::text, 'suspendu (' || p_reason || ') ; ' || n || ' produit(s) dépublié(s)', jsonb_build_object('status', s.status), jsonb_build_object('status', 'suspended'));
  return jsonb_build_object('ok', true, 'unpublished', n);
end $$;

create function public.reinstate_supplier(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.suppliers%rowtype;
begin
  if not app.has_perm('suppliers.review') then return app.deny('suppliers.reinstate', 'supplier', p_id::text, 'suppliers.review'); end if;
  select * into s from public.suppliers where id = p_id for update; if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
  if s.status <> 'suspended' then raise exception 'seul un fournisseur suspendu peut être réactivé' using errcode = '23514'; end if;
  update public.suppliers set status = 'approved', reviewed_by = (select auth.uid()), reviewed_at = now() where id = p_id;
  perform app.audit('suppliers.reinstate', 'supplier', p_id::text, 'réactivé (produits à republier manuellement)');
  return jsonb_build_object('ok', true);
end $$;

-- formats : [{code,label_fr,label_ar,price}] (1 à 6) ; prix en millimes
create function public.save_product(p_id uuid, p_slug text, p_category text, p_supplier uuid, p_name_fr text, p_name_ar text, p_formats jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare pid uuid := p_id; nf text; na text; f jsonb; i int := 0; codes text[] := '{}';
begin
  if not app.has_perm('products.edit') then return app.deny('products.save', 'product', coalesce(p_id::text, '-'), 'products.edit'); end if;
  nf := app.req_text(p_name_fr, 'name_fr', 2, 120); na := app.req_text(p_name_ar, 'name_ar', 2, 120);
  perform 1 from public.categories where id = p_category and active; if not found then raise exception 'catégorie active introuvable' using errcode = 'P0002'; end if;
  perform 1 from public.suppliers where id = p_supplier; if not found then raise exception 'fournisseur introuvable' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_formats) <> 'array' or jsonb_array_length(p_formats) not between 1 and 6 then raise exception 'formats : 1 à 6 formats' using errcode = '22023'; end if;
  for f in select * from jsonb_array_elements(p_formats) loop
    if f->>'code' !~ '^[a-z0-9]{1,8}$' then raise exception 'formats.%.code : a-z 0-9 (8 max)', i using errcode = '22023'; end if;
    if f->>'code' = any(codes) then raise exception 'formats : codes en double' using errcode = '22023'; end if; codes := codes || (f->>'code');
    perform app.req_text(f->>'label_fr', 'label_fr', 1, 40); perform app.req_text(f->>'label_ar', 'label_ar', 1, 40);
    if (f->>'price') is null or (f->>'price') !~ '^[0-9]+$' or (f->>'price')::bigint not between 100 and 10000000 then raise exception 'formats.%.price : entier de 100 à 10000000 (millimes)', i using errcode = '22023'; end if;
    i := i + 1;
  end loop;
  if pid is null then
    if p_slug is null or p_slug !~ '^[a-z0-9-]{2,60}$' then raise exception 'slug : a-z 0-9 -' using errcode = '22023'; end if;
    insert into public.products (slug, category_id, supplier_id, name_fr, name_ar) values (p_slug, p_category, p_supplier, nf, na) returning id into pid;   -- toujours en brouillon
    perform app.audit('products.save', 'product', pid::text, 'produit créé (brouillon)');
  else
    perform 1 from public.products where id = pid for update; if not found then raise exception 'produit introuvable' using errcode = 'P0002'; end if;
    update public.products set category_id = p_category, supplier_id = p_supplier, name_fr = nf, name_ar = na, updated_at = now() where id = pid;
    delete from public.product_formats where product_id = pid;
    perform app.audit('products.save', 'product', pid::text, 'produit modifié');
  end if;
  i := 0;
  for f in select * from jsonb_array_elements(p_formats) loop
    i := i + 1; insert into public.product_formats (product_id, code, label_fr, label_ar, price, position) values (pid, f->>'code', f->>'label_fr', f->>'label_ar', (f->>'price')::bigint, i);
  end loop;
  return jsonb_build_object('ok', true, 'id', pid);
end $$;

create function public.set_product_status(p_id uuid, p_to public.product_status) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.products%rowtype; s public.suppliers%rowtype;
begin
  if not app.has_perm('products.edit') then return app.deny('products.setStatus', 'product', p_id::text, 'products.edit'); end if;
  if p_to = 'published' and not app.has_perm('products.publish') then return app.deny('products.setStatus', 'product', p_id::text, 'products.publish'); end if;
  select * into p from public.products where id = p_id for update; if not found then raise exception 'produit introuvable' using errcode = 'P0002'; end if;
  if p_to = p.status then raise exception 'statut inchangé' using errcode = '23514'; end if;
  if p_to = 'pending_review' and p.status <> 'draft' then raise exception 'seul un brouillon peut être soumis à la revue' using errcode = '23514'; end if;
  if p_to = 'published' then
    select * into s from public.suppliers where id = p.supplier_id;
    if s.status <> 'approved' then raise exception 'publication impossible : fournisseur non qualifié (%)', s.status using errcode = '23514'; end if;
    if not exists (select 1 from public.product_formats where product_id = p_id and price > 0) then raise exception 'publication impossible : aucun prix' using errcode = '23514'; end if;
    if not exists (select 1 from public.categories where id = p.category_id and active) then raise exception 'publication impossible : catégorie inactive' using errcode = '23514'; end if;
  end if;
  update public.products set status = p_to, updated_at = now() where id = p_id;
  perform app.audit('products.setStatus', 'product', p_id::text, 'statut ' || p.status || ' → ' || p_to, jsonb_build_object('status', p.status), jsonb_build_object('status', p_to));
  return jsonb_build_object('ok', true);
end $$;

-- justificatifs d'origine : [{kind,reference,issued_on,issuer_fr,issuer_ar}] (12 max) ; le statut « vérifié » reste CALCULÉ (jamais saisi)
create function public.set_product_origin(p_id uuid, p_place text, p_evidence jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e jsonb; n int;
begin
  if not app.has_perm('products.origin') then return app.deny('products.setOrigin', 'product', p_id::text, 'products.origin'); end if;
  perform 1 from public.products where id = p_id for update; if not found then raise exception 'produit introuvable' using errcode = 'P0002'; end if;
  if jsonb_typeof(p_evidence) <> 'array' or jsonb_array_length(p_evidence) > 12 then raise exception 'evidence : liste de 12 justificatifs maximum' using errcode = '22023'; end if;
  update public.products set origin_place = p_place, updated_at = now() where id = p_id;     -- la clé étrangère refuse un gouvernorat inconnu
  delete from public.product_origin_evidence where product_id = p_id;
  for e in select * from jsonb_array_elements(p_evidence) loop
    insert into public.product_origin_evidence (product_id, kind, reference, issued_on, issuer_fr, issuer_ar, is_demo)
      values (p_id, (e->>'kind')::public.evidence_kind, app.req_text(e->>'reference', 'reference', 3, 60), (e->>'issued_on')::date, app.req_text(e->>'issuer_fr', 'issuer_fr', 2, 80), app.req_text(e->>'issuer_ar', 'issuer_ar', 2, 80), coalesce((e->>'is_demo')::boolean, true));
  end loop;
  get diagnostics n = row_count;
  perform app.audit('products.setOrigin', 'product', p_id::text, 'origine : ' || coalesce(p_place, 'non renseignée') || ' (' || jsonb_array_length(p_evidence) || ' justificatif(s))');
  return jsonb_build_object('ok', true);
end $$;

create function public.set_shipping_fee(p_gov text, p_fee bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b bigint;
begin
  if not app.has_perm('shipping.edit') then return app.deny('shipping.setFee', 'shipping', p_gov, 'shipping.edit'); end if;
  if p_fee is null or p_fee not between 0 and 100000 then raise exception 'fee : entier de 0 à 100000 (millimes)' using errcode = '22023'; end if;
  select shipping_fee into b from public.governorates where id = p_gov for update; if not found then raise exception 'gouvernorat introuvable' using errcode = 'P0002'; end if;
  update public.governorates set shipping_fee = p_fee where id = p_gov;
  perform app.audit('shipping.setFee', 'shipping', p_gov, 'frais ' || b || ' → ' || p_fee || ' millimes', to_jsonb(b), to_jsonb(p_fee));
  return jsonb_build_object('ok', true);
end $$;

create function public.save_settings(p_free_shipping_from bigint, p_cod_enabled boolean, p_online_payments boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare b public.settings%rowtype;
begin
  if not app.has_perm('settings.edit') then return app.deny('settings.save', 'settings', '-', 'settings.edit'); end if;
  if p_online_payments is true then raise exception 'le paiement en ligne ne peut pas être activé : aucun prestataire validé' using errcode = '23514'; end if;
  if p_free_shipping_from is null or p_free_shipping_from not between 0 and 10000000 then raise exception 'free_shipping_from : entier de 0 à 10000000' using errcode = '22023'; end if;
  select * into b from public.settings for update;
  update public.settings set free_shipping_from = p_free_shipping_from, cod_enabled = coalesce(p_cod_enabled, false), updated_at = now();
  perform app.audit('settings.save', 'settings', '-', 'paramètres modifiés', to_jsonb(b), jsonb_build_object('free_shipping_from', p_free_shipping_from, 'cod_enabled', p_cod_enabled));
  return jsonb_build_object('ok', true);
end $$;

-- Personnel : création d'un profil pour un compte d'authentification EXISTANT (l'invitation se fait côté fournisseur d'authentification, jamais ici)
create function public.create_staff_profile(p_user uuid, p_full_name text, p_role public.staff_role) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if not app.has_perm('users.manage') then return app.deny('users.create', 'user', p_user::text, 'users.manage'); end if;
  perform 1 from auth.users where id = p_user; if not found then raise exception 'compte d''authentification introuvable' using errcode = 'P0002'; end if;
  insert into public.staff_profiles (user_id, full_name, role) values (p_user, app.req_text(p_full_name, 'full_name', 2, 120), p_role);
  perform app.audit('users.create', 'user', p_user::text, 'profil créé (rôle ' || p_role || ')');
  return jsonb_build_object('ok', true);
end $$;
create function public.set_staff_role(p_user uuid, p_role public.staff_role) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.staff_profiles%rowtype;
begin
  if not app.has_perm('users.manage') then return app.deny('users.setRole', 'user', p_user::text, 'users.manage'); end if;
  select * into u from public.staff_profiles where user_id = p_user for update; if not found then raise exception 'utilisateur introuvable' using errcode = 'P0002'; end if;
  if p_user = (select auth.uid()) then raise exception 'vous ne pouvez pas modifier votre propre rôle' using errcode = '23514'; end if;
  if u.role = 'super_admin' and p_role <> 'super_admin' and u.active and (select count(*) from public.staff_profiles where role = 'super_admin' and active) <= 1 then raise exception 'il doit rester au moins un Super Admin actif' using errcode = '23514'; end if;
  update public.staff_profiles set role = p_role where user_id = p_user;
  perform app.audit('users.setRole', 'user', p_user::text, 'rôle ' || u.role || ' → ' || p_role, jsonb_build_object('role', u.role), jsonb_build_object('role', p_role));
  return jsonb_build_object('ok', true);
end $$;
create function public.set_staff_active(p_user uuid, p_active boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u public.staff_profiles%rowtype;
begin
  if not app.has_perm('users.manage') then return app.deny('users.setActive', 'user', p_user::text, 'users.manage'); end if;
  select * into u from public.staff_profiles where user_id = p_user for update; if not found then raise exception 'utilisateur introuvable' using errcode = 'P0002'; end if;
  if p_user = (select auth.uid()) then raise exception 'vous ne pouvez pas désactiver votre propre compte' using errcode = '23514'; end if;
  if u.role = 'super_admin' and u.active and not p_active and (select count(*) from public.staff_profiles where role = 'super_admin' and active) <= 1 then raise exception 'il doit rester au moins un Super Admin actif' using errcode = '23514'; end if;
  update public.staff_profiles set active = p_active where user_id = p_user;
  perform app.audit('users.setActive', 'user', p_user::text, case when p_active then 'compte activé' else 'compte désactivé' end);
  return jsonb_build_object('ok', true);
end $$;

do $$ declare f text; begin
  foreach f in array array['save_category(text,text,text,boolean,int)','save_supplier(uuid,text,text,text)','set_supplier_document(uuid,public.evidence_kind,boolean,text,date,date)','suspend_supplier(uuid,text)','reinstate_supplier(uuid)','save_product(uuid,text,text,uuid,text,text,jsonb)','set_product_status(uuid,public.product_status)','set_product_origin(uuid,text,jsonb)','set_shipping_fee(text,bigint)','save_settings(bigint,boolean,boolean)','create_staff_profile(uuid,text,public.staff_role)','set_staff_role(uuid,public.staff_role)','set_staff_active(uuid,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon', f); execute format('grant execute on function public.%s to authenticated', f);
  end loop; end $$;
-- Les politiques « lecture publique » du catalogue restent en lecture seule ; la table settings doit contenir sa ligne unique :
insert into settings (store_name) values ('SILIANUS') on conflict do nothing;

-- =====================================================================================================================
-- Droits par rôle : copie de MATRIX (src/admin/rbac.ts, Lot R1) SANS « system.reset » (réinitialisation = démonstration seulement).
-- Un test de parité compare cette table au module R1 ; toute évolution des droits passe par une migration.
-- =====================================================================================================================
insert into role_permissions (role, permission) values
  ('super_admin', 'dashboard.view'),
  ('super_admin', 'orders.view'),
  ('super_admin', 'orders.update'),
  ('super_admin', 'orders.cancel'),
  ('super_admin', 'orders.refund'),
  ('super_admin', 'orders.export'),
  ('super_admin', 'customers.view'),
  ('super_admin', 'products.view'),
  ('super_admin', 'products.edit'),
  ('super_admin', 'products.publish'),
  ('super_admin', 'products.origin'),
  ('super_admin', 'categories.edit'),
  ('super_admin', 'stock.view'),
  ('super_admin', 'stock.adjust'),
  ('super_admin', 'suppliers.view'),
  ('super_admin', 'suppliers.review'),
  ('super_admin', 'purchases.view'),
  ('super_admin', 'purchases.edit'),
  ('super_admin', 'purchases.receive'),
  ('super_admin', 'margins.view'),
  ('super_admin', 'shipping.view'),
  ('super_admin', 'shipping.edit'),
  ('super_admin', 'promotions.view'),
  ('super_admin', 'promotions.edit'),
  ('super_admin', 'reviews.moderate'),
  ('super_admin', 'claims.handle'),
  ('super_admin', 'content.edit'),
  ('super_admin', 'translations.edit'),
  ('super_admin', 'settings.view'),
  ('super_admin', 'settings.edit'),
  ('super_admin', 'audit.view'),
  ('super_admin', 'users.manage'),
  ('admin', 'dashboard.view'),
  ('admin', 'orders.view'),
  ('admin', 'orders.update'),
  ('admin', 'orders.cancel'),
  ('admin', 'orders.refund'),
  ('admin', 'orders.export'),
  ('admin', 'customers.view'),
  ('admin', 'products.view'),
  ('admin', 'products.edit'),
  ('admin', 'products.publish'),
  ('admin', 'products.origin'),
  ('admin', 'categories.edit'),
  ('admin', 'stock.view'),
  ('admin', 'stock.adjust'),
  ('admin', 'suppliers.view'),
  ('admin', 'suppliers.review'),
  ('admin', 'purchases.view'),
  ('admin', 'purchases.edit'),
  ('admin', 'purchases.receive'),
  ('admin', 'margins.view'),
  ('admin', 'shipping.view'),
  ('admin', 'shipping.edit'),
  ('admin', 'promotions.view'),
  ('admin', 'promotions.edit'),
  ('admin', 'reviews.moderate'),
  ('admin', 'claims.handle'),
  ('admin', 'content.edit'),
  ('admin', 'translations.edit'),
  ('admin', 'settings.view'),
  ('admin', 'settings.edit'),
  ('admin', 'audit.view'),
  ('catalog_manager', 'dashboard.view'),
  ('catalog_manager', 'products.view'),
  ('catalog_manager', 'products.edit'),
  ('catalog_manager', 'products.publish'),
  ('catalog_manager', 'products.origin'),
  ('catalog_manager', 'categories.edit'),
  ('catalog_manager', 'stock.view'),
  ('catalog_manager', 'stock.adjust'),
  ('catalog_manager', 'reviews.moderate'),
  ('catalog_manager', 'translations.edit'),
  ('catalog_manager', 'content.edit'),
  ('order_manager', 'dashboard.view'),
  ('order_manager', 'orders.view'),
  ('order_manager', 'orders.update'),
  ('order_manager', 'orders.cancel'),
  ('order_manager', 'orders.export'),
  ('order_manager', 'customers.view'),
  ('order_manager', 'shipping.view'),
  ('order_manager', 'shipping.edit'),
  ('order_manager', 'claims.handle'),
  ('order_manager', 'stock.view'),
  ('commercial_manager', 'dashboard.view'),
  ('commercial_manager', 'orders.view'),
  ('commercial_manager', 'customers.view'),
  ('commercial_manager', 'products.view'),
  ('commercial_manager', 'suppliers.view'),
  ('commercial_manager', 'margins.view'),
  ('commercial_manager', 'promotions.view'),
  ('commercial_manager', 'promotions.edit'),
  ('purchasing_manager', 'dashboard.view'),
  ('purchasing_manager', 'products.view'),
  ('purchasing_manager', 'stock.view'),
  ('purchasing_manager', 'stock.adjust'),
  ('purchasing_manager', 'suppliers.view'),
  ('purchasing_manager', 'suppliers.review'),
  ('purchasing_manager', 'purchases.view'),
  ('purchasing_manager', 'purchases.edit'),
  ('purchasing_manager', 'purchases.receive'),
  ('purchasing_manager', 'margins.view')
on conflict do nothing;
