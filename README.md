# Empty

Eine kleine Welt im Browser, die leer beginnt. Jeden Tag kommt genau ein Ding dazu, und alles Neue muss zu dem passen, was schon da ist. Die Dinge folgen Regeln und reagieren aufeinander. Was daraus wird, steht nirgends.

## Anschauen

```
npm start
```

Die Welt ist ein Ring. Mit Finger, Maus, Touchpad oder Pfeiltasten lässt sie sich endlos zur Seite schieben.

Dann http://localhost:8000 öffnen. Es braucht nur Node, keine Installation.

Der Regler wählt den Tag der Welt, also welche Dinge es schon gibt. Von dort läuft sie live weiter. Die Vergangenheit ist bei jedem Besuch dieselbe, die Zukunft jedes Mal eine andere.

## Ein Ding dazugeben

Ein Ding ist eine Datei in `src/things/`, die ans Ende der Liste in `src/things/index.js` kommt.

| Feld | Bedeutung |
| --- | --- |
| `id`, `day`, `date`, `name`, `story` | Wer es ist und seit wann es da ist |
| `begin(state, chance)` | Einmal, wenn es in die Welt kommt |
| `step(state, chance)` | Seine Regeln, 30-mal pro Sekunde |
| `draw(ctx, view, state)` | Wie es aussieht |
| `drawBehind`, `drawOver` | Nur wenn nötig: was hinter oder über allen anderen Dingen liegt |
| `genes` | Nur bei Lebewesen: was vererbt wird |

Dabei gilt:

- Dinge begegnen sich über den gemeinsamen Zustand `state`, zum Beispiel über `state.ground.height`.
- `state` enthält nur Daten, keine Funktionen, damit man zurückspulen kann.
- Zufall kommt nur aus `chance`, nie aus `Math.random`. Funktionen wie `Math.sin` rechnen nicht in jedem Browser gleich und gehören deshalb nicht in die Regeln.
- Wer die Regeln eines alten Dings ändert, ändert auch die Vergangenheit. Der Test `past` schlägt dann fehl.
- Damit die Seite schnell lädt, liegt jeder vierte Tag fertig gerechnet in `src/past/`. Kommt ein neuer vierter Tag dazu, schreibt `npm run past` ihn.

## Entwicklung und Lernen

`src/life.js` ist die Grundlage für Lebewesen. Kinder erben die Gene ihrer Eltern mit kleinen Abweichungen. Es gibt keine Bewertung, wer besser ist: Wer genug Energie findet, bekommt Nachwuchs, wer keine mehr hat, stirbt. Jedes Wesen hat außerdem ein eigenes `experience` für das, was es selbst lernt. Das wird nicht vererbt.

Das erste Lebewesen ist das Gras (Tag 3). Es vererbt, wie feucht es den Boden mag, wie hoch es wächst und wie weit es seine Samen wirft. Es kann auch aussterben. Die ersten Tiere sind die Hasen (Tag 4). Sie erben, wie weit sie sehen, wie schnell sie sind und wie stark sie aus Erfahrung lernen. In `experience.places` merkt sich jeder selbst, wo es Futter gab. Bäume (Tag 6) erben, wie hoch und wie breit sie werden und wie feucht sie es mögen. Ihre Samen ruhen im Boden, bis eine Stelle passt. Glühwürmchen (Tag 7) erben ihren Takt, ihre Helligkeit und wie stark sie auf andere achten. In `experience.tempo` steht der Takt, den sie von ihren Nachbarn gelernt haben. Füchse (Tag 8) erben, wie weit sie sehen, wie schnell sie rennen und wie leise sie schleichen. In `experience.leap` steht, aus welcher Entfernung sie losrennen, in `experience.places`, wo es Hasen gab. Vögel (Tag 9) erben, wie schnell sie fliegen, wie sehr sie den Schwarm suchen und wie früh sie fliehen. In `experience.trees` merken sie sich, welcher Baum sich lohnt, und lernen das auch voneinander.

```
npm test
```

## Warum es so ist

Manche Zeilen sehen seltsam aus und haben trotzdem einen Grund. Diese Gründe stehen in `.warum/` und gehören zu [warum](https://github.com/Achneoder/warum):

```
warum src/world.js:50      # Warum ist diese Zeile hier?
warum list                 # Alle festgehaltenen Gründe
warum check                # Rührt meine Änderung an etwas mit Grund? (vor dem Commit)
warum check origin/main    # Dasselbe für alle Commits seit main
```

Vor jedem neuen Ding läuft `warum check`. Meldet es etwas, gilt der Grund entweder weiter (`warum keep <id>`), oder er wird in derselben Änderung gelöscht.
