# Expenses Tracker pour Mac

App native SwiftUI, locale et hors ligne. Aucune dépendance : SwiftUI, Swift Charts et le SQLite de macOS.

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
