# Pixel Slay – Arcade Clicker

Tippe dich durch Wellen süßer Pixel-Monster, sammle Gold und werde mit jedem Upgrade stärker.

## ▶ Spielen

**[ibaked161.github.io/clickerclickSpace](https://ibaked161.github.io/clickerclickSpace/)**

Läuft komplett im Browser und am Handy. Du kannst auch einfach `index.html` herunterladen und öffnen.

### Spielstand

- Wird automatisch auf deinem Gerät gespeichert (alle paar Sekunden und beim Schließen)
- **Tipp fürs iPhone:** Öffne den Link in Safari und füge ihn über Teilen → „Zum Home-Bildschirm“ hinzu. Dann startet das Spiel wie eine App, und der Spielstand wird nicht automatisch gelöscht.
- Unter ⚙ Einstellungen kannst du ein **Backup als Datei** speichern und laden oder den Spielstand per Code auf ein anderes Gerät übertragen

## Features

- **Kampf:** Tippen, kritische Treffer, Combos, Elite-Gegner und 8 Bosse mit Zeitlimit und Angriffen, die du durch schnelles Tippen unterbrichst
- **6 Welten:** Smaragd-Dschungel, Frostgipfel, Glutwüste, Leere-Nebel, Schrottwerk und Wüstenruinen mit eigenen Hintergründen, über 120 Gegnern und 33 Bossen
- **Ausrüstung:** 61 Waffen mit Schussmustern und Effekten (Schaden, Krit-Chance, Krit-Schaden, Gold), 100 Rüstungen, die das Aussehen des Helden ändern, und 29 Pets mit eigenen Effekten (bis zu 2 gleichzeitig)
- **Fortschritt:** Upgrades, Auto-Klinge, Offline-Gold, Erfolge und Prestige mit Sternenkernen
- **Täglich:** Tagesgeschenke, Quests, Glücksrad und Beutetruhen
- **Sterne:** Doppelte aus Truhen, von Bossen und Monstern werten Waffen, Rüstungen und Pets auf (bis ★5, je Stern +25 % auf alle Werte)
- **Online-Rangliste** (Supabase): Spielername wählen, höchste Stufe, Schaden/s und Sternenkerne werden gemeldet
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
| `manifest.webmanifest`, `icon-*.png` | App-Symbol und Einstellungen für den Home-Bildschirm |
| `supabase/rangliste.sql` | Datenbank-Einrichtung der Online-Rangliste (einmal im Supabase SQL Editor ausführen) |
| `build.py` | Fügt alles zu `index.html` zusammen |

## Ändern & bauen

1. Dateien in `src/` oder `assets/` bearbeiten
2. `python3 build.py` ausführen
3. `index.html` im Browser öffnen

Einen neuen Gegner fügst du so hinzu: Bild als `assets/images/mon-<name>.webp` ablegen, in `MONSTERS` in `src/game.js` eintragen und die ID bei `monsters` einer Welt in `BIOMES` ergänzen.

## Schriften

Press Start 2P (CodeMan38) und VT323 (Peter Hull) stehen unter der SIL Open Font License.
