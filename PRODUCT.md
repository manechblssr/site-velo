# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Fléchards** : ils consultent leur palmarès sous leur code, ou sous leur nom s'ils l'ont accepté, et vérifient les délais. Souvent plus de 50 ans, sur ordinateur comme sur téléphone.
- **Randonneurs du club et visiteurs** : ils cherchent le calendrier, une organisation (Flèches, BRM, Paris-Brest-Paris), une actualité.
- **Équipe des Flèches de France** : elle tient le palmarès et les consentements dans le panneau WordPress, sans connaissance technique.

## Product Purpose

Remettre en forme toutes les pages du site de l'Audax Club Parisien et faire vivre le palmarès des Flèches de France : carte, palmarès individuel et par club, défis, évolution depuis 1954. Chacun est anonyme tant qu'il n'a pas donné son accord.

## Positioning

Le palmarès complet des Flèches depuis 1997 (17 094 homologations, 3 813 fléchards, 455 clubs) et les totaux annuels du club depuis 1954, dans le site du club.

## Operating Context

Données, module WordPress et publication : voir `README.md`. Le site n'a pas de serveur. Il affiche le palmarès embarqué, puis celui du WordPress du club dès qu'il répond.

## Capabilities and Constraints

- Pages du club (`#/notre-club`, `#/organisations`, `#/paris-brest-paris`, `#/calendrier`, `#/actualites`, `#/partenaires`) et vues des Flèches (`#/presentation`, `#/carte`, `#/annuaire`, `#/clubs`, `#/defis`, `#/evolution`, `#/savoir`).
- Contraintes : aucune clé, aucun nom dans le dépôt, aucun appel à un autre site que celui du club et OpenStreetMap, build sans erreur.

## Brand Commitments

Tout vient du logo et du maillot du club.

- Le bleu du logo est au club : titres, liens, boutons. Le rouge du coureur est à la personne qui regarde : page en cours, Flèche choisie, inscription, contour au clavier. Le lilas du paysage sert de terrain : cartes et fonds. Le grenat et la chair du maillot restent au pied de page.
- Or, argent et bronze ne désignent que les formules.
- Ce qui se clique a des coins arrondis (6 px), ce qui se lit a des coins droits.
- Anton pour les grands titres, Jost pour le reste. Pas d'ombre, pas de dégradé, pas de capitales espacées.
- Les textes officiels du club ne sont pas réécrits. Les textes d'interface sont courts et disent ce qui va se passer.

## Evidence on Hand

- Palmarès : classeur du club (privé), journal depuis 1997.
- Histoire : `src/lib/histoire.js`, chaque chiffre avec sa source. Les années 1975 à 1996 sont lues sur un graphique du club de 2008, à quatre unités près.
- Aucun palmarès nominatif d'avant 1997 n'existe en ligne. Ne rien inventer.

## Product Principles

1. **Fidélité avant esthétique** : le contenu officiel ACP prime ; le habillage ne réécrit jamais une donnée.
2. **Anonyme par défaut** : aucun nom sans accord, et un accord se retire aussi simplement qu'il se donne.
3. **Divulgation progressive** : l'essentiel au premier plan, les détails en panneaux, onglets ou filtres repliables.
4. **Lisibilité et respect** : contraste AA, cibles tactiles 44 px, données sensibles masquées par défaut (RGPD).
5. **Zéro erreur** : build, console et interactions vérifiés avant livraison.

## Accessibility & Inclusion

- Contraste WCAG AA (4.5:1 texte courant, 3:1 grands textes et bordures de composants), navigation clavier avec anneau de focus visible, lien d'évitement « Aller au contenu ».
- `prefers-reduced-motion` respecté ; cibles tactiles ≥ 44 px sur mobile ; tableaux lisibles et défilables sur petite largeur.
