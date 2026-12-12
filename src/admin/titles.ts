// Titres de page du back-office (pur, minuscule) : servent au <head> (seo.ts) sans embarquer le dictionnaire complet dans le bundle public.
export const ADMIN_TITLES: Record<string, { fr: string; ar: string }> = {
  'tableau-de-bord': { fr: 'Tableau de bord', ar: 'لوحة القيادة' }, commandes: { fr: 'Commandes', ar: 'الطلبات' }, clients: { fr: 'Clients', ar: 'الزبائن' },
  produits: { fr: 'Produits', ar: 'المنتجات' }, categories: { fr: 'Catégories', ar: 'الفئات' }, stocks: { fr: 'Stocks', ar: 'المخزون' }, fournisseurs: { fr: 'Fournisseurs', ar: 'الموردون' },
  achats: { fr: 'Achats et réceptions', ar: 'المشتريات والاستلام' }, marges: { fr: 'Marges et coûts', ar: 'الهوامش والتكاليف' }, livraisons: { fr: 'Livraisons', ar: 'التوصيل' }, promotions: { fr: 'Promotions et coupons', ar: 'العروض والقسائم' },
  avis: { fr: 'Avis', ar: 'الآراء' }, reclamations: { fr: 'Réclamations', ar: 'الشكاوى' }, contenus: { fr: 'Contenus', ar: 'المحتوى' }, traductions: { fr: 'Traductions', ar: 'الترجمات' },
  parametres: { fr: 'Paramètres', ar: 'الإعدادات' }, audit: { fr: 'Journal d’audit', ar: 'سجل التدقيق' }, utilisateurs: { fr: 'Utilisateurs et rôles', ar: 'المستخدمون والأدوار' },
}
export const ADMIN_SECTION_IDS = Object.keys(ADMIN_TITLES)
