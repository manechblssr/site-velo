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
const FDF_FLECHES = /*@@FLECHES@@*/[];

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
/*@@POLICES@@*/
</style>
FDF_CSS;

add_shortcode('fdf_panneau', function () {
	if (!fdf_admin()) {
		return '<p>Accès réservé à l’équipe des Flèches de France. <a href="' . esc_url(wp_login_url(get_permalink())) . '">Se connecter</a></p>';
	}
	return fdf_config(['nonce' => wp_create_nonce('wp_rest')]) . <<<'FDF_HTML'
/*@@PANNEAU@@*/
FDF_HTML;
});

add_shortcode('fdf_consentement', function () {
	return fdf_config() . <<<'FDF_HTML'
/*@@MOI@@*/
FDF_HTML;
});
