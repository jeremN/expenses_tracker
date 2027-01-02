# Expenses Tracker pour Mac

App native SwiftUI, locale. Elle ne se connecte à internet que pour la Gazette, et seulement si on lui donne une clé. Aucune dépendance : SwiftUI, Swift Charts et le SQLite de macOS.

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

Ses clés se saisissent dans la page Gazette et restent dans le trousseau du Mac. Après une réinstallation, macOS peut
demander d'autoriser à nouveau l'accès au trousseau.

- Twelve Data, pour les cours : l'offre gratuite couvre les actions américaines, [les places européennes demandent
  l'offre Grow ou plus](https://twelvedata.com/exchanges).
- API Claude, facultative, pour écrire les articles.
