-- SEED DE STAGING — DONNÉES FICTIVES (générées par supabase/tools/gen_seed.mjs). Ne jamais appliquer en production.

insert into governorates (id, name_fr, name_ar, shipping_fee) values
  ('siliana', 'Siliana', 'سليانة', 6000),
  ('tunis', 'Tunis', 'تونس', 7000),
  ('ariana', 'Ariana', 'أريانة', 7000),
  ('sousse', 'Sousse', 'سوسة', 8000),
  ('sfax', 'Sfax', 'صفاقس', 9000),
  ('kef', 'Le Kef', 'الكاف', 8000),
  ('tozeur', 'Tozeur', 'توزر', 12000)
on conflict do nothing;

insert into categories (id, name_fr, name_ar, active, position) values
  ('miel', 'Miel', 'العسل', true, 1),
  ('huile', 'Huile d’olive', 'زيت الزيتون', true, 2),
  ('bsissa', 'Bsissa', 'البسيسة', true, 3),
  ('hlow', 'Hlow traditionnel', 'الحلو التقليدي', true, 4),
  ('khalta', 'Khalta', 'الخلطات التقليدية', true, 5),
  ('tomates', 'Tomates séchées', 'الطماطم المجففة', true, 6),
  ('herbes', 'Plantes aromatiques', 'النباتات العطرية', true, 7),
  ('epices', 'Épices', 'التوابل', true, 8),
  ('fruits', 'Fruits secs', 'الفواكه الجافة', true, 9),
  ('figues', 'Figues séchées', 'التين المجفف', true, 10)
on conflict do nothing;

update settings set store_name = 'SILIANUS (démo)', free_shipping_from = 150000, cod_enabled = true;

insert into suppliers (id, code, name, governorate_id, status, applied_on) values
  ('46b2674c-34e7-49af-a4c5-13ed78903e33', 'FA', 'Producteur exemple A', 'siliana', 'approved', '2026-08-14'),
  ('dfa4191d-b946-4004-acec-ff6490af6b1e', 'FB', 'Producteur exemple B', 'siliana', 'approved', '2026-08-24'),
  ('c4285770-6413-402e-ab14-069e6556f4dc', 'FC', 'Coopérative exemple C', 'siliana', 'approved', '2026-09-08'),
  ('800e103f-efc6-4ebf-abee-4fb39991115b', 'FD', 'Fournisseur exemple D (qualification en cours)', 'kef', 'pending', '2026-12-06'),
  ('1c1ed5c4-b25a-4da3-a695-142a592d25c2', 'FE', 'Fournisseur exemple E (refusé)', 'tozeur', 'rejected', '2026-11-02');

insert into supplier_documents (supplier_id, kind, provided, reference) values
  ('46b2674c-34e7-49af-a4c5-13ed78903e33', 'producer_card', true, 'DEMO-A-producer_card'),
  ('46b2674c-34e7-49af-a4c5-13ed78903e33', 'raw_material', true, 'DEMO-A-raw_material'),
  ('46b2674c-34e7-49af-a4c5-13ed78903e33', 'sanitary', true, 'DEMO-A-sanitary'),
  ('dfa4191d-b946-4004-acec-ff6490af6b1e', 'producer_card', true, 'DEMO-B-producer_card'),
  ('dfa4191d-b946-4004-acec-ff6490af6b1e', 'local_attestation', true, 'DEMO-B-local_attestation'),
  ('dfa4191d-b946-4004-acec-ff6490af6b1e', 'sanitary', true, 'DEMO-B-sanitary'),
  ('c4285770-6413-402e-ab14-069e6556f4dc', 'producer_card', true, 'DEMO-C-producer_card'),
  ('c4285770-6413-402e-ab14-069e6556f4dc', 'raw_material', true, 'DEMO-C-raw_material'),
  ('c4285770-6413-402e-ab14-069e6556f4dc', 'sanitary', true, 'DEMO-C-sanitary'),
  ('800e103f-efc6-4ebf-abee-4fb39991115b', 'producer_card', true, 'DEMO-D-producer_card'),
  ('800e103f-efc6-4ebf-abee-4fb39991115b', 'raw_material', true, 'DEMO-D-raw_material'),
  ('800e103f-efc6-4ebf-abee-4fb39991115b', 'sanitary', false, null),
  ('1c1ed5c4-b25a-4da3-a695-142a592d25c2', 'producer_card', false, null),
  ('1c1ed5c4-b25a-4da3-a695-142a592d25c2', 'sanitary', false, null);

insert into products (id, slug, category_id, supplier_id, name_fr, name_ar, status, origin_place) values
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', 'miel-exemple-500', 'miel', '46b2674c-34e7-49af-a4c5-13ed78903e33', 'Miel (exemple)', 'عسل (مثال)', 'published', 'siliana'),
  ('3502644a-5d94-4100-ad12-f776f1196fee', 'miel-exemple-brut', 'miel', '46b2674c-34e7-49af-a4c5-13ed78903e33', 'Miel brut (exemple)', 'عسل خام (مثال)', 'pending_review', 'siliana'),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', 'huile-exemple-1l', 'huile', 'dfa4191d-b946-4004-acec-ff6490af6b1e', 'Huile d’olive vierge (exemple)', 'زيت زيتون بكر (مثال)', 'published', 'siliana'),
  ('2aa70381-de65-4a4c-aced-44fa136e3db4', 'bsissa-exemple', 'bsissa', 'c4285770-6413-402e-ab14-069e6556f4dc', 'Bsissa (exemple)', 'بسيسة (مثال)', 'published', 'siliana'),
  ('420b528d-aae0-44b8-a0ea-23d86b8e3d12', 'hlow-exemple', 'hlow', 'c4285770-6413-402e-ab14-069e6556f4dc', 'Assortiment de hlow (exemple)', 'تشكيلة حلو تقليدي (مثال)', 'draft', null),
  ('b45989fe-5439-4bd7-a03d-13374b955e17', 'khalta-exemple', 'khalta', 'c4285770-6413-402e-ab14-069e6556f4dc', 'Khalta (exemple)', 'خلطة (مثال)', 'published', null),
  ('31120a1b-0e77-4f64-adcc-8fe882a4ecd9', 'tomates-exemple', 'tomates', 'c4285770-6413-402e-ab14-069e6556f4dc', 'Tomates séchées (exemple)', 'طماطم مجففة (مثال)', 'published', 'siliana'),
  ('c1ee29b5-694d-405b-a0a4-174b3e5241e7', 'romarin-exemple', 'herbes', 'dfa4191d-b946-4004-acec-ff6490af6b1e', 'Romarin séché (exemple)', 'إكليل الجبل المجفف (مثال)', 'published', 'siliana'),
  ('9c28290f-b3e3-4f8b-a3e6-80f4b7882ab8', 'epices-exemple', 'epices', 'c4285770-6413-402e-ab14-069e6556f4dc', 'Mélange d’épices (exemple)', 'خليط توابل (مثال)', 'published', null),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', 'figues-exemple', 'figues', 'dfa4191d-b946-4004-acec-ff6490af6b1e', 'Figues séchées (exemple)', 'تين مجفف (مثال)', 'published', 'siliana'),
  ('2ae49504-2e3a-47e2-ab6b-fd7527f74100', 'amandes-exemple', 'fruits', '46b2674c-34e7-49af-a4c5-13ed78903e33', 'Fruits secs (exemple)', 'فواكه جافة (مثال)', 'published', 'kef'),
  ('5ba36107-cfad-4dda-a449-bad3b04b220c', 'coffret-exemple', 'miel', '46b2674c-34e7-49af-a4c5-13ed78903e33', 'Coffret découverte (exemple)', 'علبة اكتشاف (مثال)', 'published', 'siliana');

insert into product_formats (product_id, code, label_fr, label_ar, price, position) values
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', '250', '250 g', '250 غ', 22000, 1),
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', '500', '500 g', '500 غ', 38000, 2),
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', '1k', '1 kg', '1 كغ', 70000, 3),
  ('3502644a-5d94-4100-ad12-f776f1196fee', '500', '500 g', '500 غ', 42000, 1),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', '500', '500 ml', '500 مل', 18000, 1),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', '1l', '1 L', '1 ل', 32000, 2),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', '5l', '5 L', '5 ل', 150000, 3),
  ('2aa70381-de65-4a4c-aced-44fa136e3db4', '500', '500 g', '500 غ', 14500, 1),
  ('420b528d-aae0-44b8-a0ea-23d86b8e3d12', 's', 'Boîte 250 g', 'علبة 250 غ', 20000, 1),
  ('420b528d-aae0-44b8-a0ea-23d86b8e3d12', 'm', 'Boîte 500 g', 'علبة 500 غ', 36000, 2),
  ('b45989fe-5439-4bd7-a03d-13374b955e17', '300', '300 g', '300 غ', 12000, 1),
  ('31120a1b-0e77-4f64-adcc-8fe882a4ecd9', '200', '200 g', '200 غ', 11000, 1),
  ('c1ee29b5-694d-405b-a0a4-174b3e5241e7', '100', '100 g', '100 غ', 6000, 1),
  ('9c28290f-b3e3-4f8b-a3e6-80f4b7882ab8', '150', '150 g', '150 غ', 9000, 1),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', '400', '400 g', '400 غ', 18000, 1),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', '1k', '1 kg', '1 كغ', 40000, 2),
  ('2ae49504-2e3a-47e2-ab6b-fd7527f74100', '300', '300 g', '300 غ', 24000, 1),
  ('5ba36107-cfad-4dda-a449-bad3b04b220c', 'std', 'Coffret', 'علبة', 85000, 1);

insert into product_origin_evidence (product_id, kind, reference, issued_on, issuer_fr, issuer_ar, is_demo) values
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', 'producer_card', 'DEMO-CP-01', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', 'local_attestation', 'DEMO-AL-01', '2026-02-20', 'Attestation fictive (CRDA/GDA, exemple)', 'شهادة وهمية (مثال)', true),
  ('faa8738c-babd-4139-a8ec-c3e85bafeee4', 'sanitary', 'DEMO-AS-01', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('3502644a-5d94-4100-ad12-f776f1196fee', 'producer_card', 'DEMO-CP-02', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', 'producer_card', 'DEMO-CP-03', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', 'raw_material', 'DEMO-MP-03', '2026-02-03', 'Déclaration fictive du producteur', 'تصريح وهمي من المنتج', true),
  ('07e6f9b9-3c08-4c6b-a656-1b82d667aa95', 'sanitary', 'DEMO-AS-03', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('2aa70381-de65-4a4c-aced-44fa136e3db4', 'producer_card', 'DEMO-CP-04', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('2aa70381-de65-4a4c-aced-44fa136e3db4', 'sanitary', 'DEMO-AS-04', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('c1ee29b5-694d-405b-a0a4-174b3e5241e7', 'producer_card', 'DEMO-CP-08', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('c1ee29b5-694d-405b-a0a4-174b3e5241e7', 'raw_material', 'DEMO-MP-08', '2026-02-03', 'Déclaration fictive du producteur', 'تصريح وهمي من المنتج', true),
  ('c1ee29b5-694d-405b-a0a4-174b3e5241e7', 'sanitary', 'DEMO-AS-08', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', 'producer_card', 'DEMO-CP-10', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', 'local_attestation', 'DEMO-AL-10', '2026-02-20', 'Attestation fictive (CRDA/GDA, exemple)', 'شهادة وهمية (مثال)', true),
  ('2dc1f37d-cffd-4e01-ac89-65a8afea4503', 'sanitary', 'DEMO-AS-10', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('2ae49504-2e3a-47e2-ab6b-fd7527f74100', 'producer_card', 'DEMO-CP-11', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('2ae49504-2e3a-47e2-ab6b-fd7527f74100', 'raw_material', 'DEMO-MP-11', '2026-02-03', 'Déclaration fictive du producteur', 'تصريح وهمي من المنتج', true),
  ('2ae49504-2e3a-47e2-ab6b-fd7527f74100', 'sanitary', 'DEMO-AS-11', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true),
  ('5ba36107-cfad-4dda-a449-bad3b04b220c', 'producer_card', 'DEMO-CP-12', '2026-01-12', 'Registre fictif des producteurs', 'سجل المنتجين (وهمي)', true),
  ('5ba36107-cfad-4dda-a449-bad3b04b220c', 'raw_material', 'DEMO-MP-12', '2026-02-03', 'Déclaration fictive du producteur', 'تصريح وهمي من المنتج', true),
  ('5ba36107-cfad-4dda-a449-bad3b04b220c', 'sanitary', 'DEMO-AS-12', '2026-03-05', 'Autorisation sanitaire fictive', 'ترخيص صحي وهمي', true);
