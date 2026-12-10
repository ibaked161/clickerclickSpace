# Pixel Slay – Arcade Clicker

Tippe dich durch Wellen süßer Pixel-Monster, sammle Gold und werde mit jedem Upgrade stärker.

## ▶ Spielen

**[ibaked161.github.io/clickerclickSpace](https://ibaked161.github.io/clickerclickSpace/)**

Läuft komplett im Browser, auch offline und am Handy. Du kannst auch einfach `index.html` herunterladen und öffnen. Der Spielstand wird automatisch im Browser gespeichert und lässt sich unter ⚙ Einstellungen als Code exportieren und importieren.

## Features

- **Kampf:** Tippen, kritische Treffer, Combos, Elite-Gegner und Bosse mit Zeitlimit und Angriffen, die du durch schnelles Tippen unterbrichst
- **4 Welten:** Smaragd-Dschungel, Frostgipfel, Glutwüste und Leere-Nebel mit eigenen Gegnern
- **Ausrüstung:** 11 Waffen mit verschiedenen Schussmustern, 8 Rüstungen, die das Aussehen des Helden ändern, und 4 Pets
- **Fortschritt:** Upgrades, Auto-Klinge, Offline-Gold, Erfolge und Prestige mit Sternenkernen
- **Täglich:** Tagesgeschenke, Quests, Glücksrad und Beutetruhen
- **Skins** für Held, Waffe und Pet

## Projektaufbau

| Pfad | Inhalt |
|---|---|
| `index.html` | Das fertige Spiel in einer Datei (wird gebaut, nicht direkt bearbeiten) |
| `src/game.js` | Spiellogik. Oben stehen alle Spieldaten: Waffen, Rüstungen, Pets, Gegner, Bosse und Welten |
| `src/style.css` | Aussehen und Animationen |
| `src/index.html` | HTML-Gerüst |
| `assets/images/` | Sprites als WebP |
| `assets/fonts/` | Pixel-Schriften (Press Start 2P, VT323) |
| `build.py` | Fügt alles zu `index.html` zusammen |

## Ändern & bauen

1. Dateien in `src/` oder `assets/` bearbeiten
2. `python3 build.py` ausführen
3. `index.html` im Browser öffnen

Einen neuen Gegner fügst du so hinzu: Bild als `assets/images/mon-<name>.webp` ablegen, in `MONSTERS` in `src/game.js` eintragen und die ID bei `monsters` einer Welt in `BIOMES` ergänzen.

## Schriften

Press Start 2P (CodeMan38) und VT323 (Peter Hull) stehen unter der SIL Open Font License.
