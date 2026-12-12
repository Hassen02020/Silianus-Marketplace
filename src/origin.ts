// Modèle d'origine d'un produit — module PUR (aucun import d'exécution) : testable sous Node sans bundler.
//
// Principe d'intégrité : le statut « vérifié » n'est JAMAIS saisi à la main, il est CALCULÉ à partir des justificatifs.
// Règles proposées dans le rapport de recherche (à faire valider par un juriste / les autorités compétentes avant usage réel) :
//   vérifié = carte de producteur/registre  ET  (origine de la matière première OU attestation locale CRDA/GDA/SMSA)  ET  autorisation sanitaire.
// Aucune mention AOC / IGP / bio / label sans certificat enregistré (voir `labelsAllowed`).
export type Lang = 'fr' | 'ar'
export type EvidenceKind = 'producer_card' | 'raw_material' | 'local_attestation' | 'sanitary' | 'forest_lot'
export type OriginStatus = 'verified' | 'pending' | 'none'
export type LabelKind = 'AOC' | 'IGP' | 'bio' | 'label'

export interface Evidence {
  kind: EvidenceKind
  ref: string                         // référence du document (numéro, intitulé)
  issuedOn: string                    // date ISO AAAA-MM-JJ
  issuer: Record<Lang, string>        // organisme émetteur
  demo?: true                         // donnée fictive de démonstration
}
export interface LabelCertificate { kind: LabelKind; certificate: { ref: string; body: string; validUntil: string } }
export interface ProductOrigin {
  place: string | null                // gouvernorat de production DÉCLARÉ (identifiant), jamais affiché tant que non vérifié
  evidence: Evidence[]
  labels?: LabelCertificate[]
}

export const EVIDENCE_KINDS: EvidenceKind[] = ['producer_card', 'raw_material', 'local_attestation', 'sanitary', 'forest_lot']
const has = (o: ProductOrigin, k: EvidenceKind) => o.evidence.some((e) => e.kind === k)
const isoDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
const validEvidence = (e: Evidence) => EVIDENCE_KINDS.includes(e.kind) && e.ref.trim().length > 0 && isoDate(e.issuedOn)

/** Statut calculé. `none` = aucune information ; `pending` = des éléments existent mais le dossier est incomplet. */
export function originStatus(o: ProductOrigin): OriginStatus {
  const ev = o.evidence.filter(validEvidence); const view = { ...o, evidence: ev }
  if (!o.place && ev.length === 0) return 'none'
  const ok = !!o.place && has(view, 'producer_card') && (has(view, 'raw_material') || has(view, 'local_attestation')) && has(view, 'sanitary')
  return ok ? 'verified' : 'pending'
}
/** Éléments manquants pour atteindre « vérifié » (affichés côté vendeur/admin, jamais côté client). */
export function missingEvidence(o: ProductOrigin): string[] {
  const m: string[] = []; if (!o.place) m.push('place')
  if (!has(o, 'producer_card')) m.push('producer_card')
  if (!has(o, 'raw_material') && !has(o, 'local_attestation')) m.push('raw_material|local_attestation')
  if (!has(o, 'sanitary')) m.push('sanitary'); return m
}
/** Lieu affichable : uniquement si l'origine est vérifiée. */
export const publicPlace = (o: ProductOrigin): string | null => (originStatus(o) === 'verified' ? o.place : null)
/** Mention de label affichable (AOC, IGP, bio, label) : uniquement avec un certificat complet et non expiré à la date donnée. */
export function labelsAllowed(o: ProductOrigin, today = '2026-12-12'): LabelKind[] {
  return (o.labels ?? []).filter((l) => l.certificate.ref.trim() && l.certificate.body.trim() && isoDate(l.certificate.validUntil) && l.certificate.validUntil >= today).map((l) => l.kind)
}
export const isDemo = (o: ProductOrigin) => o.evidence.length > 0 && o.evidence.every((e) => e.demo)

/** Contrôle d'intégrité d'un catalogue : retourne la liste des violations (vide = conforme). */
export function validateOrigins(items: { slug: string; origin: ProductOrigin }[]): string[] {
  const errs: string[] = []
  for (const { slug, origin: o } of items) {
    for (const e of o.evidence) if (!validEvidence(e)) errs.push(`${slug}: justificatif invalide (${e.kind})`)
    for (const l of o.labels ?? []) if (!labelsAllowed({ ...o, labels: [l] }, '0000-01-01').length) errs.push(`${slug}: label ${l.kind} sans certificat complet`)
    if ((o.labels ?? []).length && originStatus(o) !== 'verified') errs.push(`${slug}: label affiché sur une origine non vérifiée`)
  }
  return errs
}
