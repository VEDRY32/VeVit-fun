# Dotykové ovládání

Stav: navrženo (2026-12-28). Nahrazuje `touchButtons` a `TouchOverlay`.

## Co platí pro všechny hry

- Tlačítka nikdy neleží přes hru. Na výšku jsou pod ní, na šířku po stranách.
  Rozložení dělá `GamePage` a třídy `hra--dotyk…` v `app.css`, hra o něm neví.
- Hra jen popíše, co potřebuje, v `touchControls` (pevně, nebo podle režimu):
  směrový kříž (`dirs`), tlačítka (`action`, `label`, `icon`) nebo `slider`.
  Pozice ani velikosti neuvádí.
- `touchHints` jsou nápovědy pro prst („ťukni", „švihni"). `controlHints` se
  na dotyku neukazují, protože mluví o klávesách.
- Velikost tlačítek, prohození stran a vibrace si hráč mění v Nastavení.

## Co používat ve hře

- `createSwipe(prvek, cb, { repeat })`: švih se hlásí už během tahu a každý prst
  se sleduje zvlášť. Když hra bere i ťuknutí, má ho po švihu přeskočit
  (`swipe.swiped()`).
- `clickedButton`: prst smí tlačítko na plátně o kousek minout (`pointer.slop`).
- `isTouchDevice()`: jen pro texty a drobné odchylky, ne pro pravidla.
- Ovládání jde přes stejné akce jako klávesnice, takže záznamy her a ověřování
  výsledků zůstávají beze změny a `rulesVersion` se nemění.

## Co je potřeba zkusit na skutečném telefonu

Vibrace, celou obrazovku a zamčení na šířku (iPhone obojí v prohlížeči omezuje),
výřez displeje a plynulost.
