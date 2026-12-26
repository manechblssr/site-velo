<?php
/**
 * Flèches de France — palmarès et consentements.
 *
 * À coller dans l'extension « Code Snippets » (type : PHP, « Exécuter partout »).
 * FICHIER GÉNÉRÉ par scripts/construire-wp.mjs à partir de wordpress/src/ : ne pas
 * modifier à la main, modifier les sources puis relancer le script.
 *
 * Ce que fait l'extrait :
 *  - garde la base complète du palmarès (noms, clubs, dates) dans des tables
 *    privées du WordPress du club, avec les consentements et un journal ;
 *  - [fdf_panneau]      : panneau de contrôle, pour les éditeurs/admins connectés
 *                         (ou son code collé tel quel : wordpress/page-panneau.html) ;
 *  - [fdf_consentement] : page privée, ne montre rien sans le lien secret reçu par mail
 *                         (ou son code collé tel quel : wordpress/page-mon-consentement.html) ;
 *  - API REST fdf/v1 :
 *      admin/*  (comptes autorisés + nonce) : palmarès, consentements, mails, sauvegarde ;
 *      moi/*    (porteur du lien + e-mail)  : vérifier l'identité, enregistrer son choix ;
 *      public   (tout le monde)             : le palmarès publié, chacun sous son code
 *                                             tant qu'il n'a pas donné son accord.
 *
 * La publication (fdf_construire_publication) est la SEULE sortie publique. Elle
 * suit les mêmes règles que scripts/publication.mjs ; « npm run test:wp » vérifie
 * que les deux donnent le même résultat.
 *
 * Être sûr que c'est la bonne personne :
 *  1. le lien contient un jeton aléatoire de 256 bits placé après « # » (jamais
 *     envoyé dans les journaux du serveur ni dans le Referer) ; seule son
 *     empreinte SHA-256 est stockée ; il n'est envoyé qu'à l'adresse enregistrée ;
 *  2. le lien est lié à cette adresse : si l'adresse change, le lien ne marche plus ;
 *  3. à l'ouverture, la personne doit retaper l'adresse e-mail qui a reçu le lien
 *     (5 erreurs = lien désactivé) ; rien n'est montré avant ;
 *  4. puis elle confirme « c'est bien moi » devant le nom et le club enregistrés ;
 *     « ce n'est pas moi » désactive le lien et le signale dans le panneau.
 */

if (!defined('ABSPATH')) {
	exit;
}

const FDF_DB_VERSION = '4';
const FDF_LIEN_JOURS = 365;
const FDF_ESSAIS_MAX = 5;
const FDF_LOT_MAX = 25;
const FDF_IMPORT_MAX = 1000;
const FDF_CAP_ADMIN = 'edit_others_pages';
/* Pour réserver le panneau à quelques comptes, mettre leurs identifiants ici,
   par exemple ['prenom.nom', 'autre.compte']. Vide = tous les éditeurs et admins. */
const FDF_COMPTES = [];
const FDF_CHAMPS = ['club', 'dept', 'age'];
const FDF_AFFICHAGES = ['tout', 'pseudo', 'choix'];
const FDF_STATUTS = ['attente', 'valide', 'refuse'];
const FDF_FORMULES = ['O', 'A', 'B'];
const FDF_TRANCHES = ['', 'a', 'b', 'c', 'd', 'e'];
const FDF_SEUIL_CLUB = 3;
const FDF_PREMIERE_SAISON = 1954;
const FDF_SITE_URL = 'https://manechblssr.github.io/site-velo/';
const FDF_CONTACT = 'fleches-et-relais-de-france@audax-club-parisien.com';
/* id => [nom affiché, km de référence], dans l'ordre d'affichage du site */
const FDF_FLECHES = [
	'DIEPPE' => ['Dieppe', 192],
	'CHARLEVILLE' => ['Charleville', 245],
	'LE HAVRE' => ['Le Havre', 256],
	'LILLE' => ['Lille', 275],
	'CALAIS' => ['Calais', 301],
	'MONT ST MICHEL' => ['Mont St Michel', 325],
	'CHERBOURG' => ['Cherbourg', 406],
	'NANTES' => ['Nantes', 431],
	'MONTBELIARD' => ['Montbeliard', 465],
	'LA ROCHELLE' => ['La Rochelle', 488],
	'STRASBOURG' => ['Strasbourg', 491],
	'BELLEGARDE' => ['Bellegarde', 584],
	'BREST' => ['Brest', 616],
	'BORDEAUX' => ['Bordeaux', 659],
	'BRIANCON' => ['Briancon', 784],
	'LUCHON' => ['Luchon', 861],
	'HENDAYE' => ['Hendaye', 902],
	'MARSEILLE' => ['Marseille', 911],
	'PERPIGNAN' => ['Perpignan', 983],
	'NICE' => ['Nice', 1025],
];

function fdf_t($nom) {
	global $wpdb;
	return $wpdb->prefix . 'fdf_' . $nom;
}

/* ---------- tables ---------- */

add_action('init', function () {
	if (get_option('fdf_db_version') === FDF_DB_VERSION) {
		return;
	}
	global $wpdb;
	require_once ABSPATH . 'wp-admin/includes/upgrade.php';
	$c = $wpdb->get_charset_collate();
	$flechard = "code char(6) NOT NULL,
  nom varchar(120) NOT NULL DEFAULT '',
  prenom varchar(120) NOT NULL DEFAULT '',
  sexe char(1) NOT NULL DEFAULT 'H',
  dept varchar(10) NOT NULL DEFAULT '',
  pays varchar(60) NOT NULL DEFAULT '',
  tranche varchar(1) NOT NULL DEFAULT '',
  PRIMARY KEY  (code)";
	$homologation = "id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  code char(6) NOT NULL,
  saison smallint(5) unsigned NOT NULL,
  fleche varchar(20) NOT NULL,
  formule char(1) NOT NULL DEFAULT 'B',
  jour varchar(10) DEFAULT NULL,
  num int(10) unsigned DEFAULT NULL,
  club varchar(190) NOT NULL DEFAULT '',
  club_code varchar(20) NOT NULL DEFAULT '',
  fede varchar(20) NOT NULL DEFAULT '',
  med tinyint(1) unsigned NOT NULL DEFAULT 0,
  grp tinyint(1) unsigned NOT NULL DEFAULT 0,
  PRIMARY KEY  (id),
  KEY code (code)";
	foreach (['', '_import'] as $s) {
		dbDelta('CREATE TABLE ' . fdf_t('flechards' . $s) . " (\n  $flechard\n) $c;");
		dbDelta('CREATE TABLE ' . fdf_t('homologations' . $s) . " (\n  $homologation\n) $c;");
	}
	dbDelta('CREATE TABLE ' . fdf_t('consentements') . " (
  code char(6) NOT NULL,
  email varchar(190) NOT NULL DEFAULT '',
  email_lien varchar(190) NOT NULL DEFAULT '',
  token_hash char(64) DEFAULT NULL,
  token_expire datetime DEFAULT NULL,
  essais tinyint(3) unsigned NOT NULL DEFAULT 0,
  envoye datetime DEFAULT NULL,
  confirme datetime DEFAULT NULL,
  signale datetime DEFAULT NULL,
  statut varchar(10) NOT NULL DEFAULT 'attente',
  affichage varchar(10) NOT NULL DEFAULT 'tout',
  champs varchar(60) NOT NULL DEFAULT '',
  pseudo varchar(60) NOT NULL DEFAULT '',
  par varchar(10) NOT NULL DEFAULT '',
  repondu datetime DEFAULT NULL,
  maj datetime DEFAULT NULL,
  PRIMARY KEY  (code),
  KEY token_hash (token_hash)
) $c;");
	dbDelta('CREATE TABLE ' . fdf_t('journal') . " (
  id bigint(20) unsigned NOT NULL AUTO_INCREMENT,
  quand datetime NOT NULL,
  qui varchar(60) NOT NULL DEFAULT '',
  quoi varchar(190) NOT NULL DEFAULT '',
  code char(6) NOT NULL DEFAULT '',
  PRIMARY KEY  (id)
) $c;");
	update_option('fdf_db_version', FDF_DB_VERSION, false);
});

/* ---------- outils ---------- */

function fdf_now() {
	return current_time('mysql', true); // UTC
}

function fdf_jour($dt) {
	return $dt ? substr($dt, 0, 10) : null;
}

function fdf_admin() {
	if (!current_user_can(FDF_CAP_ADMIN)) {
		return false;
	}
	return !FDF_COMPTES || in_array(wp_get_current_user()->user_login, FDF_COMPTES, true);
}

function fdf_erreur($code, $message, $statut = 400, $plus = []) {
	return new WP_Error('fdf_' . $code, $message, array_merge(['status' => $statut], $plus));
}

function fdf_code_ok($code) {
	return is_string($code) && preg_match('/^[A-HJ-NP-Z]{2}-[0-9]{3}$/', $code) === 1;
}

/** Journal des modifications : qui a changé quoi, et quand. */
function fdf_noter($quoi, $code = '', $qui = null) {
	global $wpdb;
	$wpdb->insert(fdf_t('journal'), [
		'quand' => fdf_now(),
		'qui' => mb_substr($qui !== null ? $qui : wp_get_current_user()->user_login, 0, 60),
		'quoi' => mb_substr($quoi, 0, 190),
		'code' => $code,
	]);
	if ($wpdb->insert_id % 200 === 0) {
		$wpdb->query($wpdb->prepare('DELETE FROM ' . fdf_t('journal') . ' WHERE id < %d', $wpdb->insert_id - 5000));
	}
}

/** Le palmarès a changé : la publication sera refaite à la prochaine lecture. */
function fdf_invalider($date = true) {
	delete_option('fdf_publication');
	if ($date) {
		update_option('fdf_maj', current_time('Y-m-d'), false);
	}
}

/** Insertion de plusieurs lignes d'un coup (null accepté). */
function fdf_inserer($table, array $colonnes, array $lignes) {
	global $wpdb;
	foreach (array_chunk($lignes, 100) as $lot) {
		$places = [];
		$valeurs = [];
		foreach ($lot as $l) {
			$p = [];
			foreach ($l as $v) {
				if ($v === null) {
					$p[] = 'NULL';
				} else {
					$p[] = is_int($v) ? '%d' : '%s';
					$valeurs[] = $v;
				}
			}
			$places[] = '(' . implode(',', $p) . ')';
		}
		$sql = "INSERT INTO $table (" . implode(',', $colonnes) . ') VALUES ' . implode(',', $places);
		if ($wpdb->query($wpdb->prepare($sql, $valeurs)) === false) {
			return false;
		}
	}
	return true;
}

/* Sans I ni O (confondus avec 1 et 0), et sans les paires qui se lisent mal. */
function fdf_nouveau_code() {
	global $wpdb;
	$lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
	$exclues = ['AH', 'BZ', 'CC', 'CT', 'FN', 'HH', 'KK', 'KZ', 'LV', 'NS', 'PD', 'PQ', 'PT', 'SA', 'SD', 'SS', 'TG', 'WC', 'WW', 'ZB'];
	$pris = array_flip($wpdb->get_col('SELECT code FROM ' . fdf_t('flechards')));
	do {
		$l = $lettres[random_int(0, 23)] . $lettres[random_int(0, 23)];
		$code = $l . '-' . random_int(100, 999);
	} while (in_array($l, $exclues, true) || isset($pris[$code]));
	return $code;
}

/* ---------- lecture de la base ---------- */

function fdf_flechard_out($r) {
	return [
		'code' => $r['code'],
		'nom' => $r['nom'],
		'prenom' => $r['prenom'],
		'sexe' => $r['sexe'] === 'F' ? 'F' : 'H',
		'dept' => $r['dept'],
		'pays' => $r['pays'],
		'tranche' => $r['tranche'],
	];
}

function fdf_homologation_out($r, $avec_id = false) {
	$h = [
		'code' => $r['code'],
		'saison' => (int) $r['saison'],
		'fleche' => $r['fleche'],
		'formule' => $r['formule'],
		'date' => $r['jour'] ? $r['jour'] : null,
		'num' => $r['num'] === null ? null : (int) $r['num'],
		'club' => $r['club'],
		'clubCode' => $r['club_code'],
		'fede' => $r['fede'],
		'med' => (int) $r['med'],
		'grp' => (int) $r['grp'],
	];
	return $avec_id ? ['id' => (int) $r['id']] + $h : $h;
}

function fdf_flechard($code) {
	global $wpdb;
	return fdf_code_ok($code)
		? $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . fdf_t('flechards') . ' WHERE code = %s', $code), ARRAY_A)
		: null;
}

function fdf_homologations_de($code) {
	global $wpdb;
	return array_map(function ($r) {
		return fdf_homologation_out($r, true);
	}, $wpdb->get_results($wpdb->prepare('SELECT * FROM ' . fdf_t('homologations') . ' WHERE code = %s ORDER BY saison DESC, jour DESC, id DESC', $code), ARRAY_A));
}

/** La base au format fdf-base-1 (celui de prive/base-fleches.json). */
function fdf_base() {
	global $wpdb;
	return [
		'format' => 'fdf-base-1',
		'maj' => (string) get_option('fdf_maj', current_time('Y-m-d')),
		'flechards' => array_map('fdf_flechard_out', $wpdb->get_results('SELECT * FROM ' . fdf_t('flechards') . ' ORDER BY code', ARRAY_A)),
		'homologations' => array_map('fdf_homologation_out', $wpdb->get_results('SELECT * FROM ' . fdf_t('homologations') . ' ORDER BY id', ARRAY_A)),
	];
}

/* ---------- publication ---------- */

function fdf_cle_date($h) {
	return ($h['date'] ?: $h['saison'] . '-12-31') . '|' . str_pad((string) (int) $h['num'], 6, '0', STR_PAD_LEFT);
}

/** Ce qu'une personne a accepté de montrer ; null tant qu'elle n'a rien validé. */
function fdf_identite_publique($p, $licence, $c) {
	if (!$c || $c['statut'] !== 'valide') {
		return null;
	}
	$tout = $c['affichage'] === 'tout';
	$champs = $c['champs'];
	$i = [];
	if ($c['affichage'] === 'pseudo') {
		$i['nom'] = $c['pseudo'] ?: $p['code'];
	} else {
		$i['nom'] = $p['nom'];
		$i['prenom'] = $p['prenom'];
	}
	if (($tout || $champs['club']) && $licence['club'] !== '') {
		$i['club'] = $licence['club'];
		if ($licence['fede'] !== '') {
			$i['fede'] = $licence['fede'];
		}
	}
	if ($tout || $champs['dept']) {
		if ($p['dept'] !== '') {
			$i['dept'] = $p['dept'];
		}
		if ($p['pays'] !== '') {
			$i['pays'] = $p['pays'];
		}
	}
	if (($tout || $champs['age']) && $p['tranche'] !== '') {
		$i['tranche'] = $p['tranche'];
	}
	return $i;
}

function fdf_plus_12_mois($iso) {
	list($y, $m, $d) = array_map('intval', explode('-', $iso));
	return $m === 2 && $d === 29 ? sprintf('%04d-02-28', $y + 1) : sprintf('%04d-%02d-%02d', $y + 1, $m, $d);
}

function fdf_nb_jours($a, $b) {
	return (int) round((strtotime($b . ' 00:00:00 UTC') - strtotime($a . ' 00:00:00 UTC')) / 86400);
}

/** La Complète express : les 20 Flèches en 12 mois au plus. */
function fdf_express($rides, $total) {
	$toutes = [];
	foreach ($rides as $r) {
		$toutes[$r['fleche']] = true;
	}
	if (count($toutes) < $total) {
		return null;
	}
	$datees = [];
	foreach ($rides as $n => $r) {
		if ($r['date'] && substr($r['date'], -6) !== '-01-01') {
			$datees[] = [$r['date'], $n, $r['fleche']];
		}
	}
	sort($datees);
	$best = null;
	$nb = count($datees);
	for ($i = 0; $i < $nb; $i++) {
		$debut = $datees[$i][0];
		$limite = fdf_plus_12_mois($debut);
		$vues = [];
		for ($j = $i; $j < $nb && $datees[$j][0] < $limite; $j++) {
			$vues[$datees[$j][2]] = true;
			if (count($vues) === $total) {
				$fin = $datees[$j][0];
				$jours = fdf_nb_jours($debut, $fin);
				if (!$best || $jours < $best['jours']) {
					$best = ['annee' => (int) substr($fin, 0, 4), 'jours' => $jours];
				}
				break;
			}
		}
	}
	if ($best) {
		return $best;
	}
	$par = [];
	foreach ($rides as $r) {
		$par[$r['saison']][$r['fleche']] = true;
	}
	ksort($par);
	foreach ($par as $an => $s) {
		if (count($s) >= $total) {
			return ['annee' => (int) $an, 'jours' => null];
		}
	}
	return null;
}

/**
 * Base privée → version publique. Tout ce qui n'est pas ajouté ici ne sort pas.
 *
 * @param array $base          format fdf-base-1
 * @param array $fleches       [id => [nom, km]]
 * @param array $consentements code => ['statut', 'affichage', 'champs' => [club, dept, age], 'pseudo']
 */
function fdf_construire_publication($base, $fleches, $consentements) {
	$ids = array_keys($fleches);
	$rang = array_flip($ids);
	$total = count($ids);
	$rides = [];
	foreach ($base['flechards'] as $p) {
		$rides[$p['code']] = [];
	}
	foreach ($base['homologations'] as $h) {
		if (isset($rang[$h['fleche']], $rides[$h['code']])) {
			$rides[$h['code']][] = $h;
		}
	}

	/* fléchards, triés par code : un ordre alphabétique suffirait à retrouver les noms */
	$personnes = $base['flechards'];
	usort($personnes, function ($a, $b) {
		return strcmp($a['code'], $b['code']);
	});
	$flechards = [];
	$laureats = [];
	foreach ($personnes as $p) {
		$mes = $rides[$p['code']];
		if (!$mes || !fdf_code_ok($p['code'])) {
			continue;
		}
		$dernier = null;
		$f = [];
		foreach ($mes as $r) {
			if ($r['club'] !== '' && (!$dernier || strcmp(fdf_cle_date($r), fdf_cle_date($dernier)) > 0)) {
				$dernier = $r;
			}
			$f[] = [$r['saison'], $rang[$r['fleche']], in_array($r['formule'], FDF_FORMULES, true) ? $r['formule'] : 'B'];
		}
		sort($f);
		$ligne = ['c' => $p['code'], 's' => $p['sexe'] === 'F' ? 'F' : 'H', 'f' => $f];
		$licence = ['club' => $dernier ? $dernier['club'] : '', 'fede' => $dernier ? $dernier['fede'] : ''];
		$i = fdf_identite_publique($p, $licence, $consentements[$p['code']] ?? null);
		if ($i) {
			$ligne['i'] = $i;
		}
		$flechards[] = $ligne;
		$e = fdf_express($mes, $total);
		if ($e) {
			$laureats[] = ['c' => $p['code']] + $e;
		}
	}
	usort($laureats, function ($a, $b) {
		return $a['annee'] !== $b['annee'] ? $a['annee'] - $b['annee'] : strcmp($a['c'], $b['c']);
	});

	/* pionniers : premier lauréat de chaque duo Flèche × formule ; seule la saison est publiée */
	$premier = [];
	foreach ($rides as $code => $mes) {
		foreach ($mes as $r) {
			if (!in_array($r['formule'], FDF_FORMULES, true)) {
				continue;
			}
			$k = $r['fleche'] . '|' . $r['formule'];
			$cle = ($r['date'] ?: $r['saison'] . '-12-31') . '|' . ($r['num'] === null ? '9999999' : str_pad((string) $r['num'], 7, '0', STR_PAD_LEFT)) . '|' . $code;
			if (!isset($premier[$k]) || strcmp($cle, $premier[$k][0]) < 0) {
				$premier[$k] = [$cle, $code, $r['saison']];
			}
		}
	}
	$pionniers = [];
	foreach ($ids as $id) {
		foreach (FDF_FORMULES as $fo) {
			$p = $premier["$id|$fo"] ?? null;
			$pionniers[$id][$fo] = $p ? [$p[1], $p[2]] : null;
		}
	}

	/* clubs : agrégats seulement, chiffres masqués sous le seuil */
	$agr = [];
	foreach ($rides as $code => $mes) {
		foreach ($mes as $r) {
			$nom = $r['club'] !== '' ? $r['club'] : '(sans club)';
			if (!isset($agr[$nom])) {
				$agr[$nom] = ['nom' => (string) $nom, 'code' => '', 'membres' => [], 'nb' => 0, 'km' => 0, 'O' => 0, 'A' => 0, 'B' => 0, 'saisons' => []];
			}
			$a = &$agr[$nom];
			if ($r['clubCode'] !== '' && ($a['code'] === '' || strcmp($r['clubCode'], $a['code']) < 0)) {
				$a['code'] = $r['clubCode'];
			}
			$km = $fleches[$r['fleche']][1];
			$a['membres'][$code] = true;
			$a['nb']++;
			$a['km'] += $km;
			$a[in_array($r['formule'], FDF_FORMULES, true) ? $r['formule'] : 'B']++;
			if (!isset($a['saisons'][$r['saison']])) {
				$a['saisons'][$r['saison']] = ['nb' => 0, 'km' => 0, 'membres' => []];
			}
			$a['saisons'][$r['saison']]['nb']++;
			$a['saisons'][$r['saison']]['km'] += $km;
			$a['saisons'][$r['saison']]['membres'][$code] = true;
			unset($a);
		}
	}
	usort($agr, function ($a, $b) {
		return strcmp($a['nom'], $b['nom']);
	});
	$clubs = [];
	foreach ($agr as $a) {
		$ligne = ['nom' => $a['nom'], 'code' => $a['code'], 'membres' => count($a['membres'])];
		if ($ligne['membres'] >= FDF_SEUIL_CLUB) {
			ksort($a['saisons']);
			$masquees = 0;
			$voisine = null;
			foreach ($a['saisons'] as $an => $s) {
				$a['saisons'][$an]['masque'] = count($s['membres']) < FDF_SEUIL_CLUB;
				if ($a['saisons'][$an]['masque']) {
					$masquees++;
				} elseif ($voisine === null || $s['nb'] < $a['saisons'][$voisine]['nb']) {
					$voisine = $an;
				}
			}
			/* une seule saison masquée se retrouverait par soustraction : on masque aussi la plus petite des autres */
			if ($masquees === 1 && $voisine !== null) {
				$a['saisons'][$voisine]['masque'] = true;
			}
			$saisons = [];
			foreach ($a['saisons'] as $an => $s) {
				$saisons[] = $s['masque'] ? [$an] : [$an, $s['nb'], $s['km']];
			}
			$ligne += ['nb' => $a['nb'], 'km' => $a['km'], 'O' => $a['O'], 'A' => $a['A'], 'B' => $a['B'], 'saisons' => $saisons];
		}
		$clubs[] = $ligne;
	}

	return [
		'format' => 1,
		'maj' => $base['maj'],
		'seuil' => FDF_SEUIL_CLUB,
		'fleches' => $ids,
		'flechards' => $flechards,
		'pionniers' => $pionniers,
		'express' => $laureats,
		'clubs' => $clubs,
	];
}

function fdf_consentements_valides() {
	global $wpdb;
	$out = [];
	foreach ($wpdb->get_results('SELECT code, statut, affichage, champs, pseudo FROM ' . fdf_t('consentements') . " WHERE statut = 'valide'", ARRAY_A) as $r) {
		$r['champs'] = fdf_champs_out($r['champs']);
		$out[$r['code']] = $r;
	}
	return $out;
}

/** Le JSON public, gardé en mémoire jusqu'à la prochaine modification. */
function fdf_publication_json() {
	$json = get_option('fdf_publication');
	if (!is_string($json) || $json === '') {
		$json = wp_json_encode(
			fdf_construire_publication(fdf_base(), FDF_FLECHES, fdf_consentements_valides()),
			JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES
		);
		update_option('fdf_publication', $json, false);
	}
	return $json;
}

/* ---------- consentements ---------- */

function fdf_row($code) {
	global $wpdb;
	return $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . fdf_t('consentements') . ' WHERE code = %s', $code), ARRAY_A);
}

function fdf_save($code, array $data) {
	global $wpdb;
	$avant = fdf_row($code);
	$data['maj'] = fdf_now();
	if ($avant) {
		$wpdb->update(fdf_t('consentements'), $data, ['code' => $code]);
	} else {
		$data['code'] = $code;
		$wpdb->insert(fdf_t('consentements'), $data);
	}
	if (array_intersect(['statut', 'affichage', 'champs', 'pseudo'], array_keys($data))) {
		fdf_invalider(false);
	}
	/* Accord retiré : l'ancien code a été publié à côté du nom, il ne protège
	   plus rien. La personne en reçoit un neuf. */
	if ($avant && $avant['statut'] === 'valide' && isset($data['statut']) && $data['statut'] !== 'valide') {
		$code = fdf_changer_code($code);
	}
	return fdf_row($code);
}

function fdf_changer_code($ancien) {
	global $wpdb;
	$nouveau = fdf_nouveau_code();
	foreach (['flechards', 'homologations', 'consentements', 'journal'] as $t) {
		$wpdb->update(fdf_t($t), ['code' => $nouveau], ['code' => $ancien]);
	}
	fdf_invalider();
	return $nouveau;
}

function fdf_sans_lien() {
	return ['token_hash' => null, 'token_expire' => null, 'email_lien' => '', 'essais' => 0];
}

function fdf_champs_in($v) {
	$v = is_array($v) ? array_keys(array_filter($v)) : explode(',', (string) $v);
	return implode(',', array_values(array_intersect(FDF_CHAMPS, array_map('strval', $v))));
}

function fdf_champs_out($csv) {
	$on = array_filter(explode(',', (string) $csv));
	$r = [];
	foreach (FDF_CHAMPS as $k) {
		$r[$k] = in_array($k, $on, true);
	}
	return $r;
}

function fdf_meme_email($a, $b) {
	$a = strtolower(trim((string) $a));
	$b = strtolower(trim((string) $b));
	return $a !== '' && hash_equals($a, $b);
}

function fdf_lien_actif($r) {
	return $r && $r['token_hash'] && $r['token_expire'] > fdf_now() && fdf_meme_email($r['email'], $r['email_lien']);
}

/** Dossier tel que le panneau le voit (jamais l'empreinte du jeton). */
function fdf_admin_out($r) {
	if (!$r) {
		return null;
	}
	return [
		'code' => $r['code'],
		'email' => $r['email'],
		'statut' => $r['statut'],
		'affichage' => $r['affichage'],
		'champs' => fdf_champs_out($r['champs']),
		'pseudo' => $r['pseudo'],
		'par' => $r['par'],
		'envoye' => fdf_jour($r['envoye']),
		'confirme' => fdf_jour($r['confirme']),
		'signale' => fdf_jour($r['signale']),
		'repondu' => fdf_jour($r['repondu']),
		'lienActif' => fdf_lien_actif($r),
	];
}

/* Pseudonyme « à l'armée » : prénom de l'alphabet radio + initiale, unique. */
function fdf_pseudo($sauf = '') {
	global $wpdb;
	$noms = ['Anatole', 'Berthe', 'Célestin', 'Désiré', 'Eugène', 'François', 'Gaston', 'Henri', 'Irma', 'Joseph', 'Kléber', 'Louis', 'Marcel', 'Nicolas', 'Oscar', 'Pierre', 'Quentin', 'Raoul', 'Suzanne', 'Thérèse', 'Ursule', 'Victor', 'William', 'Xavier', 'Yvonne', 'Zoé'];
	$pris = array_flip($wpdb->get_col('SELECT pseudo FROM ' . fdf_t('consentements') . " WHERE pseudo <> ''"));
	$pris[$sauf] = true;
	for ($i = 0; $i < 400; $i++) {
		$p = $noms[random_int(0, 25)] . ' ' . chr(65 + random_int(0, 25)) . '.';
		if ($i > 200) {
			$p .= ' ' . random_int(10, 99);
		}
		if (!isset($pris[$p])) {
			return $p;
		}
	}
	return 'Fléchard ' . random_int(1000, 9999);
}

/* ---------- pages ---------- */

/* Page privée : celle qui contient le code de la page (id="fdf-moi") ou le
   shortcode [fdf_consentement]. Une page publiée est préférée à un brouillon. */
function fdf_page_moi_url() {
	foreach (['publish', ['private', 'draft', 'pending']] as $statuts) {
		foreach (['fdf-moi', '[fdf_consentement]'] as $cherche) {
			$ids = get_posts([
				'post_type' => 'page',
				'post_status' => $statuts,
				's' => $cherche,
				'fields' => 'ids',
				'numberposts' => 1,
			]);
			if ($ids) {
				return get_permalink($ids[0]);
			}
		}
	}
	return home_url('/mon-consentement/');
}

function fdf_page_sensible($p) {
	if (!$p) {
		return false;
	}
	$c = $p->post_content;
	return has_shortcode($c, 'fdf_consentement') || has_shortcode($c, 'fdf_panneau')
		|| strpos($c, 'id="fdf-moi"') !== false || strpos($c, 'id="fdf-panneau"') !== false;
}

/* ---------- mail ---------- */

function fdf_mail_sujet() {
	return 'Flèches de France : votre accord pour afficher votre nom au palmarès';
}

/* Le code n'y est pas : un mail parti à la mauvaise adresse dirait à un inconnu
   quelle ligne du palmarès est la sienne. Il est donné sur la page, une fois
   l'identité confirmée. */
function fdf_mail_corps($p, $lien) {
	$qui = trim($p['prenom'] . ' ' . $p['nom']);
	return "Bonjour $qui,

L'Audax Club Parisien publie en ligne le palmarès des Flèches de France : la liste des Flèches homologuées, avec la saison et la formule de chacune.

Vous y êtes déjà, mais sans votre nom : vous apparaissez sous un code tiré au hasard. Nous ne mettrons votre nom qu'avec votre accord.

Pour choisir ce que le palmarès affiche, ouvrez votre lien personnel :
$lien

La page vous demandera l'adresse e-mail qui a reçu ce message, puis de confirmer votre nom. Vous pourrez ensuite :
- tout afficher : nom, prénom, club, département, tranche d'âge ;
- garder l'anonymat sous un pseudonyme, du genre « Kléber V. » ;
- afficher votre nom et choisir le reste case par case ;
- refuser, et rester sous un code.

Votre e-mail, votre téléphone et votre adresse ne sont jamais publiés. Vous pouvez changer d'avis quand vous voulez avec le même lien, pendant un an. Si vous ne répondez pas, rien ne change : vous restez sous votre code.

Ce lien ouvre votre page à vous, merci de ne pas transférer ce message.

Bonne route,

Les Flèches de France
Audax Club Parisien
" . FDF_CONTACT;
}

/** Crée un lien lié à l'adresse actuelle, envoie le mail ; en cas d'échec, rien ne change. */
function fdf_envoyer_un($code) {
	$code = (string) $code;
	$p = fdf_flechard($code);
	$r = $p ? fdf_row($code) : null;
	if (!$r || !is_email($r['email'])) {
		return ['code' => $code, 'ok' => false, 'erreur' => 'Pas d’e-mail valide enregistré.'];
	}
	if ($r['statut'] !== 'attente') {
		return ['code' => $code, 'ok' => false, 'erreur' => 'La personne a déjà répondu.'];
	}
	$jeton = rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
	$ok = wp_mail($r['email'], fdf_mail_sujet(), fdf_mail_corps($p, fdf_page_moi_url() . '#t=' . $jeton), [
		'Content-Type: text/plain; charset=UTF-8',
		'Reply-To: ' . FDF_CONTACT,
	]);
	if (!$ok) {
		return ['code' => $code, 'ok' => false, 'erreur' => 'Le serveur n’a pas pu envoyer le mail.'];
	}
	$d = [
		'token_hash' => hash('sha256', $jeton),
		'token_expire' => gmdate('Y-m-d H:i:s', time() + FDF_LIEN_JOURS * DAY_IN_SECONDS),
		'email_lien' => $r['email'],
		'essais' => 0,
		'envoye' => fdf_now(),
		'confirme' => null,
		'signale' => null,
	];
	if (!$r['pseudo']) {
		$d['pseudo'] = fdf_pseudo();
	}
	fdf_noter('Mail de consentement envoyé', $code);
	return ['code' => $code, 'ok' => true, 'dossier' => fdf_admin_out(fdf_save($code, $d))];
}

/* ---------- accès par lien secret + e-mail ---------- */

function fdf_cle_ip() {
	return 'fdf_essais_' . md5($_SERVER['REMOTE_ADDR'] ?? '');
}

function fdf_essai_rate() {
	set_transient(fdf_cle_ip(), (int) get_transient(fdf_cle_ip()) + 1, HOUR_IN_SECONDS);
}

/** Retrouve le dossier par le jeton (sans rien révéler). La limite par adresse
    IP ne vaut que pour les jetons inconnus : derrière le serveur du club, tout le
    monde peut avoir la même adresse, et un inconnu ne doit pas pouvoir bloquer
    ceux qui ont un vrai lien. Eux ont droit à cinq essais par lien. */
function fdf_par_jeton($t) {
	global $wpdb;
	$t = is_string($t) ? $t : '';
	$r = preg_match('/^[A-Za-z0-9_-]{40,60}$/', $t) ? $wpdb->get_row($wpdb->prepare(
		'SELECT * FROM ' . fdf_t('consentements') . ' WHERE token_hash = %s',
		hash('sha256', $t)
	), ARRAY_A) : null;
	if (fdf_lien_actif($r)) {
		return $r;
	}
	if ((int) get_transient(fdf_cle_ip()) >= 30) {
		return fdf_erreur('limite', 'Trop de tentatives, réessayez dans une heure.', 429);
	}
	fdf_essai_rate();
	return fdf_erreur('lien', 'Ce lien n’est pas valide, a expiré ou a été remplacé par un plus récent.', 404);
}

/** Jeton + adresse e-mail exacte qui a reçu le lien. 5 erreurs = lien désactivé. */
function fdf_verifier(WP_REST_Request $q, $confirmation_requise = true) {
	$r = fdf_par_jeton($q['t']);
	if (is_wp_error($r)) {
		return $r;
	}
	if (!is_string($q['email']) || !fdf_meme_email($q['email'], $r['email_lien'])) {
		$essais = (int) $r['essais'] + 1;
		if ($essais >= FDF_ESSAIS_MAX) {
			fdf_save($r['code'], fdf_sans_lien());
			fdf_noter('Lien désactivé après ' . FDF_ESSAIS_MAX . ' adresses fausses', $r['code'], '');
			return fdf_erreur('bloque', 'Trop d’adresses incorrectes : ce lien est désactivé. Demandez-en un nouveau à l’organisation.', 403);
		}
		fdf_save($r['code'], ['essais' => $essais]);
		$reste = FDF_ESSAIS_MAX - $essais;
		return fdf_erreur('email', 'Cette adresse ne correspond pas à celle qui a reçu le lien. Encore ' . $reste . ' essai' . ($reste > 1 ? 's' : '') . '.', 403);
	}
	if ((int) $r['essais'] > 0) {
		$r = fdf_save($r['code'], ['essais' => 0]);
	}
	if ($confirmation_requise && !$r['confirme']) {
		return fdf_erreur('confirmer', 'Confirmez d’abord votre identité.', 403);
	}
	return $r;
}

function fdf_moi_out($r) {
	$p = fdf_flechard($r['code']);
	if (!$p) {
		return fdf_erreur('lien', 'Ce dossier n’existe plus.', 404);
	}
	$mes = fdf_homologations_de($r['code']);
	$km = 0;
	$club = '';
	foreach ($mes as $h) {
		$km += FDF_FLECHES[$h['fleche']][1] ?? 0;
		$club = $club !== '' ? $club : $h['club'];
	}
	/* Avant « c'est bien moi », juste de quoi se reconnaître. */
	if (!$r['confirme']) {
		return ['confirme' => false, 'ident' => ['nom' => $p['nom'], 'prenom' => $p['prenom'], 'club' => $club]];
	}
	return [
		'ident' => [
			'nom' => $p['nom'],
			'prenom' => $p['prenom'],
			'club' => $club,
			'dept' => $p['dept'],
			'pays' => $p['pays'],
			'tranche' => $p['tranche'],
			'nb' => count($mes),
			'km' => $km,
		],
		'code' => $r['code'],
		'confirme' => true,
		'statut' => $r['statut'],
		/* rien n'est choisi à la place de la personne */
		'affichage' => $r['statut'] === 'valide' ? $r['affichage'] : '',
		'champs' => fdf_champs_out($r['statut'] === 'valide' ? $r['champs'] : ''),
		'pseudo' => $r['pseudo'],
		'expire' => fdf_jour($r['token_expire']),
		'palmares' => FDF_SITE_URL . '#/annuaire/' . $r['code'],
		'contact' => FDF_CONTACT,
	];
}

/* ---------- palmarès : saisie depuis le panneau ---------- */

function fdf_nom_fleche($id) {
	return isset(FDF_FLECHES[$id]) ? 'Paris-' . FDF_FLECHES[$id][0] : $id;
}

function fdf_texte($v, $max) {
	return is_scalar($v) ? mb_substr(sanitize_text_field((string) $v), 0, $max) : '';
}

/** Identité envoyée par le panneau, vérifiée. */
function fdf_flechard_in($q) {
	$d = [
		'nom' => mb_strtoupper(fdf_texte($q['nom'] ?? '', 120)),
		'prenom' => fdf_texte($q['prenom'] ?? '', 120),
		'sexe' => ($q['sexe'] ?? '') === 'F' ? 'F' : 'H',
		'dept' => fdf_texte($q['dept'] ?? '', 10),
		'pays' => mb_strtoupper(fdf_texte($q['pays'] ?? '', 60)),
		'tranche' => in_array($q['tranche'] ?? '', FDF_TRANCHES, true) ? (string) ($q['tranche'] ?? '') : '',
	];
	return $d['nom'] === '' ? fdf_erreur('nom', 'Il faut au moins un nom.') : $d;
}

/** Homologation envoyée par le panneau, vérifiée. À l'import, on garde les dates
    telles qu'elles sont dans le classeur, même décalées par rapport à la saison. */
function fdf_homologation_in($q, $import = false) {
	$saison = absint($q['saison'] ?? 0);
	$max = (int) current_time('Y') + 1;
	if ($saison < FDF_PREMIERE_SAISON || $saison > $max) {
		return fdf_erreur('saison', 'La saison doit être comprise entre ' . FDF_PREMIERE_SAISON . " et $max.");
	}
	$fleche = is_string($q['fleche'] ?? null) ? $q['fleche'] : '';
	if (!isset(FDF_FLECHES[$fleche])) {
		return fdf_erreur('fleche', 'Choisissez une des 20 Flèches.');
	}
	if (!in_array($q['formule'] ?? '', FDF_FORMULES, true)) {
		return fdf_erreur('formule', 'Choisissez Or, Argent ou Bronze.');
	}
	$jour = is_string($q['date'] ?? null) ? $q['date'] : '';
	if ($jour !== '' && (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $jour, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1]))) {
		return fdf_erreur('date', 'Cette date n’existe pas.');
	}
	if (!$import && $jour !== '' && abs((int) substr($jour, 0, 4) - $saison) > 1) {
		return fdf_erreur('date', "La date ne correspond pas à la saison $saison.");
	}
	$num = $q['num'] ?? null;
	if ($num !== null && $num !== '' && (!is_numeric($num) || (int) $num < 1 || (int) $num > 999999)) {
		return fdf_erreur('num', 'Le numéro d’homologation doit être un nombre.');
	}
	return [
		'saison' => $saison,
		'fleche' => $fleche,
		'formule' => $q['formule'],
		'jour' => $jour !== '' ? $jour : null,
		'num' => $num === null || $num === '' ? null : (int) $num,
		'club' => fdf_texte($q['club'] ?? '', 190),
		'club_code' => fdf_texte($q['clubCode'] ?? '', 20),
		'fede' => fdf_texte($q['fede'] ?? '', 20),
		'med' => empty($q['med']) ? 0 : 1,
		'grp' => empty($q['grp']) ? 0 : 1,
	];
}

function fdf_fiche($code) {
	$p = fdf_flechard($code);
	return $p
		? ['flechard' => fdf_flechard_out($p), 'homologations' => fdf_homologations_de($code), 'dossier' => fdf_admin_out(fdf_row($code))]
		: fdf_erreur('inconnu', 'Ce fléchard n’existe pas ou a changé de code.', 404);
}

function fdf_libelle($h) {
	$f = ['O' => 'Or', 'A' => 'Argent', 'B' => 'Bronze'];
	return fdf_nom_fleche($h['fleche']) . ' ' . $h['saison'] . ' ' . ($f[$h['formule']] ?? '') . ($h['num'] ? ' n° ' . $h['num'] : '');
}

/* ---------- routes REST ---------- */

add_action('rest_api_init', function () {
	/* Tout est en POST, même les lectures : le serveur du club garde des copies
	   des pages (cache nginx), et ne le fait jamais pour un POST. */
	$admin = function ($methode, $chemin, $rappel) {
		register_rest_route('fdf/v1', '/admin/' . $chemin, [
			'methods' => $methode,
			'permission_callback' => 'fdf_admin',
			'callback' => $rappel,
		]);
	};
	$libre = function ($methode, $chemin, $rappel) {
		register_rest_route('fdf/v1', '/' . $chemin, [
			'methods' => $methode,
			'permission_callback' => '__return_true',
			'callback' => $rappel,
		]);
	};

	/* Tout ce qu'il faut pour ouvrir le panneau : les personnes, leur nombre de
	   Flèches, leur dernier club, et les dossiers de consentement. */
	$admin('POST', 'liste', function () {
		global $wpdb;
		$agr = [];
		$clubs = [];
		$nums = [];
		foreach ($wpdb->get_results('SELECT code, saison, fleche, num, club, club_code, fede FROM ' . fdf_t('homologations') . ' ORDER BY saison, jour, id', ARRAY_A) as $h) {
			if (!isset($agr[$h['code']])) {
				$agr[$h['code']] = ['nb' => 0, 'der' => 0, 'club' => ''];
			}
			$agr[$h['code']]['nb']++;
			$agr[$h['code']]['der'] = (int) $h['saison'];
			if ($h['club'] !== '') {
				$agr[$h['code']]['club'] = $h['club'];
				$clubs[$h['club']] = [$h['club_code'], $h['fede']];
			}
			$nums[$h['fleche']] = max($nums[$h['fleche']] ?? 0, (int) $h['num']);
		}
		$personnes = [];
		foreach ($wpdb->get_results('SELECT * FROM ' . fdf_t('flechards'), ARRAY_A) as $p) {
			$personnes[] = fdf_flechard_out($p) + ($agr[$p['code']] ?? ['nb' => 0, 'der' => 0, 'club' => '']);
		}
		$dossiers = [];
		foreach ($wpdb->get_results('SELECT * FROM ' . fdf_t('consentements'), ARRAY_A) as $r) {
			$dossiers[$r['code']] = fdf_admin_out($r);
		}
		ksort($clubs);
		$out = [];
		foreach ($clubs as $nom => $c) {
			$out[] = [(string) $nom, $c[0], $c[1]];
		}
		return [
			'maj' => get_option('fdf_maj', null) ?: null,
			'flechards' => $personnes,
			'homologations' => array_sum(array_column($agr, 'nb')),
			'dossiers' => (object) $dossiers,
			'clubs' => $out,
			'nums' => (object) $nums,
			'site' => FDF_SITE_URL,
			'pagePrivee' => fdf_page_moi_url(),
			'mailExemple' => ['sujet' => fdf_mail_sujet(), 'corps' => fdf_mail_corps(['prenom' => 'Camille', 'nom' => 'EXEMPLE'], '[lien personnel, créé au moment de l’envoi]')],
		];
	});

	$admin('POST', 'fiche', function (WP_REST_Request $q) {
		return fdf_fiche($q['code']);
	});

	/* Ajouter une personne (sans code) ou corriger son identité (avec code). */
	$admin('POST', 'flechard', function (WP_REST_Request $q) {
		global $wpdb;
		$d = fdf_flechard_in($q);
		if (is_wp_error($d)) {
			return $d;
		}
		if ($q['code']) {
			if (!fdf_flechard($q['code'])) {
				return fdf_erreur('inconnu', 'Ce fléchard n’existe pas ou a changé de code.', 404);
			}
			$wpdb->update(fdf_t('flechards'), $d, ['code' => $q['code']]);
			$code = $q['code'];
			fdf_noter('Identité corrigée', $code);
		} else {
			$memes = $wpdb->get_col($wpdb->prepare('SELECT code FROM ' . fdf_t('flechards') . ' WHERE nom = %s AND prenom = %s', $d['nom'], $d['prenom']));
			if ($memes && !$q['forcer']) {
				return fdf_erreur('doublon', $d['prenom'] . ' ' . $d['nom'] . ' existe déjà (' . implode(', ', $memes) . ').', 409);
			}
			$code = fdf_nouveau_code();
			$wpdb->insert(fdf_t('flechards'), ['code' => $code] + $d);
			fdf_noter('Fléchard ajouté', $code);
		}
		fdf_invalider();
		return fdf_fiche($code);
	});

	/* Ajouter une homologation (sans id) ou la corriger (avec id). */
	$admin('POST', 'homologation', function (WP_REST_Request $q) {
		global $wpdb;
		$t = fdf_t('homologations');
		$d = fdf_homologation_in($q);
		if (is_wp_error($d)) {
			return $d;
		}
		$id = absint($q['id']);
		if (!fdf_flechard($q['code'])) {
			return fdf_erreur('inconnu', 'Ce fléchard n’existe pas ou a changé de code.', 404);
		}
		if ($id && !$wpdb->get_var($wpdb->prepare("SELECT id FROM $t WHERE id = %d AND code = %s", $id, $q['code']))) {
			return fdf_erreur('inconnue', 'Cette homologation a été supprimée entre-temps.', 404);
		}
		if (!$q['forcer']) {
			if ($d['num'] && $wpdb->get_var($wpdb->prepare("SELECT id FROM $t WHERE fleche = %s AND num = %d AND id <> %d", $d['fleche'], $d['num'], $id))) {
				return fdf_erreur('doublon', 'Le numéro ' . $d['num'] . ' est déjà pris sur ' . fdf_nom_fleche($d['fleche']) . '.', 409);
			}
			$meme = $wpdb->get_results($wpdb->prepare("SELECT id, jour FROM $t WHERE code = %s AND fleche = %s AND saison = %d AND id <> %d", $q['code'], $d['fleche'], $d['saison'], $id), ARRAY_A);
			foreach ($meme as $m) {
				if ($m['jour'] === $d['jour'] || !$m['jour'] || !$d['jour']) {
					return fdf_erreur('doublon', 'Cette personne a déjà ' . fdf_nom_fleche($d['fleche']) . ' en ' . $d['saison'] . '.', 409);
				}
			}
		}
		if ($d['club'] !== '' && $d['club_code'] === '') {
			$d['club_code'] = (string) $wpdb->get_var($wpdb->prepare("SELECT club_code FROM $t WHERE club = %s AND club_code <> '' ORDER BY id DESC LIMIT 1", $d['club']));
		}
		if ($id) {
			$wpdb->update($t, $d, ['id' => $id]);
			fdf_noter('Corrigé : ' . fdf_libelle($d), $q['code']);
		} else {
			$wpdb->insert($t, ['code' => $q['code']] + $d);
			fdf_noter('Ajouté : ' . fdf_libelle($d), $q['code']);
		}
		fdf_invalider();
		return fdf_fiche($q['code']);
	});

	$admin('POST', 'homologation-supprimer', function (WP_REST_Request $q) {
		global $wpdb;
		$r = $wpdb->get_row($wpdb->prepare('SELECT * FROM ' . fdf_t('homologations') . ' WHERE id = %d', absint($q['id'])), ARRAY_A);
		if (!$r) {
			return fdf_erreur('inconnue', 'Cette homologation est déjà supprimée.', 404);
		}
		$wpdb->delete(fdf_t('homologations'), ['id' => $r['id']]);
		$h = fdf_homologation_out($r);
		fdf_noter('Supprimé : ' . fdf_libelle($h), $r['code']);
		fdf_invalider();
		return fdf_fiche($r['code']) + ['supprimee' => $h];
	});

	/* Effacer quelqu'un (droit à l'effacement, ou fiche créée par erreur) :
	   identité, homologations, consentement. Le code saisi sert de confirmation. */
	$admin('POST', 'flechard-supprimer', function (WP_REST_Request $q) {
		global $wpdb;
		if (!fdf_flechard($q['code']) || $q['confirmation'] !== $q['code']) {
			return fdf_erreur('confirmation', 'Recopiez le code du fléchard pour confirmer.');
		}
		foreach (['homologations', 'consentements', 'journal', 'flechards'] as $t) {
			$wpdb->delete(fdf_t($t), ['code' => $q['code']]);
		}
		fdf_noter('Fiche ' . $q['code'] . ' effacée');
		fdf_invalider();
		return ['ok' => true];
	});

	/* Import de la base complète, par morceaux, dans des tables d'attente.
	   La base en place n'est remplacée qu'à la fin, si le compte y est. */
	$admin('POST', 'importer', function (WP_REST_Request $q) {
		global $wpdb;
		$fi = fdf_t('flechards_import');
		$hi = fdf_t('homologations_import');
		if ($q['etape'] === 'debut') {
			$wpdb->query("DELETE FROM $fi");
			$wpdb->query("DELETE FROM $hi");
			return ['ok' => true];
		}
		if ($q['etape'] === 'lot') {
			$lf = is_array($q['flechards']) ? $q['flechards'] : [];
			$lh = is_array($q['homologations']) ? $q['homologations'] : [];
			if (count($lf) + count($lh) > FDF_IMPORT_MAX) {
				return fdf_erreur('lot', 'Lot trop gros.');
			}
			$a = [];
			foreach ($lf as $p) {
				$d = is_array($p) ? fdf_flechard_in($p) : null;
				if (!is_array($d) || !fdf_code_ok($p['code'] ?? '')) {
					return fdf_erreur('import', 'Fichier illisible : une fiche n’a pas de nom ou de code valable.');
				}
				$d['nom'] = fdf_texte($p['nom'], 120);
				$d['pays'] = fdf_texte($p['pays'] ?? '', 60);
				$a[] = array_values(['code' => $p['code']] + $d);
			}
			$b = [];
			foreach ($lh as $h) {
				$d = is_array($h) ? fdf_homologation_in($h, true) : null;
				if (is_wp_error($d)) {
					return fdf_erreur('import', 'Homologation refusée (' . fdf_texte($h['fleche'] ?? '', 20) . ' ' . absint($h['saison'] ?? 0) . ') : ' . $d->get_error_message());
				}
				if (!$d || !fdf_code_ok($h['code'] ?? '')) {
					return fdf_erreur('import', 'Fichier illisible : une homologation n’a pas de fléchard.');
				}
				$b[] = array_values(['code' => $h['code']] + $d);
			}
			$ok = (!$a || fdf_inserer($fi, ['code', 'nom', 'prenom', 'sexe', 'dept', 'pays', 'tranche'], $a))
				&& (!$b || fdf_inserer($hi, ['code', 'saison', 'fleche', 'formule', 'jour', 'num', 'club', 'club_code', 'fede', 'med', 'grp'], $b));
			return $ok ? ['ok' => true] : fdf_erreur('import', 'La base de données a refusé ce lot.', 500);
		}
		if ($q['etape'] === 'fin') {
			$nf = (int) $wpdb->get_var("SELECT COUNT(*) FROM $fi");
			$nh = (int) $wpdb->get_var("SELECT COUNT(*) FROM $hi");
			if (!$nf || $nf !== absint($q['nbFlechards']) || $nh !== absint($q['nbHomologations'])) {
				return fdf_erreur('import', "Import incomplet ($nf fléchards, $nh homologations reçus) : la base en place n’a pas changé.");
			}
			$orphelines = (int) $wpdb->get_var("SELECT COUNT(*) FROM $hi h LEFT JOIN $fi f ON f.code = h.code WHERE f.code IS NULL");
			if ($orphelines) {
				return fdf_erreur('import', "$orphelines homologations sans fléchard : la base en place n’a pas changé.");
			}
			$cf = 'code, nom, prenom, sexe, dept, pays, tranche';
			$ch = 'code, saison, fleche, formule, jour, num, club, club_code, fede, med, grp';
			$wpdb->query('START TRANSACTION');
			$ok = $wpdb->query('DELETE FROM ' . fdf_t('flechards')) !== false
				&& $wpdb->query('DELETE FROM ' . fdf_t('homologations')) !== false
				&& $wpdb->query('INSERT INTO ' . fdf_t('flechards') . " ($cf) SELECT $cf FROM $fi") !== false
				&& $wpdb->query('INSERT INTO ' . fdf_t('homologations') . " ($ch) SELECT $ch FROM $hi ORDER BY id") !== false;
			$wpdb->query($ok ? 'COMMIT' : 'ROLLBACK');
			if (!$ok) {
				return fdf_erreur('import', 'La base de données a refusé l’import : la base en place n’a pas changé.', 500);
			}
			$wpdb->query("DELETE FROM $fi");
			$wpdb->query("DELETE FROM $hi");
			fdf_noter("Base importée : $nf fléchards, $nh homologations");
			fdf_invalider();
			return ['ok' => true];
		}
		return fdf_erreur('etape', 'Étape inconnue.');
	});

	/* Copie complète, à garder en lieu sûr. Elle se réimporte telle quelle. */
	$admin('POST', 'sauvegarde', function () {
		global $wpdb;
		$c = [];
		foreach ($wpdb->get_results('SELECT * FROM ' . fdf_t('consentements'), ARRAY_A) as $r) {
			$c[] = array_diff_key(fdf_admin_out($r), ['lienActif' => 1]);
		}
		fdf_noter('Sauvegarde téléchargée');
		return fdf_base() + ['consentements' => $c];
	});

	$admin('POST', 'journal', function () {
		global $wpdb;
		return ['lignes' => $wpdb->get_results('SELECT quand, qui, quoi, code FROM ' . fdf_t('journal') . ' ORDER BY id DESC LIMIT 200', ARRAY_A)];
	});

	/* ---- consentements, côté panneau ---- */

	$admin('POST', 'dossier', function (WP_REST_Request $q) {
		$code = $q['code'];
		if (!fdf_flechard($code)) {
			return fdf_erreur('inconnu', 'Ce fléchard n’existe pas ou a changé de code.', 404);
		}
		$avant = fdf_row($code);
		$d = [];
		if ($q->has_param('email')) {
			$brut = is_string($q['email']) ? trim($q['email']) : '';
			$m = sanitize_email($brut);
			if ($brut !== '' && !is_email($m)) {
				return fdf_erreur('email', 'E-mail invalide.');
			}
			$d['email'] = $m;
			// le lien envoyé à l'ancienne adresse ne doit plus servir
			if ($avant && !fdf_meme_email($m, $avant['email'])) {
				$d = array_merge($d, fdf_sans_lien(), ['signale' => null]);
			}
		}
		if ($q->has_param('statut') && in_array($q['statut'], FDF_STATUTS, true)) {
			$d['statut'] = $q['statut'];
			$d['par'] = $q['statut'] === 'attente' ? '' : 'admin';
			$noms = ['attente' => 'remis en attente', 'valide' => 'validé par un admin', 'refuse' => 'refusé, saisi par un admin'];
			fdf_noter('Consentement ' . $noms[$q['statut']], $code);
			if (!$avant || !$avant['pseudo']) {
				$d['pseudo'] = fdf_pseudo();
			}
		}
		if ($q->has_param('affichage') && in_array($q['affichage'], FDF_AFFICHAGES, true)) {
			$d['affichage'] = $q['affichage'];
		}
		if ($q->has_param('champs')) {
			$d['champs'] = fdf_champs_in($q['champs']);
		}
		if ($q['revoquer']) {
			$d = array_merge($d, fdf_sans_lien());
		}
		return ['ancien' => $code, 'dossier' => fdf_admin_out(fdf_save($code, $d))];
	});

	/* Envoi des mails par le serveur, par lots de 25 au plus. Chaque mail reçoit
	   un lien neuf, qui remplace le précédent. */
	$admin('POST', 'envoyer', function (WP_REST_Request $q) {
		$codes = $q['codes'];
		if (!is_array($codes) || !$codes || count($codes) > FDF_LOT_MAX) {
			return fdf_erreur('lot', 'Entre 1 et ' . FDF_LOT_MAX . ' mails par envoi.');
		}
		return ['resultats' => array_map('fdf_envoyer_un', array_values($codes))];
	});

	/* ---- page privée ---- */

	/* Étape 1 : jeton + e-mail → identité à confirmer. */
	$libre('POST', 'moi/lire', function (WP_REST_Request $q) {
		$r = fdf_verifier($q, false);
		return is_wp_error($r) ? $r : fdf_moi_out($r);
	});

	/* Étape 2 : « c'est bien moi » ou « ce n'est pas moi » (lien désactivé et signalé). */
	$libre('POST', 'moi/confirmer', function (WP_REST_Request $q) {
		$r = fdf_verifier($q, false);
		if (is_wp_error($r)) {
			return $r;
		}
		if ($q['moi'] === true) {
			return fdf_moi_out(fdf_save($r['code'], ['confirme' => fdf_now()]));
		}
		fdf_save($r['code'], array_merge(fdf_sans_lien(), ['signale' => fdf_now(), 'confirme' => null]));
		fdf_noter('« Ce n’est pas moi » : lien désactivé', $r['code'], '');
		return ['signale' => true];
	});

	$libre('POST', 'moi/choix', function (WP_REST_Request $q) {
		$r = fdf_verifier($q);
		if (is_wp_error($r)) {
			return $r;
		}
		$d = ['par' => 'personne', 'repondu' => fdf_now()];
		if ($q['decision'] === 'refuse') {
			$d['statut'] = 'refuse';
		} elseif ($q['decision'] === 'valide' && in_array($q['affichage'], FDF_AFFICHAGES, true)) {
			$d['statut'] = 'valide';
			$d['affichage'] = $q['affichage'];
			$d['champs'] = fdf_champs_in($q['champs'] ?? []);
		} else {
			return fdf_erreur('choix', 'Choix incomplet.');
		}
		$r = fdf_save($r['code'], $d);
		fdf_noter('Choix de la personne : ' . ($d['statut'] === 'valide' ? 'accord' : 'refus'), $r['code'], '');
		return fdf_moi_out($r);
	});

	$libre('POST', 'moi/pseudo', function (WP_REST_Request $q) {
		$r = fdf_verifier($q);
		return is_wp_error($r) ? $r : fdf_moi_out(fdf_save($r['code'], ['pseudo' => fdf_pseudo($r['pseudo'])]));
	});

	/* ---- palmarès public ---- */

	$libre('GET', 'public', function () {
		global $wpdb;
		if (!$wpdb->get_var('SELECT code FROM ' . fdf_t('flechards') . ' LIMIT 1')) {
			return fdf_erreur('vide', 'Le palmarès n’est pas encore en ligne.', 404);
		}
		$json = fdf_publication_json();
		$etag = '"' . md5($json) . '"';
		$r = new WP_REST_Response(['fdf' => 'public']);
		$r->header('Cache-Control', 'public, max-age=300');
		$r->header('ETag', $etag);
		if (trim((string) ($_SERVER['HTTP_IF_NONE_MATCH'] ?? '')) === $etag) {
			$r->set_status(304);
		}
		return $r;
	});
});

/* Le palmarès public est déjà du JSON : on l'envoie tel quel, sans le relire.
   Il ne contient rien de privé, n'importe quel site peut donc l'afficher. */
add_filter('rest_pre_serve_request', function ($servi, $reponse, $requete) {
	if ($servi || $requete->get_route() !== '/fdf/v1/public' || $reponse->is_error()) {
		return $servi;
	}
	header('Access-Control-Allow-Origin: *');
	header_remove('Access-Control-Allow-Credentials');
	if ($reponse->get_status() !== 304) {
		echo fdf_publication_json(); // phpcs:ignore WordPress.Security.EscapeOutput
	}
	return true;
}, 20, 3);

/* Les réponses privées ne doivent rester dans aucun cache. */
add_filter('rest_post_dispatch', function ($reponse, $serveur, $requete) {
	$route = $requete->get_route();
	if (strpos($route, '/fdf/v1/') === 0 && $route !== '/fdf/v1/public') {
		$reponse->header('Cache-Control', 'no-store, private');
		$reponse->header('X-Accel-Expires', '0');
		$reponse->header('X-Robots-Tag', 'noindex');
	}
	return $reponse;
}, 10, 3);

/* ---------- pages : pas d'indexation, pas de cache, pas de fuite de l'adresse ---------- */

add_action('template_redirect', function () {
	if (is_singular() && fdf_page_sensible(get_post())) {
		if (!defined('DONOTCACHEPAGE')) {
			define('DONOTCACHEPAGE', true); // extensions de cache
		}
		nocache_headers();
		header('X-Accel-Expires: 0'); // cache nginx
		header('Referrer-Policy: no-referrer');
		header('X-Robots-Tag: noindex, nofollow');
		header('X-Content-Type-Options: nosniff');
		header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
		/* Aucun script, image ou police d'un autre site sur ces pages, et rien
		   ne peut partir ailleurs que vers le site du club. */
		header("Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'");
	}
});

add_action('wp_head', function () {
	if (is_singular() && fdf_page_sensible(get_post())) {
		echo "<meta name=\"robots\" content=\"noindex, nofollow\">\n<meta name=\"referrer\" content=\"no-referrer\">\n";
	}
}, 1);

function fdf_config($extra = []) {
	return '<script>window.FDF=' . wp_json_encode(array_merge([
		'rest' => esc_url_raw(rest_url('fdf/v1/')),
		'contact' => FDF_CONTACT,
	], $extra), JSON_HEX_TAG | JSON_HEX_AMP) . ';</script>' . FDF_POLICES;
}
/* Polices du logo, dans la page : aucun autre site n'est appelé. */
const FDF_POLICES = <<<'FDF_CSS'
<style>
@font-face{font-family:'ACP Titre';font-weight:400;font-display:swap;src:url(data:font/woff2;base64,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) format('woff2')}
@font-face{font-family:'ACP Texte';font-weight:400 600;font-display:swap;src:url(data:font/woff2;base64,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) format('woff2')}
</style>
FDF_CSS;

add_shortcode('fdf_panneau', function () {
	if (!fdf_admin()) {
		return '<p>Accès réservé à l’équipe des Flèches de France. <a href="' . esc_url(wp_login_url(get_permalink())) . '">Se connecter</a></p>';
	}
	return fdf_config(['nonce' => wp_create_nonce('wp_rest')]) . <<<'FDF_HTML'
<div id="fdf-panneau" class="fdf">
  <style>
#fdf-panneau { --bleu: #0c4ea8; --bleu-fonce: #083a80; --rouge: #d1000e; --lilas: #b4baea; --lilas-clair: #eef0fb; --encre: #14234a; --gris: #4b5779; --trait: #7f88ad;
  box-sizing: border-box; position: relative; max-width: 1200px; margin: 0 auto; padding: 8px 0 72px; container-type: inline-size;
  font: 400 18px/1.55 'ACP Texte', 'Century Gothic', Futura, system-ui, sans-serif; color: var(--encre); text-align: left; }
#fdf-panneau *, #fdf-panneau *::before, #fdf-panneau *::after { box-sizing: border-box; }
#fdf-panneau [hidden] { display: none !important; }
#fdf-panneau :is(h2, h3, h4, p, ul, ol, dl, fieldset, legend, table, pre, header, details) { margin: 0; padding: 0; border: 0; color: inherit; letter-spacing: 0; text-transform: none; }
#fdf-panneau :is(h2, h3) { font-family: 'ACP Titre', 'Arial Narrow', Impact, sans-serif; font-weight: 400; text-wrap: balance; }
#fdf-panneau h2 { margin-bottom: 14px; font-size: clamp(34px, 6cqi, 56px); line-height: 1.12; color: var(--bleu); }
#fdf-panneau h3 { margin: 40px 0 12px; font-size: 27px; line-height: 1.25; }
#fdf-panneau h4 { margin: 32px 0 10px; font: 600 20px/1.35 'ACP Texte', 'Century Gothic', Futura, system-ui, sans-serif; }
#fdf-panneau :is(h2, h3):focus { outline: 0; }
#fdf-panneau p { max-width: 68ch; margin-bottom: 14px; }
#fdf-panneau :is(b, strong, th) { font-weight: 600; }
#fdf-panneau code { padding: 0; font: 500 16px/1.4 'ACP Texte', 'Century Gothic', system-ui, sans-serif; font-variant-numeric: tabular-nums; color: var(--gris); background: none; border: 0; white-space: nowrap; }
#fdf-panneau :is(a, .fdf-lien, summary) { color: var(--bleu); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }
#fdf-panneau :is(a, .fdf-lien, summary):hover { text-decoration-thickness: 2px; }
#fdf-panneau :focus-visible { outline: 3px solid var(--rouge); outline-offset: 3px; }
#fdf-panneau .fdf-cache { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
#fdf-panneau .fdf-aide { font-size: 16px; line-height: 1.45; color: var(--gris); }
#fdf-panneau .fdf-chargement { padding: 48px 0; color: var(--gris); }
#fdf-panneau :is(.fdf-btn, .fdf-lien, .fdf-tete, .fdf-liste button, .fdf-filtres button, .fdf-onglets button, .fdf-toast button) { margin: 0; font: inherit; letter-spacing: 0; text-transform: none; text-shadow: none; box-shadow: none; cursor: pointer; }
#fdf-panneau .fdf-btn { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 8px 20px; font-weight: 500; line-height: 1.3; text-align: center; text-decoration: none; color: var(--bleu); background: #fff; border: 2px solid var(--bleu); border-radius: 6px; }
#fdf-panneau .fdf-btn:hover { color: #fff; background: var(--bleu); }
#fdf-panneau .fdf-btn.fdf-prim { color: #fff; background: var(--bleu); }
#fdf-panneau .fdf-btn.fdf-prim:hover { background: var(--bleu-fonce); border-color: var(--bleu-fonce); }
#fdf-panneau .fdf-btn.fdf-rouge { color: var(--rouge); border-color: var(--rouge); }
#fdf-panneau .fdf-btn.fdf-rouge:hover { color: #fff; background: var(--rouge); }
#fdf-panneau .fdf-btn:disabled { color: var(--gris); background: var(--lilas-clair); border-color: var(--lilas-clair); cursor: default; }
#fdf-panneau .fdf-lien { min-height: 44px; padding: 6px 2px; font-size: 17px; font-weight: 500; background: none; border: 0; border-radius: 0; }
#fdf-panneau .fdf-lien.fdf-rouge { color: var(--rouge); }
#fdf-panneau .fdf-lien:disabled { color: var(--gris); cursor: default; }
#fdf-panneau .fdf-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
#fdf-panneau .fdf-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 18px 20px; margin: 0 0 20px; }
#fdf-panneau .fdf-form > :is(.fdf-large, .fdf-actions, .fdf-cases, p, fieldset:not(.fdf-choix)) { flex: 1 1 100%; }
#fdf-panneau .fdf-form > p { margin: 0; }
#fdf-panneau .fdf-champ { display: block; flex: 1 1 210px; margin: 0; font-size: 17px; font-weight: 500; line-height: 1.4; }
#fdf-panneau .fdf-champ.fdf-court { flex: 0 1 150px; }
#fdf-panneau .fdf-champ i { font-style: normal; font-weight: 400; color: var(--gris); }
#fdf-panneau .fdf-champ :is(input, select, textarea) { display: block; width: 100%; max-width: none; height: 46px; margin: 6px 0 0; padding: 0 14px; font: inherit; font-size: 18px; font-weight: 400; color: var(--encre); background-color: #fff; border: 1.5px solid var(--trait); border-radius: 6px; box-shadow: none; }
#fdf-panneau .fdf-champ textarea { height: auto; padding: 12px 14px; line-height: 1.5; white-space: pre; overflow-x: auto; }
#fdf-panneau .fdf-champ input[type='file'] { height: auto; padding: 10px 14px; }
#fdf-panneau .fdf-champ ::placeholder { color: var(--gris); opacity: 1; }
#fdf-panneau .fdf-champ :is(input, select, textarea):hover { border-color: var(--bleu); }
#fdf-panneau .fdf-champ :is(input, select, textarea):focus { border-color: var(--bleu); outline: 3px solid var(--rouge); outline-offset: 1px; }
#fdf-panneau legend { margin-bottom: 6px; font-size: 17px; font-weight: 500; line-height: 1.4; }
#fdf-panneau :is(input[type='checkbox'], input[type='radio']) { flex: none; width: 22px; height: 22px; margin: 0; accent-color: var(--bleu); }
#fdf-panneau :is(fieldset:not(.fdf-choix, .fdf-options), .fdf-cases) label { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0; font-weight: 400; cursor: pointer; }
#fdf-panneau .fdf-cases { display: flex; flex-wrap: wrap; gap: 0 28px; }
#fdf-panneau .fdf-message { max-width: 68ch; margin-bottom: 20px; padding: 14px 18px; background: var(--lilas-clair); }
#fdf-panneau .fdf-message.ok { color: #fff; background: var(--bleu); }
#fdf-panneau .fdf-message.ko { color: var(--encre); background: #fdecec; box-shadow: inset 0 0 0 1.5px var(--rouge); }
#fdf-panneau .fdf-ko { font-weight: 500; color: var(--rouge); }
#fdf-panneau .fdf-encart { margin-bottom: 32px; padding: 24px 28px; background: var(--lilas-clair); }
#fdf-panneau .fdf-encart > b { display: block; margin-bottom: 4px; font-size: 21px; line-height: 1.35; }
#fdf-panneau .fdf-encart > p:last-child { margin: 0; }
#fdf-panneau .fdf-haut { margin-bottom: 20px; }
#fdf-panneau .fdf-etat { max-width: 90ch; margin: 0; }
#fdf-panneau .fdf-onglets { display: flex; gap: 28px; margin-bottom: 36px; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--lilas); }
#fdf-panneau .fdf-onglets button { flex: none; min-height: 52px; padding: 0; font-size: 19px; font-weight: 500; color: var(--encre); background: none; border: 0; border-bottom: 4px solid transparent; border-radius: 0; }
#fdf-panneau .fdf-onglets button:hover { color: var(--bleu); }
#fdf-panneau .fdf-onglets button[aria-selected='true'] { border-bottom-color: var(--rouge); }
#fdf-panneau .fdf-onglets button:focus-visible { outline-offset: -3px; }
#fdf-panneau section > h3:first-child { margin-top: 0; }
#fdf-panneau .fdf-deux { display: grid; grid-template-columns: minmax(270px, 340px) minmax(0, 1fr); align-items: start; gap: 40px 56px; }
#fdf-panneau .fdf-cote { display: grid; gap: 16px; }
#fdf-panneau .fdf-cote > * { margin: 0; min-width: 0; }
#fdf-panneau .fdf-cote .fdf-btn { flex: 1 1 auto; padding-inline: 14px; font-size: 17px; }
#fdf-panneau .fdf-liste { max-height: 640px; overflow-y: auto; scrollbar-width: thin; list-style: none; border-block: 1px solid var(--lilas); }
#fdf-panneau .fdf-liste li { margin: 0; }
#fdf-panneau .fdf-liste li + li { border-top: 1px solid var(--lilas-clair); }
#fdf-panneau .fdf-liste button { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; width: 100%; min-height: 60px; padding: 9px 12px; text-align: left; color: var(--encre); background: none; border: 0; border-radius: 0; }
#fdf-panneau .fdf-liste button b { line-height: 1.35; }
#fdf-panneau .fdf-liste button span { grid-column: 1; font-size: 16px; line-height: 1.4; color: var(--gris); }
#fdf-panneau .fdf-liste button code { grid-column: 2; grid-row: 1; }
#fdf-panneau .fdf-liste button:hover { background: var(--lilas-clair); }
#fdf-panneau .fdf-liste button[aria-current] { background: var(--lilas-clair); box-shadow: inset 4px 0 var(--rouge); }
#fdf-panneau .fdf-liste button:focus-visible { outline-offset: -3px; }
#fdf-panneau .fdf-fiche > h3:first-child { margin-top: 0; font-size: 34px; color: var(--bleu); }
#fdf-panneau .fdf-fiche > header { display: flex; align-items: flex-start; justify-content: space-between; gap: 20px; margin-bottom: 8px; }
#fdf-panneau .fdf-fiche > header h3 { margin: 0; font-size: 34px; line-height: 1.2; color: var(--bleu); }
#fdf-panneau .fdf-fiche > header p { margin: 2px 0 0; }
#fdf-panneau .fdf-fiche .fdf-code { flex: none; text-align: right; font-size: 16px; color: var(--gris); }
#fdf-panneau .fdf-code span { display: block; line-height: 1.4; }
#fdf-panneau .fdf-code code { font-size: 21px; font-weight: 600; color: var(--encre); }
#fdf-panneau .fdf-ligne-etat { max-width: none; margin: 0; }
#fdf-panneau .fdf-fiche form[id='fneuf'] { padding: 22px 24px 24px; background: var(--lilas-clair); }
#fdf-panneau .fdf-pastille { display: inline-block; padding: 2px 12px; font-size: 16px; font-weight: 500; line-height: 1.5; white-space: nowrap; border: 1.5px solid; border-radius: 99px; }
#fdf-panneau .fdf-pastille.attente { color: var(--gris); background: #fff; border-color: var(--trait); }
#fdf-panneau .fdf-pastille.valide { color: #fff; background: var(--bleu); border-color: var(--bleu); }
#fdf-panneau .fdf-pastille.refuse { color: var(--rouge); background: #fff; border-color: var(--rouge); }
#fdf-panneau .fdf-choix > div, #fdf-panneau .fdf-choix { min-width: 0; }
#fdf-panneau .fdf-choix label { display: inline-block; margin: 0 6px 0 0; cursor: pointer; }
#fdf-panneau .fdf-choix input { position: absolute; width: 1px; height: 1px; opacity: 0; }
#fdf-panneau .fdf-choix label span { display: inline-flex; align-items: center; min-height: 46px; padding: 0 16px; font-weight: 500; color: var(--encre); background: #fff; border: 1.5px solid var(--trait); border-radius: 6px; }
#fdf-panneau .fdf-choix label:hover span { border-color: var(--bleu); }
#fdf-panneau .fdf-choix input:checked + span { color: #fff; background: var(--bleu); border-color: var(--bleu); }
#fdf-panneau .fdf-choix .O input:checked + span { background: #76560a; border-color: #76560a; }
#fdf-panneau .fdf-choix .A input:checked + span { background: #465068; border-color: #465068; }
#fdf-panneau .fdf-choix .B input:checked + span { background: #8a4720; border-color: #8a4720; }
#fdf-panneau .fdf-choix input:focus-visible + span { outline: 3px solid var(--rouge); outline-offset: 2px; }
#fdf-panneau .fdf-formule { font-weight: 600; }
#fdf-panneau .fdf-formule.O { color: #76560a; }
#fdf-panneau .fdf-formule.A { color: #465068; }
#fdf-panneau .fdf-formule.B { color: #8a4720; }
#fdf-panneau .fdf-colonnes { display: flex; flex-wrap: wrap; max-width: none; margin-bottom: 14px; border: 1px solid var(--lilas); }
#fdf-panneau .fdf-colonnes span { flex: 1 1 auto; padding: 8px 14px; font-weight: 500; border-right: 1px solid var(--lilas); }
#fdf-panneau .fdf-colonnes span:last-child { border: 0; }
#fdf-panneau .fdf-vide { padding: 56px 28px; background: var(--lilas-clair); }
#fdf-panneau .fdf-vide p { max-width: 40ch; margin: 0 auto; text-align: center; }
#fdf-panneau .fdf-defile { overflow-x: auto; margin-bottom: 20px; }
#fdf-panneau table { width: 100%; border-collapse: collapse; background: none; font-size: 17px; font-variant-numeric: tabular-nums; }
#fdf-panneau :is(th, td) { padding: 10px 14px 10px 0; text-align: left; vertical-align: middle; color: inherit; background: none; border: 0; border-bottom: 1px solid var(--lilas-clair); }
#fdf-panneau thead th { font-size: 16px; font-weight: 500; color: var(--gris); border-bottom-color: var(--lilas); }
#fdf-panneau tbody tr:hover :is(th, td) { background: none; }
#fdf-panneau .fdf-fin { padding-right: 0; text-align: right; white-space: nowrap; }
#fdf-panneau .fdf-fin .fdf-lien + .fdf-lien { margin-left: 16px; }
#fdf-panneau td > .fdf-form { margin: 10px 0; padding: 20px; background: var(--lilas-clair); }
#fdf-panneau .fdf-filtres { display: flex; flex-wrap: wrap; gap: 8px; margin: 20px 0 24px; }
#fdf-panneau .fdf-filtres button { display: inline-flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 14px; font-size: 17px; color: var(--encre); background: #fff; border: 1.5px solid var(--lilas); border-radius: 6px; }
#fdf-panneau .fdf-filtres button span { color: var(--gris); font-variant-numeric: tabular-nums; }
#fdf-panneau .fdf-filtres button:hover { border-color: var(--bleu); }
#fdf-panneau .fdf-filtres button[aria-pressed='true'] { color: #fff; background: var(--bleu); border-color: var(--bleu); }
#fdf-panneau .fdf-filtres button[aria-pressed='true'] span { color: #fff; }
#fdf-panneau #fdf-z-consentements .fdf-champ input { max-width: 480px; }
#fdf-panneau .fdf-dossiers { list-style: none; border-bottom: 1px solid var(--lilas); }
#fdf-panneau .fdf-dossiers > li { margin: 0; border-top: 1px solid var(--lilas); }
#fdf-panneau .fdf-dossiers > .ouvert { box-shadow: inset 4px 0 var(--rouge); }
#fdf-panneau .fdf-tete { display: grid; grid-template-columns: minmax(180px, 1.1fr) 160px minmax(0, 1.8fr) auto; align-items: center; gap: 4px 20px; width: 100%; min-height: 60px; padding: 10px 14px; text-align: left; color: var(--encre); background: none; border: 0; border-radius: 0; }
#fdf-panneau .fdf-tete:hover, #fdf-panneau .ouvert > .fdf-tete { background: var(--lilas-clair); }
#fdf-panneau .fdf-tete:focus-visible { outline-offset: -3px; }
#fdf-panneau .fdf-tete .fdf-pastille { justify-self: start; }
#fdf-panneau .fdf-suite { font-size: 16px; line-height: 1.4; color: var(--gris); }
#fdf-panneau .fdf-detail { padding: 18px 14px 28px 20px; }
#fdf-panneau .fdf-pages { display: flex; align-items: center; gap: 16px; margin: 20px 0 32px; }
#fdf-panneau progress { display: block; width: 100%; height: 12px; margin: 10px 0; accent-color: var(--bleu); }
#fdf-panneau pre { padding: 20px 24px; font: inherit; font-size: 17px; white-space: pre-wrap; background: var(--lilas-clair); }
#fdf-panneau details { margin: 6px 0; }
#fdf-panneau summary { display: inline-flex; align-items: center; min-height: 44px; font-weight: 500; cursor: pointer; list-style: none; }
#fdf-panneau summary::-webkit-details-marker { display: none; }
#fdf-panneau details[open] > summary { margin-bottom: 10px; }
#fdf-panneau .fdf-danger { margin-top: 40px; padding-top: 12px; border-top: 1px solid var(--lilas); }
#fdf-panneau .fdf-danger summary { color: var(--rouge); }
#fdf-panneau .fdf-toast { position: fixed; left: 50%; bottom: 24px; z-index: 9999; display: flex; align-items: center; gap: 20px; width: max-content; max-width: calc(100vw - 32px); padding: 14px 22px; color: #fff; background: var(--encre); border-radius: 6px; box-shadow: 0 18px 40px -16px rgb(20 35 74 / .6); transform: translateX(-50%); }
#fdf-panneau .fdf-toast button { min-height: 44px; margin: -8px 0; padding: 0 4px; font-weight: 600; color: #fff; background: none; border: 0; text-decoration: underline; text-underline-offset: 4px; }
#fdf-panneau .fdf-toast :focus-visible { outline-color: #fff; }
@container (max-width: 860px) {
  #fdf-panneau .fdf-deux { grid-template-columns: minmax(0, 1fr); }
  #fdf-panneau .fdf-liste { max-height: 330px; }
  #fdf-panneau .fdf-tete { grid-template-columns: minmax(0, 1fr) auto; }
  #fdf-panneau .fdf-tete .fdf-suite { grid-column: 1; grid-row: 2; }
  #fdf-panneau .fdf-tete code { grid-column: 2; grid-row: 2; justify-self: end; }
}
@container (max-width: 620px) {
  #fdf-panneau .fdf-onglets { gap: 22px; }
  #fdf-panneau .fdf-fiche form[id='fneuf'] { margin-inline: -8px; padding: 18px 16px 20px; }
  #fdf-panneau thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  #fdf-panneau :is(table, tbody) { display: block; }
  #fdf-panneau tbody tr { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; padding: 14px 0; border-bottom: 1px solid var(--lilas); }
  #fdf-panneau tbody :is(th, td) { display: block; padding: 0; border: 0; }
  #fdf-panneau tbody th { grid-column: 1 / -1; order: -1; }
  #fdf-panneau tbody td[data-t]::before { content: attr(data-t) ' '; color: var(--gris); }
  #fdf-panneau tbody :is(.fdf-fin, td[colspan]) { grid-column: 1 / -1; text-align: left; }
  #fdf-panneau tbody tr:has(td[colspan]) { display: block; }
  #fdf-panneau .fdf-actions .fdf-btn { flex: 1 1 auto; }
  #fdf-panneau .fdf-encart { padding: 18px; }
}
  </style>
  <p class="fdf-chargement">Chargement du panneau…</p>
  <script>
  (function () {
    'use strict'
    const CFG = Object.assign({
      rest: '/wp-json/fdf/v1/',
      contact: 'fleches-et-relais-de-france@audax-club-parisien.com'
    }, window.FDF || {})
    const FLECHES = [["DIEPPE","Dieppe"],["CHARLEVILLE","Charleville"],["LE HAVRE","Le Havre"],["LILLE","Lille"],["CALAIS","Calais"],["MONT ST MICHEL","Mont St Michel"],["CHERBOURG","Cherbourg"],["NANTES","Nantes"],["MONTBELIARD","Montbeliard"],["LA ROCHELLE","La Rochelle"],["STRASBOURG","Strasbourg"],["BELLEGARDE","Bellegarde"],["BREST","Brest"],["BORDEAUX","Bordeaux"],["BRIANCON","Briancon"],["LUCHON","Luchon"],["HENDAYE","Hendaye"],["MARSEILLE","Marseille"],["PERPIGNAN","Perpignan"],["NICE","Nice"]]
    const FORMULES = [['O', 'Or'], ['A', 'Argent'], ['B', 'Bronze']]
    const TRANCHES = [['', 'non renseignée'], ['e', 'moins de 20 ans'], ['d', '20 à 35 ans'], ['c', '35 à 50 ans'], ['b', '50 à 65 ans'], ['a', '65 ans et plus']]
    const STATUTS = { attente: 'Pas de réponse', valide: 'Accord', refuse: 'Refus' }
    const CHAMPS = [['club', 'Club'], ['dept', 'Département et pays'], ['age', 'Tranche d’âge']]
    const AFFICHAGES = [['tout', 'Tout afficher'], ['choix', 'Le nom et les infos cochées'], ['pseudo', 'Un pseudonyme et les infos cochées']]
    const PAR_PAGE = 30
    const LOT_MAIL = 20
    const LOT_IMPORT = 500
    const AN = new Date().getFullYear()
    const racine = document.getElementById('fdf-panneau')

    /* ---------- petits outils ---------- */

    /* Fabrique un élément. Les textes passent toujours par textContent : un nom
       ou un club ne peut donc jamais être lu comme du HTML. */
    function h(balise, props, ...enfants) {
      const [nom, ...classes] = balise.split('.')
      const el = document.createElement(nom)
      if (classes.length) el.className = classes.join(' ')
      for (const [k, v] of Object.entries(props || {})) {
        if (v === null || v === undefined || v === false) continue
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
        else if (k in el && !k.startsWith('aria') && k !== 'list' && k !== 'form') el[k] = v
        else el.setAttribute(k, v === true ? '' : v)
      }
      for (const e of enfants.flat(3)) {
        if (e === null || e === undefined || e === false) continue
        el.append(e)
      }
      return el
    }
    const norm = (s) => String(s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9@.]+/g, ' ').trim()
    const fmt = (n) => Number(n || 0).toLocaleString('fr-FR')
    const pl = (n, mot, pluriel) => fmt(n) + ' ' + (n > 1 ? pluriel || mot + 's' : mot)
    const fdate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')
    /* Le classeur note « 1er janvier » quand seule l'année est connue. */
    const vraieDate = (iso) => (iso && !iso.endsWith('-01-01') ? iso : '')
    const mailOk = (m) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(m || '').trim())
    const nomFleche = (id) => (FLECHES.find((f) => f[0] === id) || [id, id])[1]
    const nomFormule = (f) => (FORMULES.find((x) => x[0] === f) || ['', f])[1]
    const nomDe = (p) => (p.nom + ' ' + p.prenom).trim()

    let minuterie = 0
    const annonce = h('div.fdf-toast', { role: 'status', 'aria-live': 'polite', hidden: true })
    function dire(texte, action) {
      clearTimeout(minuterie)
      annonce.replaceChildren(h('span', null, texte))
      if (action) annonce.append(h('button', { type: 'button', onclick: () => { annonce.hidden = true; action[1]() } }, action[0]))
      annonce.hidden = false
      minuterie = setTimeout(() => { annonce.hidden = true }, action ? 9000 : 4500)
    }

    /* Jeton de sécurité WordPress (nonce) : fourni par l'extrait, sinon demandé
       à WordPress pour l'utilisateur connecté. */
    const noncePret = CFG.nonce ? Promise.resolve() : fetch('/wp-admin/admin-ajax.php?action=rest-nonce', { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.text() : ''))
      .then((t) => { if (/^[a-f0-9]{10}$/.test(t)) CFG.nonce = t })
      .catch(() => {})

    async function api(methode, chemin, corps) {
      await noncePret
      let r
      try {
        r = await fetch(CFG.rest + 'admin/' + chemin, {
          method: methode,
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', 'X-WP-Nonce': CFG.nonce || '' },
          body: corps ? JSON.stringify(corps) : undefined
        })
      } catch (e) {
        throw new Error('Le site ne répond pas. Vérifiez votre connexion, rien n’a été enregistré.')
      }
      const j = await r.json().catch(() => ({}))
      if (r.ok) return j
      if (j.code === 'rest_no_route') throw new Error('Le module n’est pas encore installé sur ce site. Un administrateur doit ajouter l’extrait « fleches-consentements.php » dans Code Snippets.')
      if (j.code === 'rest_cookie_invalid_nonce') throw new Error('Votre session a expiré. Rechargez la page.')
      if (r.status === 401) throw new Error('Connectez-vous à WordPress avec un compte autorisé.')
      const e = new Error(j.message || 'Erreur ' + r.status)
      e.doublon = r.status === 409
      throw e
    }

    /* Désactive un bouton le temps d'une action et montre l'erreur s'il y en a. */
    async function pendant(bouton, travail) {
      if (bouton) bouton.disabled = true
      racine.setAttribute('aria-busy', 'true')
      try { return await travail() } catch (e) { dire(e.message) } finally {
        racine.removeAttribute('aria-busy')
        if (bouton) bouton.disabled = false
      }
    }

    /* ---------- données ---------- */

    let personnes = []
    let dossiers = {}
    let clubs = []
    let nums = {}
    let infos = {}
    let parCode = new Map()
    const DOSSIER_VIDE = { email: '', statut: 'attente', affichage: 'tout', champs: { club: false, dept: false, age: false }, pseudo: '' }
    const dossier = (code) => dossiers[code] || DOSSIER_VIDE

    function indexer() {
      personnes.forEach((p) => { p.cle = norm([p.nom, p.prenom, p.club, p.code.replace('-', ' '), p.code.replace('-', '')].join(' ')) })
      parCode = new Map(personnes.map((p) => [p.code, p]))
    }
    async function charger() {
      const r = await api('POST', 'liste')
      personnes = r.flechards.sort((a, b) => a.nom.localeCompare(b.nom, 'fr') || a.prenom.localeCompare(b.prenom, 'fr'))
      dossiers = r.dossiers || {}
      clubs = r.clubs
      nums = r.nums || {}
      infos = { maj: r.maj, homologations: r.homologations, site: r.site, pagePrivee: r.pagePrivee, mail: r.mailExemple }
      indexer()
    }
    /* Reporte dans la liste ce que le serveur vient de renvoyer pour une fiche. */
    function majFiche(f) {
      const p = f.flechard
      const l = parCode.get(p.code) || {}
      const avant = l.nb || 0
      Object.assign(l, p, { nb: f.homologations.length, der: f.homologations.reduce((m, x) => Math.max(m, x.saison), 0), club: (f.homologations.find((x) => x.club) || { club: '' }).club })
      if (!parCode.has(p.code)) personnes.push(l)
      infos.homologations += l.nb - avant
      infos.maj = new Date().toISOString().slice(0, 10)
      f.homologations.forEach((x) => { if (x.num > (nums[x.fleche] || 0)) nums[x.fleche] = x.num })
      if (f.dossier) dossiers[p.code] = f.dossier
      indexer()
      rendreEtat()
    }
    /* Un accord retiré donne un nouveau code : la ligne suit. */
    function majDossier(ancien, d) {
      const p = parCode.get(ancien)
      if (d.code !== ancien) {
        delete dossiers[ancien]
        if (p) p.code = d.code
        if (vue.fiche && vue.fiche.flechard.code === ancien) vue.fiche = null
        indexer()
        dire('Accord retiré. ' + (p ? nomDe(p) : ancien) + ' apparaît maintenant sous le code ' + d.code + '.')
      }
      dossiers[d.code] = d
    }

    function chercher(liste, q) {
      const mots = norm(q).split(' ').filter(Boolean)
      return mots.length ? liste.filter((p) => mots.every((m) => p.cle.includes(m) || (dossier(p.code).email || '').toLowerCase().includes(m))) : liste
    }

    /* ---------- ossature ---------- */

    const vue = { onglet: 'palmares', q: '', fiche: null, modifie: null, identite: false, qc: '', filtre: '', page: 1, ouvert: null }
    const etat = h('p.fdf-etat')
    const zones = { palmares: h('section'), consentements: h('section'), base: h('section') }
    const onglets = [['palmares', 'Palmarès'], ['consentements', 'Consentements'], ['base', 'Sauvegarde et journal']].map(([id, titre]) => {
      zones[id].id = 'fdf-z-' + id
      zones[id].setAttribute('role', 'tabpanel')
      zones[id].setAttribute('aria-labelledby', 'fdf-o-' + id)
      return h('button', { type: 'button', role: 'tab', id: 'fdf-o-' + id, 'aria-controls': 'fdf-z-' + id, onclick: () => ouvrir(id), onkeydown: flechesOnglets }, titre)
    })
    function flechesOnglets(e) {
      const pas = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
      if (!pas) return
      const i = (onglets.indexOf(e.target) + pas + onglets.length) % onglets.length
      onglets[i].focus()
      onglets[i].click()
    }
    function ouvrir(id) {
      vue.onglet = id
      onglets.forEach((o) => {
        const actif = o.id === 'fdf-o-' + id
        o.setAttribute('aria-selected', String(actif))
        o.tabIndex = actif ? 0 : -1
      })
      Object.entries(zones).forEach(([k, z]) => { z.hidden = k !== id })
      ;({ palmares: rendrePalmares, consentements: rendreConsentements, base: rendreBase })[id]()
    }
    function rendreEtat() {
      etat.replaceChildren(
        h('b', null, pl(personnes.length, 'fléchard')), ', ', h('b', null, pl(infos.homologations, 'homologation')),
        infos.maj ? '. Dernière modification le ' + fdate(infos.maj) + '.' : '.',
        ' Le site public se met à jour tout seul, en cinq minutes au plus. ',
        h('a', { href: infos.site, target: '_blank', rel: 'noopener' }, 'Voir le site')
      )
    }

    /* ---------- onglet Palmarès ---------- */

    const listeP = h('ul.fdf-liste')
    const compteP = h('p.fdf-aide')
    const chercheP = h('input', { type: 'search', placeholder: 'Nom, club ou code', oninput: (e) => { vue.q = e.target.value; rendreListeP() } })
    const ficheZone = h('div.fdf-fiche')
    let palmaresPret = false

    function rendrePalmares() {
      if (!palmaresPret) {
        palmaresPret = true
        zones.palmares.append(h('div.fdf-deux', null,
          h('div.fdf-cote', null,
            h('label.fdf-champ', null, 'Chercher un fléchard', chercheP),
            h('div.fdf-actions', null,
              h('button.fdf-btn', { type: 'button', onclick: () => { vue.fiche = null; vue.identite = 'neuf'; rendreFiche(); ficheZone.querySelector('input').focus() } }, 'Nouveau fléchard'),
              h('button.fdf-btn', { type: 'button', onclick: () => { vue.fiche = null; vue.identite = 'collage'; rendreFiche(); ficheZone.querySelector('textarea').focus() } }, 'Coller un tableau')
            ),
            compteP, listeP
          ),
          ficheZone
        ))
      }
      rendreListeP()
      rendreFiche()
    }

    function rendreListeP() {
      const tout = vue.q.trim() ? chercher(personnes, vue.q) : personnes.filter((p) => p.der).sort((a, b) => b.der - a.der || b.nb - a.nb)
      const vis = tout.slice(0, PAR_PAGE)
      compteP.textContent = vue.q.trim()
        ? (tout.length ? pl(tout.length, 'résultat') + (tout.length > vis.length ? ', les ' + PAR_PAGE + ' premiers sont affichés' : '') : 'Personne ne correspond. Vérifiez l’orthographe ou créez un nouveau fléchard.')
        : 'Les fléchards les plus récents'
      listeP.replaceChildren(...vis.map((p) => h('li', null,
        h('button', { type: 'button', 'aria-current': vue.fiche && vue.fiche.flechard.code === p.code ? 'true' : null, onclick: () => ouvrirFiche(p.code) },
          h('b', null, nomDe(p)),
          h('span', null, [p.club, pl(p.nb, 'Flèche')].filter(Boolean).join(', ')),
          h('code', null, p.code)
        ))))
    }

    async function ouvrirFiche(code) {
      await pendant(null, async () => {
        vue.fiche = await api('POST', 'fiche', { code })
        vue.modifie = null
        vue.identite = false
        rendreListeP()
        rendreFiche()
        ficheZone.querySelector('h3').focus()
        if (ficheZone.getBoundingClientRect().top > innerHeight * 0.6) ficheZone.scrollIntoView({ block: 'start' })
      })
    }

    function rendreFiche() {
      const f = vue.fiche
      if (vue.identite === 'neuf') return ficheZone.replaceChildren(h('h3', { tabIndex: -1 }, 'Nouveau fléchard'), h('p.fdf-aide', null, 'Un code est tiré au hasard. Le nom reste privé tant que la personne n’a pas donné son accord.'), formIdentite(null))
      if (vue.identite === 'collage') return ficheZone.replaceChildren(...collage())
      if (!f) return ficheZone.replaceChildren(h('div.fdf-vide', null, h('p', null, 'Choisissez un fléchard dans la liste pour voir et compléter son palmarès.')))
      const p = f.flechard
      const d = f.dossier || DOSSIER_VIDE
      const infosP = [p.sexe === 'F' ? 'femme' : 'homme', p.dept ? 'département ' + p.dept : '', p.pays, p.tranche ? (TRANCHES.find((t) => t[0] === p.tranche) || [])[1] : ''].filter(Boolean).join(', ')
      ficheZone.replaceChildren(
        h('header', null,
          h('div', null, h('h3', { tabIndex: -1 }, nomDe(p)), h('p.fdf-aide', null, infosP)),
          h('p.fdf-code', null, h('span', null, 'Code public'), h('code', null, p.code))
        ),
        h('p.fdf-ligne-etat', null,
          h('span.fdf-pastille.' + d.statut, null, STATUTS[d.statut]),
          d.statut === 'valide' ? ' Le site affiche : ' + resume(d, p) + '. ' : ' Le site affiche seulement le code. ',
          h('button.fdf-lien', { type: 'button', onclick: () => { vue.qc = p.code; vue.filtre = ''; vue.page = 1; vue.ouvert = p.code; chercheC.value = p.code; ouvrir('consentements') } }, 'Voir le consentement')
        ),
        vue.identite === true
          ? formIdentite(p)
          : h('p', null, h('button.fdf-lien', { type: 'button', onclick: () => { vue.identite = true; rendreFiche() } }, 'Corriger l’identité')),
        h('h4', null, 'Ajouter une homologation'),
        formHomologation(null),
        h('h4', null, f.homologations.length ? pl(f.homologations.length, 'homologation') : 'Aucune homologation pour l’instant'),
        f.homologations.length ? tableHomologations(f.homologations) : null,
        h('details.fdf-danger', null, h('summary', null, 'Effacer cette personne'), formEffacer(p))
      )
    }

    function tableHomologations(lignes) {
      const corps = h('tbody')
      lignes.forEach((x) => {
        if (vue.modifie === x.id) {
          corps.append(h('tr', null, h('td', { colSpan: 7 }, formHomologation(x))))
          return
        }
        corps.append(h('tr', null,
          h('td', { 'data-t': 'Saison' }, String(x.saison)),
          h('th', { scope: 'row' }, 'Paris-' + nomFleche(x.fleche)),
          h('td', { 'data-t': 'Formule' }, h('span.fdf-formule.' + x.formule, null, nomFormule(x.formule))),
          h('td', { 'data-t': 'Date' }, fdate(vraieDate(x.date)) || '—'),
          h('td', { 'data-t': 'N°' }, x.num ? String(x.num) : '—'),
          h('td', { 'data-t': 'Club' }, x.club || '—'),
          h('td.fdf-fin', null,
            h('button.fdf-lien', { type: 'button', 'aria-label': 'Modifier Paris-' + nomFleche(x.fleche) + ' ' + x.saison, onclick: () => { vue.modifie = x.id; rendreFiche(); ficheZone.querySelector('tbody select').focus() } }, 'Modifier'),
            h('button.fdf-lien.fdf-rouge', { type: 'button', 'aria-label': 'Supprimer Paris-' + nomFleche(x.fleche) + ' ' + x.saison, onclick: (e) => supprimer(x, e.target) }, 'Supprimer')
          )
        ))
      })
      return h('div.fdf-defile', null, h('table', null,
        h('thead', null, h('tr', null, ['Saison', 'Flèche', 'Formule', 'Date', 'N°', 'Club'].map((t) => h('th', { scope: 'col' }, t)), h('th', { scope: 'col' }, h('span.fdf-cache', null, 'Actions')))),
        corps))
    }

    const memoire = { saison: AN }
    function formHomologation(x) {
      const dernier = vue.fiche.homologations.find((y) => y.club) || {}
      const v = x || { fleche: '', saison: memoire.saison, formule: 'B', date: '', num: '', club: dernier.club || '', med: 0, grp: 0 }
      /* Le numéro proposé suit le dernier attribué ; une Flèche ancienne a déjà
         le sien, sur sa carte ou dans la brochure de l'année. */
      const proposer = () => {
        if (x || numTouche) return
        const { fleche, saison } = form.elements
        num.value = fleche.value && Number(saison.value) >= AN - 1 ? String((nums[fleche.value] || 0) + 1) : ''
      }
      let numTouche = false
      const num = h('input', { name: 'num', inputMode: 'numeric', autocomplete: 'off', value: x ? (v.num || '') : '', oninput: () => { numTouche = true } })
      const uid = 'f' + (x ? x.id : 'neuf')
      const form = h('form.fdf-form', {
        onsubmit: (e) => {
          e.preventDefault()
          const d = Object.fromEntries(new FormData(form))
          const corps = {
            id: x ? x.id : undefined, code: vue.fiche.flechard.code, fleche: d.fleche, saison: Number(d.saison), formule: d.formule,
            date: d.date || '', num: d.num.trim(), club: d.club.trim(), med: d.med ? 1 : 0, grp: d.grp ? 1 : 0
          }
          const c = clubs.find((k) => k[0] === corps.club)
          corps.clubCode = c ? c[1] : ''
          corps.fede = c ? c[2] : ''
          enregistrerHomologation(corps, form.querySelector('[type=submit]'), !x)
        }
      },
        h('label.fdf-champ', null, 'Flèche', h('select', {
          name: 'fleche', required: true,
          onchange: () => proposer()
        }, h('option', { value: '' }, 'Choisir…'), FLECHES.map((f) => h('option', { value: f[0], selected: f[0] === v.fleche }, 'Paris-' + f[1])))),
        h('label.fdf-champ.fdf-court', null, 'Saison', h('input', { name: 'saison', type: 'number', min: 1954, max: AN + 1, required: true, value: v.saison, oninput: (e) => { if (!x) memoire.saison = Number(e.target.value) || AN; proposer() } })),
        h('fieldset.fdf-choix', null, h('legend', null, 'Formule'), FORMULES.map((f) => h('label.' + f[0], null, h('input', { type: 'radio', name: 'formule', value: f[0], checked: f[0] === v.formule }), h('span', null, f[1])))),
        h('label.fdf-champ.fdf-court', null, 'N° d’homologation', num),
        h('label.fdf-champ', null, h('span', null, 'Date de réalisation ', h('i', null, 'si connue')), h('input', { name: 'date', type: 'date', min: '1954-01-01', max: (AN + 1) + '-12-31', value: vraieDate(v.date), onchange: (e) => { if (!x && e.target.value) { form.elements.saison.value = e.target.value.slice(0, 4); proposer() } } })),
        h('label.fdf-champ.fdf-large', null, h('span', null, 'Club ', h('i', null, 'pour cette Flèche')), h('input', { name: 'club', list: 'fdf-clubs', autocomplete: 'off', value: v.club || '' })),
        h('div.fdf-cases', null,
          h('label', null, h('input', { type: 'checkbox', name: 'med', checked: Boolean(v.med) }), ' médaille demandée'),
          h('label', null, h('input', { type: 'checkbox', name: 'grp', checked: Boolean(v.grp) }), ' roulée en groupe')),
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'submit' }, x ? 'Enregistrer' : 'Ajouter au palmarès'),
          x ? h('button.fdf-btn', { type: 'button', onclick: () => { vue.modifie = null; rendreFiche() } }, 'Annuler') : null)
      )
      form.id = uid
      return form
    }

    async function enregistrerHomologation(corps, bouton, neuf) {
      await pendant(bouton, async () => {
        let r
        try { r = await api('POST', 'homologation', corps) } catch (e) {
          if (!e.doublon || !confirm(e.message + '\n\nEnregistrer quand même ?')) throw e
          r = await api('POST', 'homologation', Object.assign({ forcer: true }, corps))
        }
        vue.fiche = r
        vue.modifie = null
        majFiche(r)
        rendreListeP()
        rendreFiche()
        dire((neuf ? 'Ajouté : ' : 'Corrigé : ') + 'Paris-' + nomFleche(corps.fleche) + ' ' + corps.saison + '.')
      })
    }
    async function supprimer(x, bouton) {
      await pendant(bouton, async () => {
        const r = await api('POST', 'homologation-supprimer', { id: x.id })
        vue.fiche = r
        majFiche(r)
        rendreListeP()
        rendreFiche()
        dire('Paris-' + nomFleche(x.fleche) + ' ' + x.saison + ' supprimé.', ['Annuler', () => enregistrerHomologation(Object.assign({ forcer: true }, r.supprimee), null, true)])
      })
    }

    function formIdentite(p) {
      const v = p || { nom: '', prenom: '', sexe: 'H', dept: '', pays: 'FRANCE', tranche: '' }
      const form = h('form.fdf-form', {
        onsubmit: (e) => {
          e.preventDefault()
          pendant(form.querySelector('[type=submit]'), async () => {
            const corps = Object.assign(Object.fromEntries(new FormData(form)), { code: p ? p.code : '' })
            let r
            try { r = await api('POST', 'flechard', corps) } catch (err) {
              if (!err.doublon || !confirm(err.message + '\n\nCréer quand même une autre fiche, pour un homonyme ?')) throw err
              r = await api('POST', 'flechard', Object.assign({ forcer: true }, corps))
            }
            vue.fiche = r
            vue.identite = false
            majFiche(r)
            rendreListeP()
            rendreFiche()
            dire(p ? 'Identité corrigée.' : nomDe(r.flechard) + ' ajouté sous le code ' + r.flechard.code + '.')
          })
        }
      },
        h('label.fdf-champ', null, 'Nom', h('input', { name: 'nom', required: true, value: v.nom, autocomplete: 'off' })),
        h('label.fdf-champ', null, 'Prénom', h('input', { name: 'prenom', value: v.prenom, autocomplete: 'off' })),
        h('fieldset.fdf-choix', null, h('legend', null, 'Palmarès'), [['F', 'Femmes'], ['H', 'Hommes']].map((s) => h('label', null, h('input', { type: 'radio', name: 'sexe', value: s[0], checked: s[0] === v.sexe }), h('span', null, s[1])))),
        h('label.fdf-champ.fdf-court', null, 'Département', h('input', { name: 'dept', value: v.dept, autocomplete: 'off' })),
        h('label.fdf-champ', null, 'Pays', h('input', { name: 'pays', value: v.pays, autocomplete: 'off' })),
        h('label.fdf-champ', null, 'Tranche d’âge', h('select', { name: 'tranche' }, TRANCHES.map((t) => h('option', { value: t[0], selected: t[0] === v.tranche }, t[1])))),
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'submit' }, p ? 'Enregistrer' : 'Créer la fiche'),
          h('button.fdf-btn', { type: 'button', onclick: () => { vue.identite = false; rendreFiche() } }, 'Annuler'))
      )
      return form
    }

    function formEffacer(p) {
      const champ = h('input', { autocomplete: 'off', placeholder: p.code })
      return h('form.fdf-form', {
        onsubmit: (e) => {
          e.preventDefault()
          pendant(e.submitter, async () => {
            await api('POST', 'flechard-supprimer', { code: p.code, confirmation: champ.value.trim().toUpperCase() })
            infos.homologations -= vue.fiche.homologations.length
            personnes = personnes.filter((x) => x.code !== p.code)
            delete dossiers[p.code]
            indexer()
            vue.fiche = null
            rendreEtat()
            rendrePalmares()
            dire('Fiche effacée.')
          })
        }
      },
        h('p', null, 'Efface son identité, toutes ses homologations et son consentement. Les totaux du site baissent d’autant. C’est définitif : pour une demande d’effacement, ou une fiche créée par erreur.'),
        h('label.fdf-champ', null, 'Recopiez son code pour confirmer', champ),
        h('div.fdf-actions', null, h('button.fdf-btn.fdf-rouge', { type: 'submit' }, 'Effacer définitivement')))
    }

    /* Saisie de plusieurs lignes copiées d'un tableur. */
    const ENTETES = 'NOM Prénom | Flèche | date ou saison | formule | n° | club'
    let lignesLues = []
    function lireLigne(texte) {
      const c = texte.split(texte.includes('\t') ? '\t' : ';').map((s) => s.trim())
      const l = { texte, qui: c[0] || '', erreurs: [] }
      const gens = personnes.filter((p) => norm(nomDe(p)) === norm(c[0]) || norm(p.prenom + ' ' + p.nom) === norm(c[0]) || p.code === c[0].toUpperCase())
      const parClub = gens.length > 1 && c[5] ? gens.filter((p) => norm(p.club) === norm(c[5])) : gens
      if (parClub.length === 1) l.p = parClub[0]
      else l.erreurs.push(gens.length ? gens.length + ' personnes portent ce nom : saisissez son code' : 'personne inconnue : créez d’abord sa fiche')
      const dest = norm(c[1]).replace(/^paris /, '').replace(/ paris$/, '').replace(/^le /, '')
      const f = FLECHES.find((x) => [x[0], x[1]].some((n) => norm(n).replace(/^le /, '').replace('saint', 'st') === dest.replace('saint', 'st')))
      if (f) l.fleche = f[0]
      else l.erreurs.push('Flèche inconnue « ' + (c[1] || '') + ' »')
      const d = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(c[2] || '')
      const iso = /^\d{4}-\d{2}-\d{2}$/.test(c[2] || '') ? c[2] : d ? d[3] + '-' + d[2].padStart(2, '0') + '-' + d[1].padStart(2, '0') : ''
      l.date = iso
      l.saison = iso ? Number(iso.slice(0, 4)) : /^\d{4}$/.test(c[2] || '') ? Number(c[2]) : 0
      if (!l.saison) l.erreurs.push('date ou saison illisible')
      l.formule = { o: 'O', or: 'O', a: 'A', argent: 'A', b: 'B', bronze: 'B', '': 'B' }[norm(c[3])]
      if (!l.formule) l.erreurs.push('formule inconnue « ' + c[3] + ' »')
      l.num = (c[4] || '').replace(/\s/g, '')
      l.club = c[5] || (l.p ? l.p.club : '')
      return l
    }
    function collage() {
      const bilan = h('div', { 'aria-live': 'polite' })
      const zone = h('textarea', { rows: 8, spellcheck: false, placeholder: 'EXEMPLE Camille\tNice\t14/06/2026\tBronze\t1925\tAudax Club Parisien', oninput: () => { lignesLues = zone.value.split(/\r?\n/).filter((l) => l.trim()).map(lireLigne); montrer() } })
      const montrer = () => {
        const bonnes = lignesLues.filter((l) => !l.erreurs.length)
        bilan.replaceChildren(...(lignesLues.length ? [
          h('div.fdf-defile', null, h('table', null,
            h('thead', null, h('tr', null, ['Fléchard', 'Flèche', 'Saison', 'Formule', 'N°', 'Résultat'].map((t) => h('th', { scope: 'col' }, t)))),
            h('tbody', null, lignesLues.map((l) => h('tr', null,
              h('th', { scope: 'row' }, l.p ? nomDe(l.p) : l.qui),
              h('td', { 'data-t': 'Flèche' }, l.fleche ? 'Paris-' + nomFleche(l.fleche) : '—'),
              h('td', { 'data-t': 'Saison' }, l.saison ? String(l.saison) : '—'),
              h('td', { 'data-t': 'Formule' }, l.formule ? nomFormule(l.formule) : '—'),
              h('td', { 'data-t': 'N°' }, l.num || '—'),
              h('td', { 'data-t': 'Résultat' }, l.erreurs.length ? h('span.fdf-ko', null, l.erreurs.join(', ')) : l.fait ? 'enregistré' : 'prêt')
            ))))),
          h('div.fdf-actions', null, h('button.fdf-btn.fdf-prim', { type: 'button', disabled: !bonnes.some((l) => !l.fait), onclick: (e) => envoyerLignes(e.target, montrer) }, 'Enregistrer ' + pl(bonnes.filter((l) => !l.fait).length, 'ligne')))
        ] : []))
      }
      lignesLues = []
      return [
        h('h3', { tabIndex: -1 }, 'Coller un tableau'),
        h('p', null, 'Copiez les lignes dans votre tableur et collez-les ici. Une ligne par homologation, avec les colonnes dans cet ordre :'),
        h('p.fdf-colonnes', null, ENTETES.split(' | ').map((t) => h('span', null, t))),
        h('p.fdf-aide', null, 'Le n° et le club peuvent rester vides. Rien n’est enregistré avant votre clic.'),
        h('label.fdf-champ', null, 'Lignes', zone),
        bilan
      ]
    }
    async function envoyerLignes(bouton, montrer) {
      await pendant(bouton, async () => {
        let n = 0
        for (const l of lignesLues) {
          if (l.erreurs.length || l.fait) continue
          const c = clubs.find((k) => norm(k[0]) === norm(l.club)) || [l.club, '', '']
          try {
            majFiche(await api('POST', 'homologation', { code: l.p.code, fleche: l.fleche, saison: l.saison, formule: l.formule, date: l.date, num: l.num, club: c[0], clubCode: c[1], fede: c[2] }))
            l.fait = true
            n += 1
          } catch (e) { l.erreurs.push(e.message) }
          montrer()
        }
        rendreListeP()
        dire(pl(n, 'homologation enregistrée', 'homologations enregistrées') + '.')
      })
    }

    /* ---------- onglet Consentements ---------- */

    const chercheC = h('input', { type: 'search', placeholder: 'Nom, club, code ou e-mail', oninput: (e) => { vue.qc = e.target.value; vue.page = 1; rendreListeC() } })
    const filtresC = h('div.fdf-filtres', { role: 'group', 'aria-label': 'Filtrer par état' })
    const listeC = h('div')
    const pagesC = h('nav.fdf-pages', { 'aria-label': 'Pages' })
    const envoiC = h('div')
    let consentPret = false
    let envoi = null

    const FILTRES = [
      ['', 'Tous', () => true],
      ['sansmail', 'Sans e-mail', (d) => !d.email],
      ['amail', 'Mail à envoyer', (d) => d.email && !d.envoye && d.statut === 'attente'],
      ['envoye', 'En attente de réponse', (d) => d.envoye && d.statut === 'attente'],
      ['valide', 'Accord', (d) => d.statut === 'valide'],
      ['refuse', 'Refus', (d) => d.statut === 'refuse'],
      ['signale', 'À vérifier', (d) => d.signale]
    ]

    function resume(d, p) {
      const c = d.affichage === 'tout' ? { club: true, dept: true, age: true } : d.champs
      const bouts = [d.affichage === 'pseudo' ? '« ' + d.pseudo + ' »' : 'son nom']
      CHAMPS.forEach((x) => { if (c[x[0]]) bouts.push(x[1].toLowerCase()) })
      return bouts.join(', ')
    }
    function histoire(d) {
      if (d.statut !== 'attente') return (d.par === 'personne' ? 'Répondu par la personne' : 'Saisi par un responsable') + (d.repondu ? ' le ' + fdate(d.repondu) : '')
      if (d.signale) return '« Ce n’est pas moi », signalé le ' + fdate(d.signale) + '. Vérifiez l’adresse avant de renvoyer un mail.'
      if (!d.email) return 'Pas d’adresse e-mail'
      if (!d.envoye) return 'Mail pas encore envoyé'
      return 'Mail envoyé le ' + fdate(d.envoye) + (!d.lienActif ? ', lien désactivé' : d.confirme ? ', page ouverte le ' + fdate(d.confirme) : '')
    }

    function rendreConsentements() {
      if (!consentPret) {
        consentPret = true
        zones.consentements.append(
          envoiC,
          h('label.fdf-champ', null, 'Chercher', chercheC),
          filtresC, listeC, pagesC,
          h('details', null, h('summary', null, 'Ajouter des adresses e-mail en une fois'), formAdresses()),
          h('details', null, h('summary', null, 'Lire le mail que reçoivent les fléchards'),
            h('p', null, h('b', null, 'Objet : '), infos.mail.sujet), h('pre', null, infos.mail.corps)),
          h('p', null, h('button.fdf-btn', { type: 'button', onclick: exporter }, 'Exporter la liste (CSV)'))
        )
      }
      rendreEnvoi()
      rendreListeC()
    }

    const cibles = (relances) => personnes.filter((p) => {
      const d = dossier(p.code)
      return mailOk(d.email) && d.statut === 'attente' && !d.signale && (relances || !d.envoye)
    })

    function rendreEnvoi() {
      if (envoi) {
        envoiC.replaceChildren(h('div.fdf-encart', null,
          h('b', null, envoi.fini ? (envoi.stop ? 'Envoi arrêté' : 'Envoi terminé') : 'Envoi en cours'),
          h('progress', { max: envoi.total, value: envoi.fait }),
          h('p', null, pl(envoi.ok, 'mail envoyé', 'mails envoyés') + ' sur ' + fmt(envoi.total) + (envoi.ko.length ? '. ' + pl(envoi.ko.length, 'échec') + ' : ' + envoi.ko.slice(0, 4).join(', ') : '.')),
          envoi.fini
            ? h('button.fdf-btn', { type: 'button', onclick: () => { envoi = null; rendreEnvoi() } }, 'Fermer')
            : h('button.fdf-btn', { type: 'button', onclick: () => { envoi.stop = true } }, 'Arrêter')
        ))
        return
      }
      const neufs = cibles(false).length
      const relances = cibles(true).length - neufs
      envoiC.replaceChildren(h('div.fdf-encart', null,
        h('b', null, 'Demander leur accord aux fléchards'),
        h('p', null, 'Chacun reçoit par mail un lien personnel, et choisit lui-même ce que le site affiche. Sans réponse, il reste sous son code.'),
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'button', disabled: !neufs, onclick: () => envoyerTous(false) }, neufs ? 'Envoyer ' + pl(neufs, 'mail') : 'Aucun mail à envoyer'),
          relances ? h('button.fdf-btn', { type: 'button', onclick: () => envoyerTous(true) }, 'Relancer ' + pl(relances, 'personne') + ' sans réponse') : null)
      ))
    }

    async function envoyerTous(relance) {
      const liste = cibles(relance).filter((p) => Boolean(dossier(p.code).envoye) === relance)
      if (!confirm('Envoyer ' + pl(liste.length, 'mail') + ' maintenant ?' + (relance ? '\n\nChaque personne reçoit un nouveau lien, l’ancien ne marchera plus.' : ''))) return
      envoi = { total: liste.length, fait: 0, ok: 0, ko: [], stop: false, fini: false }
      while (liste.length > envoi.fait && !envoi.stop) {
        rendreEnvoi()
        const lot = liste.slice(envoi.fait, envoi.fait + LOT_MAIL)
        try {
          const r = await api('POST', 'envoyer', { codes: lot.map((p) => p.code) })
          r.resultats.forEach((x) => {
            if (x.ok) { envoi.ok += 1; dossiers[x.code] = x.dossier } else envoi.ko.push((parCode.has(x.code) ? nomDe(parCode.get(x.code)) : x.code) + ' (' + x.erreur + ')')
          })
        } catch (e) {
          envoi.ko.push(e.message)
          envoi.stop = true
        }
        envoi.fait += lot.length
      }
      envoi.fini = true
      rendreEnvoi()
      rendreListeC()
    }

    async function sauver(code, corps, bouton) {
      return pendant(bouton, async () => {
        const r = await api('POST', 'dossier', Object.assign({ code }, corps))
        majDossier(r.ancien, r.dossier)
        if (vue.ouvert === code) vue.ouvert = r.dossier.code
        rendreEnvoi()
        rendreListeC()
        return r.dossier
      })
    }

    function rendreListeC() {
      const f = FILTRES.find((x) => x[0] === vue.filtre)
      const trouves = chercher(personnes, vue.qc)
      filtresC.replaceChildren(...FILTRES.map((x) => {
        const n = trouves.filter((p) => x[2](dossier(p.code))).length
        return h('button', { type: 'button', 'aria-pressed': String(vue.filtre === x[0]), onclick: () => { vue.filtre = x[0]; vue.page = 1; rendreListeC() } }, x[1], h('span', null, fmt(n)))
      }))
      const liste = trouves.filter((p) => f[2](dossier(p.code)))
      const pages = Math.max(1, Math.ceil(liste.length / PAR_PAGE))
      vue.page = Math.min(vue.page, pages)
      const vis = liste.slice((vue.page - 1) * PAR_PAGE, vue.page * PAR_PAGE)
      listeC.replaceChildren(vis.length
        ? h('ul.fdf-dossiers', null, vis.map(ligneDossier))
        : h('div.fdf-vide', null, h('p', null, vue.qc ? 'Personne ne correspond à cette recherche.' : 'Personne dans cette catégorie pour l’instant.')))
      pagesC.replaceChildren(...(pages > 1 ? [
        h('button.fdf-btn', { type: 'button', disabled: vue.page === 1, onclick: () => { vue.page -= 1; rendreListeC() } }, 'Précédents'),
        h('span', null, 'Page ' + vue.page + ' sur ' + pages),
        h('button.fdf-btn', { type: 'button', disabled: vue.page === pages, onclick: () => { vue.page += 1; rendreListeC() } }, 'Suivants')
      ] : []))
    }

    function ligneDossier(p) {
      const d = dossier(p.code)
      const ouvert = vue.ouvert === p.code
      return h('li', { className: ouvert ? 'ouvert' : '' },
        h('button.fdf-tete', { type: 'button', 'aria-expanded': String(ouvert), onclick: () => { vue.ouvert = ouvert ? null : p.code; rendreListeC() } },
          h('b', null, nomDe(p)),
          h('span.fdf-pastille.' + (d.signale ? 'refuse' : d.statut), null, d.signale ? 'À vérifier' : STATUTS[d.statut]),
          h('span.fdf-suite', null, d.statut === 'valide' ? 'Affiche ' + resume(d, p) : histoire(d)),
          h('code', null, p.code)),
        ouvert ? detailDossier(p, d) : null)
    }

    function detailDossier(p, d) {
      const mail = h('input', { type: 'email', value: d.email, placeholder: 'prenom.nom@exemple.fr', autocomplete: 'off' })
      const peutEnvoyer = mailOk(d.email) && d.statut === 'attente'
      const choix = h('form.fdf-form', {
        onsubmit: (e) => {
          e.preventDefault()
          const f = new FormData(choix)
          sauver(p.code, { statut: 'valide', affichage: f.get('affichage'), champs: Object.fromEntries(CHAMPS.map((x) => [x[0], f.has(x[0])])) }, e.submitter)
        }
      },
        h('fieldset', null, h('legend', null, 'Ce que la personne accepte'), AFFICHAGES.map((a) => h('label', null, h('input', { type: 'radio', name: 'affichage', value: a[0], checked: a[0] === d.affichage }), ' ' + a[1]))),
        h('fieldset', null, h('legend', null, 'Infos en plus du nom ou du pseudonyme'), CHAMPS.map((x) => h('label', null, h('input', { type: 'checkbox', name: x[0], checked: d.champs[x[0]] }), ' ' + x[1]))),
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'submit' }, d.statut === 'valide' ? 'Enregistrer' : 'Enregistrer son accord'),
          d.statut !== 'refuse' ? h('button.fdf-btn', { type: 'button', onclick: (e) => sauver(p.code, { statut: 'refuse' }, e.target) }, 'Enregistrer son refus') : null,
          d.statut !== 'attente' ? h('button.fdf-lien', { type: 'button', onclick: (e) => sauver(p.code, { statut: 'attente' }, e.target) }, 'Remettre en attente') : null)
      )
      return h('div.fdf-detail', null,
        h('p.fdf-aide', null, [p.club, pl(p.nb, 'Flèche'), histoire(d)].filter(Boolean).join('. ') + '. ',
          h('button.fdf-lien', { type: 'button', onclick: () => { ouvrir('palmares'); ouvrirFiche(p.code) } }, 'Ouvrir son palmarès')),
        h('form.fdf-form', {
          onsubmit: (e) => {
            e.preventDefault()
            const m = mail.value.trim()
            if (m && !mailOk(m)) return dire('Cette adresse n’est pas valable.')
            if (d.lienActif && m !== d.email && !confirm('Le lien envoyé à ' + d.email + ' ne marchera plus. Changer l’adresse ?')) return
            sauver(p.code, { email: m }, e.submitter).then((r) => { if (r) dire('Adresse enregistrée.') })
          }
        },
          h('label.fdf-champ.fdf-large', null, 'Adresse e-mail', mail),
          h('div.fdf-actions', null,
            h('button.fdf-btn', { type: 'submit' }, 'Enregistrer l’adresse'),
            h('button.fdf-btn.fdf-prim', { type: 'button', disabled: !peutEnvoyer, onclick: (e) => envoyerUn(p, d, e.target) }, d.envoye ? 'Renvoyer le mail' : 'Envoyer le mail'),
            d.lienActif ? h('button.fdf-lien', { type: 'button', onclick: (e) => sauver(p.code, { revoquer: true }, e.target) }, 'Désactiver son lien') : null)),
        h('details', { open: d.statut !== 'attente' }, h('summary', null, d.statut === 'attente' ? 'La personne a répondu autrement que par le lien' : 'Modifier sa réponse'), choix))
    }

    async function envoyerUn(p, d, bouton) {
      if (d.lienActif && !confirm('Renvoyer le mail à ' + d.email + ' ? L’ancien lien ne marchera plus.')) return
      await pendant(bouton, async () => {
        const x = (await api('POST', 'envoyer', { codes: [p.code] })).resultats[0]
        if (!x.ok) throw new Error(x.erreur)
        dossiers[p.code] = x.dossier
        rendreEnvoi()
        rendreListeC()
        dire('Mail envoyé à ' + d.email + '.')
      })
    }

    function formAdresses() {
      const zone = h('textarea', { rows: 6, spellcheck: false, placeholder: 'EXEMPLE Camille ; camille@exemple.fr' })
      const bilan = h('p', { 'aria-live': 'polite' })
      return h('form.fdf-form', {
        onsubmit: (e) => {
          e.preventDefault()
          pendant(e.submitter, async () => {
            const refus = []
            let n = 0
            for (const l of zone.value.split(/\r?\n/).filter((x) => x.trim())) {
              const [qui, m] = l.split(/[;\t]/).map((s) => (s || '').trim())
              const gens = personnes.filter((p) => norm(nomDe(p)) === norm(qui) || p.code === qui.toUpperCase())
              if (gens.length !== 1) { refus.push(qui + (gens.length ? ' (homonymes, utilisez le code)' : ' (inconnu)')); continue }
              if (!mailOk(m)) { refus.push(qui + ' (adresse illisible)'); continue }
              const r = await api('POST', 'dossier', { code: gens[0].code, email: m })
              dossiers[r.dossier.code] = r.dossier
              n += 1
              bilan.textContent = pl(n, 'adresse enregistrée', 'adresses enregistrées') + '…'
            }
            bilan.textContent = pl(n, 'adresse enregistrée', 'adresses enregistrées') + '.' + (refus.length ? ' Lignes laissées de côté : ' + refus.join(', ') + '.' : '')
            rendreEnvoi()
            rendreListeC()
          })
        }
      },
        h('p', null, 'Une personne par ligne : son nom (ou son code), un point-virgule, son adresse.'),
        h('label.fdf-champ.fdf-large', null, 'Adresses', zone),
        h('div.fdf-actions', null, h('button.fdf-btn', { type: 'submit' }, 'Enregistrer les adresses')),
        bilan)
    }

    function telecharger(nom, contenu, type) {
      const a = h('a', { href: URL.createObjectURL(new Blob([contenu], { type })), download: nom })
      racine.append(a)
      a.click()
      a.remove()
    }
    function exporter() {
      /* Une cellule qui commence par = + - @ serait exécutée par le tableur. */
      const cellule = (v) => { const s = String(v == null ? '' : v); return '"' + (/^[=+\-@]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"' }
      const f = FILTRES.find((x) => x[0] === vue.filtre)
      const lignes = [['Code', 'Nom', 'Prénom', 'Club', 'E-mail', 'Réponse', 'Détail']].concat(
        chercher(personnes, vue.qc).filter((p) => f[2](dossier(p.code))).map((p) => {
          const d = dossier(p.code)
          return [p.code, p.nom, p.prenom, p.club, d.email, STATUTS[d.statut], histoire(d)]
        }))
      telecharger('consentements.csv', String.fromCharCode(0xFEFF) + lignes.map((l) => l.map(cellule).join(';')).join('\r\n'), 'text/csv;charset=utf-8')
    }

    /* ---------- onglet Sauvegarde et journal ---------- */

    function rendreBase() {
      const journal = h('div', null, h('p.fdf-aide', null, 'Chargement…'))
      const fichier = h('input', { type: 'file', accept: '.json,application/json' })
      const avance = h('p', { 'aria-live': 'polite' })
      zones.base.replaceChildren(
        h('h3', null, 'Sauvegarde'),
        h('p', null, 'Le fichier contient tout : noms, homologations, adresses e-mail et réponses. Rangez-le dans un endroit privé, ne l’envoyez pas par mail et ne le mettez jamais sur GitHub.'),
        h('div.fdf-actions', null, h('button.fdf-btn.fdf-prim', {
          type: 'button',
          onclick: (e) => pendant(e.target, async () => {
            const s = await api('POST', 'sauvegarde')
            telecharger('fleches-sauvegarde-' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(s), 'application/json')
          })
        }, 'Télécharger une sauvegarde')),
        h('details', { open: !personnes.length }, h('summary', null, 'Remplacer le palmarès par un fichier'),
          h('form.fdf-form', { onsubmit: (e) => { e.preventDefault(); importer(fichier.files[0], avance, e.submitter) } },
            h('p', null, 'Pour la première mise en place (fichier « base-fleches.json ») ou pour revenir à une sauvegarde. Le palmarès en place est remplacé en entier, seulement si le fichier est complet. Les consentements ne changent pas.'),
            h('label.fdf-champ.fdf-large', null, 'Fichier', fichier),
            h('div.fdf-actions', null, h('button.fdf-btn', { type: 'submit' }, 'Remplacer le palmarès')),
            avance)),
        h('h3', null, 'Dernières modifications'), journal
      )
      api('POST', 'journal').then((r) => {
        journal.replaceChildren(r.lignes.length ? h('div.fdf-defile', null, h('table', null,
          h('thead', null, h('tr', null, ['Date', 'Compte', 'Modification', 'Code'].map((t) => h('th', { scope: 'col' }, t)))),
          h('tbody', null, r.lignes.map((l) => h('tr', null,
            h('td', { 'data-t': 'Date' }, new Date(l.quand.replace(' ', 'T') + 'Z').toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })),
            h('td', { 'data-t': 'Compte' }, l.qui || 'page privée'), h('td', { 'data-t': 'Modification' }, l.quoi),
            h('td', { 'data-t': 'Code' }, l.code ? h('code', null, l.code) : '—')))))) : h('p.fdf-aide', null, 'Rien pour l’instant.'))
      }).catch((e) => journal.replaceChildren(h('p.fdf-ko', null, e.message)))
    }

    async function importer(f, avance, bouton) {
      if (!f) return dire('Choisissez d’abord un fichier.')
      let b
      try { b = JSON.parse(await f.text()) } catch (e) { b = null }
      if (!b || b.format !== 'fdf-base-1' || !Array.isArray(b.flechards) || !Array.isArray(b.homologations)) return dire('Ce fichier n’est pas une base de palmarès.')
      if (!confirm('Remplacer le palmarès par ce fichier ?\n\n' + pl(b.flechards.length, 'fléchard') + ', ' + pl(b.homologations.length, 'homologation') + '.' + (personnes.length ? '\nEn place aujourd’hui : ' + pl(personnes.length, 'fléchard') + ', ' + pl(infos.homologations, 'homologation') + '.' : ''))) return
      await pendant(bouton, async () => {
        await api('POST', 'importer', { etape: 'debut' })
        const total = b.flechards.length + b.homologations.length
        let fait = 0
        for (const cle of ['flechards', 'homologations']) {
          for (let i = 0; i < b[cle].length; i += LOT_IMPORT) {
            const lot = b[cle].slice(i, i + LOT_IMPORT)
            await api('POST', 'importer', { etape: 'lot', [cle]: lot })
            fait += lot.length
            avance.textContent = 'Envoi : ' + Math.round((fait / total) * 100) + ' %'
          }
        }
        await api('POST', 'importer', { etape: 'fin', nbFlechards: b.flechards.length, nbHomologations: b.homologations.length })
        await charger()
        vue.fiche = null
        rendreEtat()
        rendreBase()
        dire('Palmarès remplacé : ' + pl(personnes.length, 'fléchard') + ', ' + pl(infos.homologations, 'homologation') + '.')
      }).then(() => { if (/%/.test(avance.textContent)) avance.textContent = '' })
    }

    /* ---------- démarrage ---------- */

    charger().then(() => {
      racine.querySelector('.fdf-chargement').remove()
      racine.append(
        h('header.fdf-haut', null, h('h2', null, 'Palmarès et consentements'), etat),
        h('div.fdf-onglets', { role: 'tablist', 'aria-label': 'Espaces du panneau' }, onglets),
        ...Object.values(zones),
        h('datalist', { id: 'fdf-clubs' }, clubs.map((c) => h('option', { value: c[0] }))),
        annonce)
      rendreEtat()
      ouvrir(personnes.length ? 'palmares' : 'base')
    }).catch((e) => {
      racine.querySelector('.fdf-chargement').replaceWith(h('p.fdf-ko', { role: 'alert' }, e.message))
    })
  })()
  </script>
</div>
FDF_HTML;
});

add_shortcode('fdf_consentement', function () {
	return fdf_config() . <<<'FDF_HTML'
<div id="fdf-moi" class="fdf fdf-moi">
  <style>
#fdf-moi { --bleu: #0c4ea8; --bleu-fonce: #083a80; --rouge: #d1000e; --lilas: #b4baea; --lilas-clair: #eef0fb; --encre: #14234a; --gris: #4b5779; --trait: #7f88ad;
  box-sizing: border-box; position: relative; max-width: 1200px; margin: 0 auto; padding: 8px 0 72px; container-type: inline-size;
  font: 400 18px/1.55 'ACP Texte', 'Century Gothic', Futura, system-ui, sans-serif; color: var(--encre); text-align: left; }
#fdf-moi *, #fdf-moi *::before, #fdf-moi *::after { box-sizing: border-box; }
#fdf-moi [hidden] { display: none !important; }
#fdf-moi :is(h2, h3, h4, p, ul, ol, dl, fieldset, legend, table, pre, header, details) { margin: 0; padding: 0; border: 0; color: inherit; letter-spacing: 0; text-transform: none; }
#fdf-moi :is(h2, h3) { font-family: 'ACP Titre', 'Arial Narrow', Impact, sans-serif; font-weight: 400; text-wrap: balance; }
#fdf-moi h2 { margin-bottom: 14px; font-size: clamp(34px, 6cqi, 56px); line-height: 1.12; color: var(--bleu); }
#fdf-moi h3 { margin: 40px 0 12px; font-size: 27px; line-height: 1.25; }
#fdf-moi h4 { margin: 32px 0 10px; font: 600 20px/1.35 'ACP Texte', 'Century Gothic', Futura, system-ui, sans-serif; }
#fdf-moi :is(h2, h3):focus { outline: 0; }
#fdf-moi p { max-width: 68ch; margin-bottom: 14px; }
#fdf-moi :is(b, strong, th) { font-weight: 600; }
#fdf-moi code { padding: 0; font: 500 16px/1.4 'ACP Texte', 'Century Gothic', system-ui, sans-serif; font-variant-numeric: tabular-nums; color: var(--gris); background: none; border: 0; white-space: nowrap; }
#fdf-moi :is(a, .fdf-lien, summary) { color: var(--bleu); text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 4px; }
#fdf-moi :is(a, .fdf-lien, summary):hover { text-decoration-thickness: 2px; }
#fdf-moi :focus-visible { outline: 3px solid var(--rouge); outline-offset: 3px; }
#fdf-moi .fdf-cache { position: absolute; left: 0; top: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
#fdf-moi .fdf-aide { font-size: 16px; line-height: 1.45; color: var(--gris); }
#fdf-moi .fdf-chargement { padding: 48px 0; color: var(--gris); }
#fdf-moi :is(.fdf-btn, .fdf-lien, .fdf-tete, .fdf-liste button, .fdf-filtres button, .fdf-onglets button, .fdf-toast button) { margin: 0; font: inherit; letter-spacing: 0; text-transform: none; text-shadow: none; box-shadow: none; cursor: pointer; }
#fdf-moi .fdf-btn { display: inline-flex; align-items: center; justify-content: center; min-height: 46px; padding: 8px 20px; font-weight: 500; line-height: 1.3; text-align: center; text-decoration: none; color: var(--bleu); background: #fff; border: 2px solid var(--bleu); border-radius: 6px; }
#fdf-moi .fdf-btn:hover { color: #fff; background: var(--bleu); }
#fdf-moi .fdf-btn.fdf-prim { color: #fff; background: var(--bleu); }
#fdf-moi .fdf-btn.fdf-prim:hover { background: var(--bleu-fonce); border-color: var(--bleu-fonce); }
#fdf-moi .fdf-btn.fdf-rouge { color: var(--rouge); border-color: var(--rouge); }
#fdf-moi .fdf-btn.fdf-rouge:hover { color: #fff; background: var(--rouge); }
#fdf-moi .fdf-btn:disabled { color: var(--gris); background: var(--lilas-clair); border-color: var(--lilas-clair); cursor: default; }
#fdf-moi .fdf-lien { min-height: 44px; padding: 6px 2px; font-size: 17px; font-weight: 500; background: none; border: 0; border-radius: 0; }
#fdf-moi .fdf-lien.fdf-rouge { color: var(--rouge); }
#fdf-moi .fdf-lien:disabled { color: var(--gris); cursor: default; }
#fdf-moi .fdf-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 14px; }
#fdf-moi .fdf-form { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 18px 20px; margin: 0 0 20px; }
#fdf-moi .fdf-form > :is(.fdf-large, .fdf-actions, .fdf-cases, p, fieldset:not(.fdf-choix)) { flex: 1 1 100%; }
#fdf-moi .fdf-form > p { margin: 0; }
#fdf-moi .fdf-champ { display: block; flex: 1 1 210px; margin: 0; font-size: 17px; font-weight: 500; line-height: 1.4; }
#fdf-moi .fdf-champ.fdf-court { flex: 0 1 150px; }
#fdf-moi .fdf-champ i { font-style: normal; font-weight: 400; color: var(--gris); }
#fdf-moi .fdf-champ :is(input, select, textarea) { display: block; width: 100%; max-width: none; height: 46px; margin: 6px 0 0; padding: 0 14px; font: inherit; font-size: 18px; font-weight: 400; color: var(--encre); background-color: #fff; border: 1.5px solid var(--trait); border-radius: 6px; box-shadow: none; }
#fdf-moi .fdf-champ textarea { height: auto; padding: 12px 14px; line-height: 1.5; white-space: pre; overflow-x: auto; }
#fdf-moi .fdf-champ input[type='file'] { height: auto; padding: 10px 14px; }
#fdf-moi .fdf-champ ::placeholder { color: var(--gris); opacity: 1; }
#fdf-moi .fdf-champ :is(input, select, textarea):hover { border-color: var(--bleu); }
#fdf-moi .fdf-champ :is(input, select, textarea):focus { border-color: var(--bleu); outline: 3px solid var(--rouge); outline-offset: 1px; }
#fdf-moi legend { margin-bottom: 6px; font-size: 17px; font-weight: 500; line-height: 1.4; }
#fdf-moi :is(input[type='checkbox'], input[type='radio']) { flex: none; width: 22px; height: 22px; margin: 0; accent-color: var(--bleu); }
#fdf-moi :is(fieldset:not(.fdf-choix, .fdf-options), .fdf-cases) label { display: flex; align-items: center; gap: 10px; min-height: 44px; margin: 0; font-weight: 400; cursor: pointer; }
#fdf-moi .fdf-cases { display: flex; flex-wrap: wrap; gap: 0 28px; }
#fdf-moi .fdf-message { max-width: 68ch; margin-bottom: 20px; padding: 14px 18px; background: var(--lilas-clair); }
#fdf-moi .fdf-message.ok { color: #fff; background: var(--bleu); }
#fdf-moi .fdf-message.ko { color: var(--encre); background: #fdecec; box-shadow: inset 0 0 0 1.5px var(--rouge); }
#fdf-moi .fdf-ko { font-weight: 500; color: var(--rouge); }
#fdf-moi .fdf-encart { margin-bottom: 32px; padding: 24px 28px; background: var(--lilas-clair); }
#fdf-moi .fdf-encart > b { display: block; margin-bottom: 4px; font-size: 21px; line-height: 1.35; }
#fdf-moi .fdf-encart > p:last-child { margin: 0; }
#fdf-moi { max-width: 720px; }
#fdf-moi .fdf-encart > .fdf-nom { font: 400 32px/1.2 'ACP Titre', 'Arial Narrow', Impact, sans-serif; }
#fdf-moi .fdf-options { display: grid; margin: 28px 0 8px; border-bottom: 1px solid var(--lilas); }
#fdf-moi .fdf-options legend { margin-bottom: 12px; font: 400 27px/1.25 'ACP Titre', 'Arial Narrow', Impact, sans-serif; }
#fdf-moi .fdf-option { display: flex; gap: 16px; margin: 0; padding: 16px 14px; border-top: 1px solid var(--lilas); cursor: pointer; }
#fdf-moi .fdf-option:hover { background: var(--lilas-clair); }
#fdf-moi .fdf-option:has(input:checked) { background: var(--lilas-clair); box-shadow: inset 4px 0 var(--rouge); }
#fdf-moi .fdf-option input { margin-top: 3px; }
#fdf-moi .fdf-option b { display: block; font-size: 20px; line-height: 1.35; }
#fdf-moi .fdf-option small { font-size: 17px; line-height: 1.45; color: var(--gris); }
#fdf-moi .fdf-pseudo { margin: 16px 0 0; }
#fdf-moi .fdf-pseudo b { font-size: 21px; }
#fdf-moi .fdf-options ~ fieldset { margin-top: 20px; }
#fdf-moi .fdf-apercu { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 20px; margin-bottom: 28px; padding: 18px 20px; background: #fff; border: 1.5px solid var(--lilas); }
#fdf-moi .fdf-apercu b { font-size: 21px; }
#fdf-moi .fdf-apercu span { color: var(--gris); }
#fdf-moi .fdf-apercu span:last-child { margin-left: auto; color: var(--encre); font-variant-numeric: tabular-nums; }
#fdf-moi ul { padding-left: 24px; list-style: disc; }
#fdf-moi li { margin-bottom: 8px; }
#fdf-moi li::marker { color: var(--bleu); }
#fdf-moi .fdf-actions + p { margin-top: 18px; }
@container (max-width: 860px) {
}
@container (max-width: 620px) {
  #fdf-moi .fdf-actions .fdf-btn { flex: 1 1 auto; }
  #fdf-moi .fdf-encart { padding: 18px; }
  #fdf-moi .fdf-apercu { display: grid; }
  #fdf-moi .fdf-apercu span:last-child { margin: 0; }
}
  </style>
  <div data-zone="contenu"><p class="fdf-chargement">Chargement…</p></div>
  <script>
  (function () {
    'use strict'
    const CFG = Object.assign({
      rest: '/wp-json/fdf/v1/',
      contact: 'fleches-et-relais-de-france@audax-club-parisien.com'
    }, window.FDF || {})
    const racine = document.getElementById('fdf-moi')
    const zone = racine.querySelector('[data-zone="contenu"]')
    const CHAMPS = [['club', 'mon club'], ['dept', 'mon département et mon pays'], ['age', 'ma tranche d’âge']]
    const AGES = { a: '65 ans et plus', b: '50 à 65 ans', c: '35 à 50 ans', d: '20 à 35 ans', e: 'moins de 20 ans' }

    /* Le jeton est après « # » : il n'est jamais envoyé au serveur dans
       l'adresse. On l'enlève aussitôt de la barre d'adresse et on le garde
       pour cet onglet seulement. */
    const m = /[#&]t=([A-Za-z0-9_-]+)/.exec(location.hash)
    const jeton = m ? m[1] : sessionStorage.getItem('fdf-t')
    if (m) {
      sessionStorage.setItem('fdf-t', jeton)
      sessionStorage.removeItem('fdf-e')
      history.replaceState(null, '', location.pathname + location.search)
    }

    /* Les textes passent toujours par textContent, jamais lus comme du HTML. */
    function h(balise, props, ...enfants) {
      const [nom, ...classes] = balise.split('.')
      const el = document.createElement(nom)
      if (classes.length) el.className = classes.join(' ')
      for (const [k, v] of Object.entries(props || {})) {
        if (v === null || v === undefined || v === false) continue
        if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
        else if (k in el && !k.startsWith('aria')) el[k] = v
        else el.setAttribute(k, v === true ? '' : v)
      }
      for (const e of enfants.flat(3)) if (e !== null && e !== undefined && e !== false) el.append(e)
      return el
    }
    const fmt = (n) => Number(n || 0).toLocaleString('fr-FR')
    const pl = (n, mot) => fmt(n) + ' ' + mot + (n > 1 ? 's' : '')
    const fdate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '')

    async function api(chemin, corps) {
      let r
      try {
        r = await fetch(CFG.rest + 'moi/' + chemin, {
          method: 'POST',
          credentials: 'omit',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ t: jeton, email }, corps))
        })
      } catch (e) {
        throw Object.assign(new Error('Le site ne répond pas. Vérifiez votre connexion et réessayez.'), { reseau: true })
      }
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw Object.assign(new Error(j.message || 'Erreur ' + r.status), { code: j.code || '' })
      return j
    }

    let D = null
    let email = sessionStorage.getItem('fdf-e') || ''
    let choix = { affichage: '', champs: {} }

    /* Affiche une étape et place le lecteur d'écran sur son titre. */
    function montrer(...enfants) {
      zone.replaceChildren(...enfants.filter(Boolean))
      const t = zone.querySelector('h2')
      if (t) { t.tabIndex = -1; t.focus({ preventScroll: true }) }
      if (racine.getBoundingClientRect().top < 0) racine.scrollIntoView({ block: 'start' })
    }

    function impossible(message) {
      montrer(
        h('h2', null, 'Ce lien ne s’ouvre pas'),
        h('p.fdf-message.ko', { role: 'alert' }, message),
        h('p', null, 'Cette page ne s’ouvre qu’avec le lien personnel reçu par e-mail. Pour en recevoir un nouveau, écrivez à ', h('a', { href: 'mailto:' + CFG.contact }, CFG.contact), '.')
      )
    }

    /* Étape 1 : rien n'est montré tant que l'adresse qui a reçu le lien n'est pas retapée. */
    function etapeEmail(message) {
      const champ = h('input', { type: 'email', name: 'email', required: true, autocomplete: 'email', value: email })
      if (message) champ.setAttribute('aria-describedby', 'fdf-err')
      montrer(
        h('h2', null, 'Votre page personnelle'),
        h('p', null, 'Pour être sûrs que c’est bien vous, nous vous demandons l’adresse e-mail à laquelle vous avez reçu le lien.'),
        message ? h('p.fdf-message.ko', { id: 'fdf-err', role: 'alert' }, message) : null,
        h('form.fdf-form', {
          onsubmit: (e) => {
            e.preventDefault()
            email = champ.value.trim()
            agir(e.submitter, () => api('lire').then((r) => { sessionStorage.setItem('fdf-e', email); ouvrir(r) }))
          }
        },
          h('label.fdf-champ.fdf-large', null, 'Votre adresse e-mail', champ),
          h('div.fdf-actions', null, h('button.fdf-btn.fdf-prim', { type: 'submit' }, 'Continuer'))),
        h('p.fdf-aide', null, 'Après cinq adresses fausses, le lien est désactivé.')
      )
      champ.focus()
    }

    /* Étape 2 : la personne confirme que le nom enregistré est bien le sien. */
    function etapeConfirmer() {
      const i = D.ident
      montrer(
        h('h2', null, 'Est-ce bien vous ?'),
        h('div.fdf-encart', null,
          h('b.fdf-nom', null, i.prenom + ' ' + i.nom),
          i.club ? h('p', null, i.club) : null),
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'button', onclick: (e) => agir(e.target, () => api('confirmer', { moi: true }).then(ouvrir)) }, 'Oui, c’est moi'),
          h('button.fdf-btn', {
            type: 'button',
            onclick: (e) => {
              if (confirm('Ce n’est pas vous ? Le lien sera désactivé et l’organisation prévenue.')) agir(e.target, () => api('confirmer', { moi: false }).then(finSignale))
            }
          }, 'Non, ce n’est pas moi'))
      )
    }
    function finSignale() {
      sessionStorage.removeItem('fdf-t')
      sessionStorage.removeItem('fdf-e')
      montrer(
        h('h2', null, 'Merci de nous avoir prévenus'),
        h('p', null, 'Ce lien est désactivé et rien ne sera affiché. Si vous avez roulé des Flèches de France, écrivez à ', h('a', { href: 'mailto:' + CFG.contact }, CFG.contact), ' pour recevoir le vôtre.'))
    }

    /* La ligne du palmarès, telle que le public la verra. */
    function apercu() {
      const i = D.ident
      const c = choix.affichage === 'tout' ? { club: true, dept: true, age: true } : choix.champs
      const infos = [c.club ? i.club : '', c.dept ? [i.dept, i.pays].filter(Boolean).join(', ') : '', c.age ? AGES[i.tranche] : ''].filter(Boolean)
      return [
        h('b', null, { pseudo: D.pseudo, '': D.code }[choix.affichage] ?? i.nom + ' ' + i.prenom),
        h('span', null, infos.join(', ') || (choix.affichage ? 'aucune autre information' : 'votre code, sans autre information')),
        h('span', null, pl(i.nb, 'Flèche') + ', ' + fmt(i.km) + ' km')
      ]
    }

    function rendre(enregistre) {
      const i = D.ident
      const vueApercu = h('div.fdf-apercu', { 'aria-live': 'polite' })
      const cases = h('fieldset', null, h('legend', null, 'Et aussi'), CHAMPS.map((x) => h('label', null,
        h('input', { type: 'checkbox', checked: Boolean(choix.champs[x[0]]), onchange: (e) => { choix.champs[x[0]] = e.target.checked; suivre() } }), ' ' + x[1])),
        h('p.fdf-aide', null, 'Dans un petit club, ces informations peuvent suffire à vous reconnaître sous un pseudonyme.'))
      const manque = h('p.fdf-message.ko', { role: 'alert', hidden: true }, 'Choisissez d’abord une des trois options.')
      const pseudo = h('p.fdf-pseudo', null, 'Votre pseudonyme : ', h('b', null, D.pseudo), ' ',
        h('button.fdf-lien', { type: 'button', onclick: (e) => agir(e.target, () => api('pseudo').then((r) => { D.pseudo = r.pseudo; pseudo.querySelector('b').textContent = r.pseudo; suivre() })) }, 'En tirer un autre'))
      const options = [
        ['tout', 'Tout afficher', 'Nom, prénom, club, département et tranche d’âge.'],
        ['choix', 'Mon nom, et ce que je coche', 'Vous choisissez les autres informations une par une.'],
        ['pseudo', 'Un pseudonyme', 'Un prénom d’emprunt remplace votre nom.']
      ].map((o) => h('label.fdf-option', null,
        h('input', { type: 'radio', name: 'fdf-aff', value: o[0], checked: choix.affichage === o[0], onchange: () => { choix.affichage = o[0]; suivre() } }),
        h('span', null, h('b', null, o[1]), h('small', null, o[2]))))
      function suivre() {
        vueApercu.replaceChildren(...apercu())
        cases.hidden = !choix.affichage || choix.affichage === 'tout'
        cases.lastChild.hidden = choix.affichage !== 'pseudo'
        if (choix.affichage) manque.hidden = true
        pseudo.hidden = choix.affichage !== 'pseudo'
      }
      suivre()
      function demander() {
        manque.hidden = false
        zone.querySelector('.fdf-options input').focus()
      }
      const repondu = D.statut !== 'attente'
      montrer(
        h('h2', null, 'Bonjour ' + i.prenom),
        repondu ? h('p.fdf-message.' + (D.statut === 'valide' ? 'ok' : 'neutre'), { role: enregistre ? 'status' : null },
          D.statut === 'valide'
            ? 'Votre choix est enregistré. Le palmarès le montre dans les cinq minutes.'
            : 'Votre refus est enregistré. Le palmarès ne montre que votre code, ' + D.code + '.') : null,
        h('p', null, 'Vous avez ' + pl(i.nb, 'Flèche') + ' au palmarès, soit ' + fmt(i.km) + ' km. ' +
          (D.statut === 'valide' ? '' : 'Pour le public, elles sont au nom de code ' + D.code + ', tiré au hasard. ') +
          'Choisissez ci-dessous ce que le site affiche.'),
        h('fieldset.fdf-options', null, h('legend', null, 'Ce que le site affiche'), options),
        pseudo, cases,
        h('h3', null, 'Le public verra'), vueApercu,
        manque,
        h('div.fdf-actions', null,
          h('button.fdf-btn.fdf-prim', { type: 'button', onclick: (e) => !choix.affichage ? demander() : agir(e.target, () => api('choix', { decision: 'valide', affichage: choix.affichage, champs: choix.champs }).then(fini)) }, D.statut === 'valide' ? 'Enregistrer' : 'Je suis d’accord'),
          D.statut === 'refuse' ? null : h('button.fdf-btn', { type: 'button', onclick: (e) => agir(e.target, () => api('choix', { decision: 'refuse' }).then(fini)) }, D.statut === 'valide' ? 'Retirer mon accord' : 'Je refuse, garder mon code')),
        repondu ? h('p', null, h('a', { href: D.palmares, target: '_blank', rel: 'noopener' }, 'Voir ma ligne sur le palmarès')) : null,
        h('h3', null, 'Bon à savoir'),
        h('ul', null,
          h('li', null, 'Votre e-mail, votre téléphone et votre adresse ne sont jamais publiés.'),
          h('li', null, 'Les dates exactes de vos Flèches non plus, seulement la saison.'),
          h('li', null, 'Ce lien vous permet de changer d’avis jusqu’au ' + fdate(D.expire) + '.'),
          h('li', null, 'Une erreur dans votre palmarès, ou l’envie d’en être retiré ? Écrivez à ', h('a', { href: 'mailto:' + CFG.contact }, CFG.contact), '.'))
      )
    }

    function ouvrir(r) {
      D = r
      choix = { affichage: r.affichage || '', champs: Object.assign({}, r.champs) }
      if (r.confirme) rendre()
      else etapeConfirmer()
    }
    function fini(r) {
      D = r
      choix = { affichage: r.affichage || '', champs: Object.assign({}, r.champs) }
      rendre(true)
    }

    /* Lance une action : bouton désactivé pendant ce temps, erreurs traduites en étape. */
    function agir(bouton, travail) {
      if (bouton) bouton.disabled = true
      return travail().catch((e) => {
        if (bouton) bouton.disabled = false
        if (e.code === 'fdf_email') return etapeEmail(e.message)
        if (e.reseau) return alert(e.message)
        sessionStorage.removeItem('fdf-e')
        impossible(e.message)
      })
    }

    if (!jeton) return impossible('Aucun lien personnel détecté.')
    // même onglet, adresse déjà vérifiée : on reprend directement
    if (email) api('lire').then(ouvrir).catch(() => { email = ''; etapeEmail() })
    else etapeEmail()
  })()
  </script>
</div>
FDF_HTML;
});
