<?php
/**
 * WordPress LOCAL seulement (npm run wp) : ne jamais installer sur le vrai site.
 *
 *  - crée les pages « Panneau » et « Mon consentement » au premier démarrage ;
 *  - remplit la base avec prive/base-fleches.json, sans passer par l'import du
 *    panneau (trop lent sous Node) ;
 *  - aucun vrai mail ne part : ils arrivent dans la page « Boîte d'envoi ».
 */

if (!defined('ABSPATH')) {
	exit;
}

/* Playground connecte tout visiteur sans cookie, par une redirection qui fait
   perdre le contenu envoyé. La page privée appelle l'API sans cookie : on l'en
   dispense. */
if (strpos($_SERVER['REQUEST_URI'] ?? '', '/fdf/v1/') !== false) {
	$_COOKIE['playground_auto_login_already_happened'] = '1';
}

add_action('init', function () {
	if (get_option('fdf_local') === '1') {
		return;
	}
	update_option('permalink_structure', '/%postname%/');
	update_option('blogname', 'Flèches de France (local)');
	foreach (['panneau' => ['Panneau', '[fdf_panneau]'], 'mon-consentement' => ['Mon consentement', '[fdf_consentement]'], 'boite' => ['Boîte d’envoi', '[fdf_boite]']] as $slug => $p) {
		wp_insert_post(['post_type' => 'page', 'post_status' => 'publish', 'post_name' => $slug, 'post_title' => $p[0], 'post_content' => $p[1]]);
	}
	update_option('fdf_local', '1');
	flush_rewrite_rules();
}, 99);

add_action('init', function () {
	global $wpdb;
	$f = WP_CONTENT_DIR . '/database/base-fleches.json';
	if (!is_file($f) || $wpdb->get_var('SELECT code FROM ' . fdf_t('flechards') . ' LIMIT 1')) {
		return;
	}
	$base = json_decode(file_get_contents($f), true);
	$pdo = new PDO('sqlite:' . (defined('FQDB') ? FQDB : DB_DIR . '/' . DB_FILE));
	$pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
	$pdo->exec('PRAGMA journal_mode = MEMORY');
	$pdo->beginTransaction();
	$q = $pdo->prepare('INSERT INTO ' . fdf_t('flechards') . ' (code, nom, prenom, sexe, dept, pays, tranche) VALUES (?,?,?,?,?,?,?)');
	foreach ($base['flechards'] as $p) {
		$q->execute([$p['code'], $p['nom'], $p['prenom'], $p['sexe'], $p['dept'], $p['pays'], $p['tranche']]);
	}
	$q = $pdo->prepare('INSERT INTO ' . fdf_t('homologations') . ' (code, saison, fleche, formule, jour, num, club, club_code, fede, med, grp) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
	foreach ($base['homologations'] as $h) {
		$q->execute([$h['code'], $h['saison'], $h['fleche'], $h['formule'], $h['date'], $h['num'], $h['club'], $h['clubCode'], $h['fede'], $h['med'], $h['grp']]);
	}
	$pdo->commit();
	update_option('fdf_maj', $base['maj'], false);
	delete_option('fdf_publication');
}, 98);

add_filter('pre_wp_mail', function ($rien, $m) {
	$b = get_option('fdf_boite', []);
	array_unshift($b, ['a' => $m['to'], 'sujet' => $m['subject'], 'corps' => $m['message'], 'quand' => current_time('mysql')]);
	update_option('fdf_boite', array_slice($b, 0, 100), false);
	return true;
}, 10, 2);

add_shortcode('fdf_boite', function () {
	$h = '<p>Les mails que le site aurait envoyés. Ouvrez un lien comme si vous étiez la personne.</p>';
	foreach (get_option('fdf_boite', []) as $m) {
		$h .= '<article style="border:1px solid #ccc;padding:1rem;margin:0 0 1rem"><b>' . esc_html($m['sujet']) . '</b><br><small>' . esc_html($m['quand'] . ' · à ' . $m['a']) . '</small>'
			. '<p style="white-space:pre-wrap">' . make_clickable(esc_html($m['corps'])) . '</p></article>';
	}
	return $h;
});
