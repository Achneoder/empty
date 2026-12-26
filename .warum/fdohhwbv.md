---
id: fdohhwbv
status: confirmed
confirmed: 2026-12-26
anchors:
  - path: src/world.js
    lines: 37-43
    fingerprint: af4afb06c0e989f9
    commit: caeb64143d9754b2b504d3ba85619a01b70eeeec
---

Jeder Tag baut auf dem Ende des Vortags auf, statt die Welt mit allen Dingen neu zu rechnen. Nur so kann ein neues Ding frühere Tage nicht verändern. Die Kopie beim Herausgeben ist nötig, weil die Welt danach live weiterläuft und sonst ihre eigene Vergangenheit überschreiben würde.
