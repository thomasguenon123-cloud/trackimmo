/* LE JEU DE DONNÉES DU BANC — fictif, en `@exemple.fr`, bâti sur
   test/donnees.js (calqué sur la vraie base) et complété de quoi faire vivre
   chaque écran : SCI, locataire, loyers, charges, simulations, comptes rendus,
   échanges, contacts, échéances.

   `piege: true` PIÈGE CHAQUE TEXTE LIBRE : un `"><img src=x onerror=…>` est
   ajouté à tout champ texte que l'utilisateur saisit (titres, villes, noms,
   notes…). Rendu sans échappement, il s'exécute et incrémente window.__xss :
   c'est le balayage qui, le 16/10, a trouvé la ville des cartes du kanban. Les
   champs qui portent une énumération, un identifiant ou une date ne sont pas
   piégés (ils casseraient la logique, pas l'affichage). */
import fs from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const F = require('../test/donnees.js');

export const PIEGE = '"><img src=x onerror="window.__xss=(window.__xss||0)+1">';
// Clés jamais piégées : identifiants, énumérations, dates, nombres en texte.
const STRUCTURE = /(^id$|_id$|^statut$|^status$|^role$|date|^type|categorie|frequence|recurrence|mode_detention|regime|^annee$|^mois$|code_postal|email|^siret$|telephone|url|^source$|^jour)/;

function pieger(v, cle) {
  if (typeof v === 'string') return STRUCTURE.test(cle) ? v : v + PIEGE;
  if (Array.isArray(v)) return v.map(x => pieger(x, cle));
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pieger(x, k)]));
  return v;
}

/* Un bail commencé il y a dix-sept mois, avec l'indice du dernier trimestre fini avant l'entrée :
   sa première révision est ouverte, quel que soit le jour où le banc tourne. */
function bailRevisable() {
  const d = new Date(), e = new Date(d.getFullYear(), d.getMonth() - 17, 10), t = Math.floor(e.getMonth() / 3);
  const iso = `${e.getFullYear()}-${String(e.getMonth() + 1).padStart(2, '0')}-10`;
  return { date_entree: iso, clause_revision: true, irl_trimestre: t || 4, irl_annee: t ? e.getFullYear() : e.getFullYear() - 1, revision_jour: null, revisions: null };
}
// Une révision telle que l'historique du bail la garde (l'exemple de service-public).
export function revision(piege = false) {
  const r = { date_revision: '2026-07-20', demande: '2026-12-25', enregistree_le: '2026-12-25', premier_mois: '2027-01', loyer_avant: 600, loyer_apres: 606.91, loyer_max: 606.91, charges: 60,
    indice: { zone: 'metropole', avant: { trimestre: '2025-T2', valeur: 146.68, paru: '2025-07-13' }, apres: { trimestre: '2026-T2', valeur: 148.37, paru: '2026-07-12' }, maj: '2026-10-15' },
    dpe: { classe: 'D', date: '2023-06-11', numero: '2369E0000000A' }, passoire: false };
  return piege ? { ...r, dpe: pieger(r.dpe, '') } : r;
}
/* Les vrais indices de l'Insee (test/irl-insee.xml, relevés le 25/12/2026), puis une suite fictive
   jusqu'au dernier trimestre fini : le banc doit calculer quel que soit le jour où il tourne. */
export function indices() {
  const xml = fs.readFileSync(new URL('../test/irl-insee.xml', import.meta.url), 'utf8').split('</Series>')[0];
  const serie = [...xml.matchAll(/TIME_PERIOD="(\d{4})-Q(\d)" OBS_VALUE="([\d.]+)"[^>]*?(?:DATE_JO="([\d-]+)")?\/>/g)]
    .map(m => ({ trimestre: `${m[1]}-T${m[2]}`, valeur: Number(m[3]), paru: m[4] || null })).reverse();
  for (let [a, t] = serie[serie.length - 1].trimestre.split('-T').map(Number); ;) {
    if (++t > 4) { t = 1; a++; }
    if (new Date(a, t * 3, 16) > new Date()) break;
    serie.push({ trimestre: `${a}-T${t}`, valeur: serie[serie.length - 1].valeur + 0.4, paru: null });
  }
  return { series: { metropole: serie }, maj: '2026-10-15' };
}

export function jeu({ admin = false, piege = false } = {}) {
  // La base d'après la migration de la v=114 (type « Maison », frais d'agence compris ou non),
  // celle du prêt réel (v=109), celle du DPE (v=120), celle du prix payé et de la fin d'une charge (v=133).
  const DPE = { etage: null, dpe_classe: null, ges_classe: null, dpe_date: null, dpe_numero: null, dpe_depense_min: null, dpe_depense_max: null, dpe_prix_energie: null, dpe_origine: null, dpe_non_soumis: null, adresse: null };
  const u = { user_id: 'u1', is_test: false, frais_agence_inclus: null, date_premiere_echeance: null, prix_achat: null, date_achat: null, ...DPE, created_at: '2026-09-01T10:00:00Z', updated_at: '2026-11-20T10:00:00Z' };
  const biens = [
    { ...F.IMMEUBLE, ...u, surface: 120, type_bien: 'Immeuble', date_premiere_echeance: '2026-01-05' },
    { ...F.T3_LYON, ...u, surface: 68, type_bien: 'T3', etage: 2, dpe_classe: 'D', ges_classe: 'B', dpe_date: '2023-06-11', dpe_numero: '2369E0000000A', dpe_depense_min: 970, dpe_depense_max: 1380, dpe_prix_energie: '2021', dpe_origine: 'dpe' },
    { ...F.T4_PARIS, ...u, mode_detention: 'propre', surface: 95, type_bien: 'T4', dpe_non_soumis: true },
    { ...F.EN_PROSPECTION, ...u, surface: 41, type_bien: 'T2', fiscalite: { loyer_meuble: 1250, mobilier: 6000 }, etage: 0, dpe_classe: 'F', ges_classe: 'C', dpe_date: '2025-05-30', dpe_depense_min: 1020, dpe_depense_max: 1430, dpe_prix_energie: '30 mai 2025', dpe_origine: 'annonce' },
    { ...u, id: 'bien-long', statut: '1ère offre - Envoyée', mode_detention: 'propre', type_bien: 'T2', surface: 42,
      titre: 'T2 lumineux avec balcon, proche du métro Croix-Rousse, idéal premier investissement',
      ville: 'Lyon', code_postal: '69004', prix_affiche: 160000, frais_notaire: 11200, frais_agence: 5000, travaux: 3800,
      loyer_en_etat: 700, charges_locataire_etat: 50, charge_copro: 100, assurance_logement: 15, taxe_fonciere: 70,
      mensualite_credit: 900, duree_credit_ans: 20, notes: 'Visite prévue samedi.',
      // Un DPE périmé, d'avant la réforme, dans une classe qu'on ne peut plus louer.
      etage: 4, dpe_classe: 'G', dpe_date: '2020-03-02', dpe_depense_min: 2310, dpe_depense_max: 3160 },
  ];
  const tables = {
    biens,
    sci: [{ ...u, id: F.SCI_ID, nom_sci: 'SCI Exemple', siret: '12345678900019', adresse: '1 rue de l’Exemple, 75001 Paris',
            capital_social: 1000, associes: [{ prenom: 'Alex', nom: 'Exemple', email: 'alex@exemple.fr', parts_pct: 100 }],
            notes: 'SCI familiale' }],
    locataires: [{ ...F.LOCATAIRE, ...u, nom: 'Martin', prenom: 'Camille', email: 'camille@exemple.fr', telephone: '0600000000' },
      // Un bail qui peut se réviser (THO-12) : entré il y a dix-sept mois, clause et indice connus.
      { ...F.LOCATAIRE, ...u, id: 'loc-2', bien_id: F.T3_LYON.id, nom: 'Exemple', prenom: 'Sacha', email: 'sacha@exemple.fr', telephone: '0600000001',
        type_bail: 'Vide', loyer_bail_hc: 600, charges_bail: 60, depot_garantie: 600, ...bailRevisable() }],
    loyers_mensuels: Array.from({ length: 12 }, (_, i) => {
      const mois = i + 1, paye = [1, 3, 4, 5, 6, 7, 8, 9, 10, 11].includes(mois);
      return { id: `loyer-2026-${mois}`, ...u, bien_id: F.IMMEUBLE.id, locataire_id: F.LOCATAIRE.id, annee: 2026, mois,
               loyer_du: 830, charges_dues: 490, montant_encaisse: paye ? 830 : null, charges_encaissees: paye ? 490 : null,
               statut: paye ? 'Payé' : 'En attente', date_encaissement: paye ? `2026-${String(mois).padStart(2, '0')}-05` : null };
    }),
    charges_reelles: [{ id: 'charge-1', ...u, bien_id: F.IMMEUBLE.id, date_charge: '2026-04-15', categorie: 'Autre',
                        libelle: 'Réparation chaudière', montant: 455, frequence: 'Ponctuelle', date_fin: null, recuperable_locataire: false, lissable: false },
      // Saisis en charge pour la déclaration, déjà dans la mensualité (THO-174).
      { id: 'charge-2', ...u, bien_id: F.IMMEUBLE.id, date_charge: '2026-03-31', categorie: 'Intérêts emprunt',
        libelle: 'Relevé annuel de la banque', montant: 5700, frequence: 'Annuelle', date_fin: null, recuperable_locataire: false, lissable: false },
      // Une charge qui se répète : une ligne en base, un paiement par mois (THO-197).
      { id: 'charge-3', ...u, bien_id: F.IMMEUBLE.id, date_charge: '2026-03-15', categorie: 'Honoraires gestion',
        libelle: 'Agence de gestion', montant: 62, frequence: 'Mensuelle', date_fin: null, recuperable_locataire: false, lissable: false }],
    // Une quittance de l'archive, signée, au nom de la SCI, avec une aide au logement (THO-13).
    documents_bail: [{ id: 'doc-1', user_id: 'u1', locataire_id: F.LOCATAIRE.id, bien_id: F.IMMEUBLE.id, type: 'quittance', date_document: '2026-11-10',
      periode_debut: '2026-11-01', periode_fin: '2026-11-30', modele: 'quittance 1', pdf_path: 'u1/doc-1/document.pdf', pdf_empreinte: '0'.repeat(64),
      scan_path: 'u1/doc-1/signe.pdf', scan_ajoute_le: '2026-11-11T10:00:00Z', signe_le: '2026-11-11', created_at: '2026-11-10T10:00:00Z',
      valeurs: { type: 'quittance', jour: '2026-11-10', periode: { debut: '2026-11-01', fin: '2026-11-30' }, date_paiement: '2026-11-05', loyer: 830, charges: 490, total: 1320, reste: 0,
        aide: 215.4, verse: 1104.6, conventionne: false, convention: null, bailleur: { nom: 'SCI Exemple', lignes: ['SCI Exemple', '1 rue de l’Exemple', '75001 Paris'], societe: true },
        locataire: { nom: 'Camille Martin', lignes: ['12 rue de l’Exemple', '75018 Paris'] }, logement: ['12 rue de l’Exemple', '75018 Paris'] } }],
    simulations_credit: [{ id: 'sim-1', ...u, bien_id: 'bien-long', retenue: true, nom_simulation: 'Offre banque A',
                           montant_emprunte: 170000, taux_interet: 3.45, duree_ans: 25, assurance_mensuelle: 30,
                           revenus_mensuels: 4200, notes: 'Frais de dossier offerts' },
                         // Deux prêts signés : l'un daté (l'immeuble de la SCI), l'autre pas encore (le T4 en propre).
                         { id: 'sim-2', ...u, bien_id: F.IMMEUBLE.id, retenue: true, nom_simulation: 'Prêt de l’immeuble',
                           montant_emprunte: 160000, taux_interet: 3.2, duree_ans: 20, assurance_mensuelle: 25, revenus_mensuels: 4200 },
                         { id: 'sim-3', ...u, bien_id: 'bien-t4', retenue: true, nom_simulation: 'Offre banque B',
                           montant_emprunte: 420000, taux_interet: 3.4, duree_ans: 25, assurance_mensuelle: 65, revenus_mensuels: 5200 }],
    visites: [{ id: 'vis-1', ...u, bien_id: 'bien-long', date_visite: '2026-11-15', type_visite: 'achat',
                adresse: '4 rue de l’Exemple, Lyon', note_sur_5: 4, notes: 'Lumineux, copropriété bien tenue',
                biens: { titre: biens[4].titre, ville: 'Lyon' } }],
    actions: [{ id: 'act-1', ...u, bien_id: 'bien-long', type_action: 'Appel agence', date_action: '2026-11-18',
                commentaire: 'Vendeur ouvert à 155 000' }],
    contacts: [{ id: 'ct-1', ...u, nom: 'Durand', prenom: 'Lou', role: 'Notaire', societe: 'Étude Exemple',
                 telephone: '0500000000', email: 'lou@exemple.fr', notes: 'Disponible le mardi' }],
    sci_echeances: [{ id: 'ech-1', ...u, sci_id: F.SCI_ID, titre: 'Assemblée générale annuelle', type_echeance: 'Juridique',
                      date_echeance: '2026-12-20', rappel_j_avant: 15, recurrence: 'Annuelle', est_faite: false, notes: 'Convoquer les associés' }],
    sci_documents: [], sci_contacts: [], bilans_comptables: [], dossiers_bancaires: [], bank_presets: [],
    profiles: [{ id: 'u1', user_id: 'u1', email: 'banc@exemple.fr', prenom: 'Banc', nom: 'Essai', role: admin ? 'admin' : 'user', status: 'active' },
               { id: 'u2', user_id: 'u2', email: 'attente@exemple.fr', prenom: 'Sam', nom: 'Attente', role: 'user', status: 'pending' }],
  };
  return {
    profil: { id: 'u1', status: 'active', role: admin ? 'admin' : 'user', first_name: 'Banc', last_name: 'Essai' },
    prefs: { user_id: 'u1', notaire_pct: 7, duree_credit_ans: 20, assurance_mois: 33, seuil_rentabilite: 5, tmi: 30, adresse_bailleur: null, emprunteur: null },
    tables: piege ? pieger(tables, '') : tables,
    indices: indices(),
  };
}
