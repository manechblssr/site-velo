# Flèches de France

Les pages Flèches de France de l'Audax Club Parisien : présentation et règlement, carte, palmarès individuel et par club, évolution depuis 1954, défis. En français et en anglais. Les anciennes adresses des autres pages du club mènent à son site (`src/lib/club.js`).

En ligne : https://manechblssr.github.io/site-velo/

## Lancer le site

```bash
npm install
npm run dev      # http://127.0.0.1:5173
npm run build    # version publiée, dans dist/
npm run preview  # la même, sur http://127.0.0.1:4173
```

React 19, Vite 7, Tailwind CSS 4 et Leaflet. Aucune clé, aucun serveur à nous.

## D'où viennent les données

| Quoi | Source | Mise à jour |
| --- | --- | --- |
| Palmarès embarqué, anonyme | `npm run data` (classeur du club, non versionné) ou `npm run publier -- --base <sauvegarde du panneau>` | à la main |
| Palmarès du jour, et noms des personnes d'accord | module WordPress du club (`fdf/v1/public`) | en direct, dans les cinq minutes |

## Le module WordPress

`wordpress/fleches-consentements.php` se colle dans l'extension Code Snippets du site du club (type PHP, « Exécuter partout »). Il ajoute :

- `[fdf_panneau]` : palmarès à jour, consentements, sauvegarde et journal, pour les comptes autorisés ;
- `[fdf_consentement]` : la page où chacun accepte ou refuse que son nom soit affiché, avec son lien personnel.

Les trois fichiers à la racine de `wordpress/` sont fabriqués depuis `wordpress/src/` :

```bash
npm run wp:construire   # refait les fichiers
npm run wp              # WordPress local avec le module : http://127.0.0.1:9400/panneau/
npm run test:wp         # essais complets, sur une base jetable
```

## Données personnelles et sécurité

Ce dépôt est public. Tout ce qu'on y envoie y reste.

- Les noms, e-mails et le classeur vivent dans `prive/`, ignoré par git et jamais servi par le serveur de développement. `git push` refuse de partir si un nom de fléchard ou un fichier privé s'est glissé dans le lot (`.githooks/pre-push`, activé par `npm install`).
- Chaque fléchard est publié sous un code tiré au hasard, avec son club si au moins trois personnes sous code le partagent. Son nom n'apparaît que s'il l'a accepté, et n'est jamais écrit dans ce dépôt.
- La page construite n'accepte que ses propres scripts et n'appelle que le site du club et OpenStreetMap (règle dans `vite.config.js`). Pour ajouter une source, il faut l'y inscrire.
- Les réponses reçues du site du club sont vérifiées avant affichage, et son HTML n'est jamais inséré tel quel.
- Le module WordPress exige un compte et un jeton pour toute lecture ou écriture privée. Le lien d'un fléchard est à usage personnel : il est lié à son adresse, stocké sous forme d'empreinte, et se désactive après cinq adresses fausses.
- Pour limiter le panneau à quelques comptes, remplir `FDF_COMPTES` au début du module.

Une faille, ou un nom qui ne devrait pas être là : fleches-et-relais-de-france@audax-club-parisien.com
