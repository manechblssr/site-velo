"""Prépare les polices des pages WordPress (panneau et consentement).

    python scripts/polices-wp.py

Anton et Jost réduites aux caractères du français, écrites en base64 dans
wordpress/src/polices.css : les pages privées n'appellent ainsi aucun autre
site. À relancer seulement si les polices changent. Demande fonttools et brotli.
"""
import base64, io, pathlib
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

racine = pathlib.Path(__file__).resolve().parent.parent
modules = racine / 'node_modules'
TEXTE = ''.join(map(chr, range(0x20, 0x7F))) + 'àâäçéèêëîïôöùûüÿœæÀÂÄÇÉÈÊËÎÏÔÖÙÛÜŸŒÆ«»’‘“”–—…°№€×\u00a0\u202f'


def reduire(chemin, axe=None):
    police = TTFont(modules / chemin)
    if axe:
        # l'instance est relue depuis la mémoire : sans cela le sous-ensemble échoue
        police = instancer.instantiateVariableFont(police, axe)
        police.flavor = None
        memoire = io.BytesIO()
        police.save(memoire)
        memoire.seek(0)
        police = TTFont(memoire)
    opt = subset.Options(flavor='woff2', layout_features=['kern', 'liga', 'tnum', 'ccmp', 'locl', 'mark'])
    s = subset.Subsetter(opt)
    s.populate(text=TEXTE)
    s.subset(police)
    police.flavor = 'woff2'
    sortie = io.BytesIO()
    police.save(sortie)
    return base64.b64encode(sortie.getvalue()).decode()


regles = []
for nom, graisse, chemin, axe in [
    ('ACP Titre', '400', '@fontsource/anton/files/anton-latin-400-normal.woff2', None),
    ('ACP Texte', '400 600', '@fontsource-variable/jost/files/jost-latin-wght-normal.woff2', {'wght': (400, 600)}),
]:
    b64 = reduire(chemin, axe)
    print(nom, len(b64) // 1024, 'Ko')
    regles.append(f"@font-face{{font-family:'{nom}';font-weight:{graisse};font-display:swap;src:url(data:font/woff2;base64,{b64}) format('woff2')}}")
(racine / 'wordpress' / 'src' / 'polices.css').write_text('\n'.join(regles) + '\n', encoding='utf8')
