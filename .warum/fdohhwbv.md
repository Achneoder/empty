---
id: fdohhwbv
status: confirmed
confirmed: 2027-01-02
anchors:
  - path: src/world.js
    lines: 45-52
    fingerprint: 01d78b7602b44e22
    commit: e6668d64b0bfaff2ad0df1fda0648450c670ad07
---

Jeder Tag baut auf dem Ende des Vortags auf, statt die Welt mit allen Dingen neu zu rechnen. Nur so kann ein neues Ding frühere Tage nicht verändern. Die Kopie beim Herausgeben ist nötig, weil die Welt danach live weiterläuft und sonst ihre eigene Vergangenheit überschreiben würde.
