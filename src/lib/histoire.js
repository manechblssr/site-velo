/* Les Flèches de France avant 1997, année où le palmarès a été informatisé.
   Aucune liste nominative de cette époque n'est en ligne : elles sont dans les
   fichiers papier du club. Ce qui suit vient des publications du club. */

/* Flèches homologuées par an, lues sur le graphique de la brochure 2008 du club
   (« Participation aux Flèches de France entre 1975 et 2008 »). Contrôlée sur
   les années connues, la lecture tombe à 4 près. */
export const AVANT_1997 = {
  1975: 360, 1976: 614, 1977: 962, 1978: 1194, 1979: 1045, 1980: 1654, 1981: 1903,
  1982: 2019, 1983: 2019, 1984: 1770, 1985: 1615, 1986: 1654, 1987: 1399, 1988: 1543,
  1989: 1665, 1990: 1487, 1991: 1266, 1992: 1301, 1993: 1211, 1994: 1101, 1995: 979, 1996: 941,
}

/* Les numéros d'homologation se suivent depuis 1954 pour chaque destination.
   Le premier numéro de 1997, moins un, donne le total d'avant. Clés : ville. */
export const TOTAL_AVANT_1997 = {
  LUCHON: 936, PERPIGNAN: 1085, LILLE: 1814, CALAIS: 1759, NICE: 1191, MONTBELIARD: 1133,
  NANTES: 1584, DIEPPE: 6170, 'LA ROCHELLE': 1477, HENDAYE: 1002, CHARLEVILLE: 2126,
  'MONT ST MICHEL': 2181, 'LE HAVRE': 2853, BORDEAUX: 1232, BRIANCON: 1018, MARSEILLE: 1002,
  BREST: 1021, BELLEGARDE: 1060, STRASBOURG: 1273, CHERBOURG: 1502,
}
export const HOMOLOGUEES_AVANT_1997 = Object.values(TOTAL_AVANT_1997).reduce((s, n) => s + n, 0)

export const SOURCES = {
  2008: 'https://www.audax-club-parisien.com/download/Fleches_de_France_2008.pdf',
  2009: 'https://www.audax-club-parisien.com/download/Fleches_de_France_2009.pdf',
  2013: 'https://www.audax-club-parisien.com/download/Resultats2013_0205.pdf',
  2024: 'https://audax-club-parisien.com/wp-content/uploads/2025/02/Brochure-Resultats-Organisation-2024.pdf',
  rusa: 'https://rusa.org/newsletter/10-04-15.html',
  bodiguel: 'http://www.cyclorandonneursbezannes.fr/medias/files/j-bodiguel-anecdotes-souvenirs-additifs.pdf',
}

/* [année, texte français, texte anglais, sources] */
export const DATES = [
  ['1953', 'Robert Lepertel, du Vélo Club Courbevoie Asnières, propose des randonnées permanentes de Paris aux frontières et aux côtes. Gilbert Dauvergne trace les 20 parcours et écrit le règlement.', 'Robert Lepertel, of Vélo Club Courbevoie Asnières, suggests permanent rides from Paris to the borders and coasts. Gilbert Dauvergne draws the 20 routes and writes the rules.', ['2024', 'rusa']],
  ['20 février 1954', 'Gilbert Dauvergne roule la première Flèche, Paris–Le Havre.', 'Gilbert Dauvergne rides the first Flèche, Paris–Le Havre.', ['2013']],
  ['1956', 'Le Tour de Corse est créé pour compléter les Flèches. Geneviève et Roger Rouy bouclent les 20 Flèches en deux ans.', 'The Tour de Corse is created to complement the Flèches. Geneviève and Roger Rouy complete all 20 Flèches in two years.', ['2024', 'rusa']],
  ['Juillet 1957', 'Un cycliste rémois relie Lille à Paris et raconte sa Flèche dans ses souvenirs. C’est le plus ancien récit que nous ayons trouvé.', 'A rider from Reims covers Lille to Paris and describes his Flèche in his memoirs. It is the oldest account we have found.', ['bodiguel']],
  ['1963', 'Le Vélo Club Courbevoie Asnières rejoint l’Audax Club Parisien, qui reprend les Flèches. Lucien Détée et Jacques Puzenat s’en occupent.', 'Vélo Club Courbevoie Asnières merges into Audax Club Parisien, which takes over the Flèches. Lucien Détée and Jacques Puzenat run them.', ['2024']],
  ['1978', 'Suzette et Robert Grison prennent la suite avec Marie-Thérèse et Roger Martin, sur fichiers papier. Roger Baumann crée les Relais de France, qui relient entre elles les villes d’arrivée.', 'Suzette and Robert Grison take over with Marie-Thérèse and Roger Martin, using card files. Roger Baumann creates the Relais de France, linking the finish towns together.', ['2024']],
  ['1982 et 1983', 'Les deux plus grosses années : 2 019 Flèches chacune, d’après le graphique du club. Le texte de ses brochures donne 2 021 en 1980.', 'The two busiest years: 2,019 Flèches each, according to the club’s chart. The text of its brochures gives 2,021 in 1980.', ['2008', '2024']],
  ['1986', 'Une 21e Flèche, Viroflay–Autrans, s’ajoute hors du cycle. Elle est proposée jusqu’en 2018.', 'A 21st Flèche, Viroflay–Autrans, is added outside the cycle. It is offered until 2018.', ['2009']],
  ['1996', 'Jean-Pierre Pendu reprend les Flèches et informatise le palmarès. Les listes complètes commencent donc en 1997.', 'Jean-Pierre Pendu takes over and computerises the records. Complete lists therefore start in 1997.', ['2024']],
  ['2013', 'Un seul parcours par destination, commun à toutes les formules. L’ACP reprend aussi les Relais de France.', 'One route per destination, shared by all formulas. ACP also takes over the Relais de France.', ['2013', '2024']],
  ['2024', 'Les Flèches ont 70 ans.', 'The Flèches turn 70.', ['2024']],
]
