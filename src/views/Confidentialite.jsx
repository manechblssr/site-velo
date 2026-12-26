import { pick } from '../lib/i18n.js'

export default function Confidentialite({ lang }) {
  const L = pick(lang)
  return (
    <div className="wrap page page--seule">
      <article className="page__corps">
        <h1>{L('Données personnelles', 'Privacy')}</h1>
        <div className="contenu">
          <p>
            {L(
              'Le palmarès des Flèches de France affiche chaque fléchard sous un code, par exemple KR-482. Le code est tiré au hasard : il ne contient ni initiales ni numéro de licence.',
              'The Flèches de France records list each rider under a code such as KR-482. The code is drawn at random and contains neither initials nor licence number.',
            )}
          </p>
          <h2>{L('Ce que tout le monde peut voir', 'What anyone can see')}</h2>
          <p>
            {L(
              'Pour un fléchard sous code : homme ou femme, et la liste de ses Flèches avec leur formule et leur saison. Le club de sa dernière Flèche aussi, si au moins trois fléchards sous code le partagent : à un ou deux, on les reconnaîtrait. Son nom, son département, les dates exactes et les numéros d’homologation ne sont pas publiés. D’un club de moins de trois fléchards, on ne publie que le nom et le nombre de fléchards.',
              'For a rider under a code: man or woman, and the list of their Flèches with formula and season. Also the club of their latest Flèche, if at least three riders under a code share it: with one or two, they could be recognised. Their name, département, exact dates and validation numbers are not published. For a club with fewer than three riders, only its name and number of riders are published.',
            )}
          </p>
          <h2>{L('Faire apparaître son nom, ou le retirer', 'Showing your name, or removing it')}</h2>
          <p>
            {L(
              'Si le fléchard l’accepte, son nom remplace le code, avec son club, son département et son pays, quelle que soit la taille du club. Sinon, rien ne change. Il peut changer d’avis quand il veut : son nom disparaît et un nouveau code est tiré. Pour demander votre code, donner votre accord ou le retirer, écrivez à',
              'If the rider agrees, their name replaces the code, along with their club, département and country, whatever the size of the club. Otherwise nothing changes. They can change their mind at any time: the name disappears and a new code is drawn. To ask for your code, give or withdraw your consent, write to',
            )}{' '}
            <a href="mailto:fleches-et-relais-de-france@audax-club-parisien.com">fleches-et-relais-de-france@audax-club-parisien.com</a>.
          </p>
          <p>
            {L(
              'Vous pouvez aussi demander à être retiré complètement du palmarès, même sous code. En cas de désaccord avec notre réponse, la CNIL reçoit les plaintes sur cnil.fr.',
              'You can also ask to be removed from the records altogether, even under a code. If you disagree with our answer, the French data protection authority takes complaints at cnil.fr.',
            )}
          </p>
          <p>
            {L(
              'Les noms acceptés viennent en direct du site du club et ne sont pas recopiés dans ces pages : un accord retiré prend effet en quelques minutes. Nous ne pouvons pas effacer une copie qu’un visiteur aurait gardée entre-temps.',
              'Names shown with consent come live from the club’s website and are not copied into these pages, so withdrawing takes effect within minutes. We cannot erase a copy a visitor may have kept in the meantime.',
            )}
          </p>
          <h2>{L('Votre visite', 'Your visit')}</h2>
          <p>
            {L(
              'Ce site ne pose pas de cookie et ne mesure pas l’audience. Il retient seulement la langue choisie, dans votre navigateur. GitHub, qui héberge ces pages, et le site du club, qui fournit le palmarès à jour, reçoivent votre adresse IP. OpenStreetMap la reçoit aussi si vous ouvrez la carte interactive. Aucun autre site n’est appelé.',
              'This site sets no cookies and does not track visits. It only remembers your language, in your own browser. GitHub, which hosts these pages, and the club’s website, which supplies the latest records, receive your IP address. OpenStreetMap also receives it if you open the interactive map. No other site is contacted.',
            )}
          </p>
        </div>
      </article>
    </div>
  )
}
