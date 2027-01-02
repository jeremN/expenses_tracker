# Expenses Tracker pour Mac

App native SwiftUI, locale. Elle ne se connecte à internet que pour la Gazette, et seulement une fois celle-ci réglée. Aucune dépendance : SwiftUI, Swift Charts et le SQLite de macOS.

- `Sources/TrackerCore` : données et règles de calcul, sans interface. Mêmes tables que la version web.
- `Sources/ExpensesTracker` : l'interface.

## Installer

Il faut macOS 14 et Xcode, ou ses outils en ligne de commande (`xcode-select --install`).

```sh
cd apps/mac
scripts/build-app.sh --install
```

Pour développer : `swift run ExpensesTracker`, ou ouvrir `Package.swift` dans Xcode. Tests : `swift test` (Xcode requis).

## Données

Base et sauvegardes sont dans `~/Library/Application Support/Expenses Tracker`. Pour essayer l'app sans toucher
à ses données, lancer `TRACKER_DATA_DIR=/tmp/essai swift run ExpensesTracker`.

La page **Données** de la barre latérale explique comment reprendre les données de la version web.

## La Gazette

Elle se règle dans la page Gazette. Les clés restent dans le trousseau du Mac. Après une réinstallation, macOS peut
demander d'autoriser à nouveau l'accès au trousseau.

- Twelve Data, pour les cours : l'offre gratuite couvre les actions américaines, [les places européennes demandent
  l'offre Grow ou plus](https://twelvedata.com/exchanges).
- Pour écrire les articles, au choix :
  - l'abonnement Claude, par [Claude Code](https://code.claude.com/docs) installé et connecté sur ce Mac. L'app lance
    la commande `claude`, sans jamais voir le compte. L'usage [compte dans les limites de l'abonnement](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan).
    Cette voie vaut pour un usage personnel : pour distribuer l'app, il faudrait relire les
    [conditions de Claude Code](https://code.claude.com/docs/en/legal-and-compliance).
  - une clé de l'API Claude.
