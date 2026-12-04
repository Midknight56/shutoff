---
type: Fixture
critical: false
heater: false
kind: shower
name: main-bath-shower
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/hot-main-out]]"
IN:
  - "[[Room/main-bath]]"
WATER_FROM:
  - "[[Valve/upstairs-cold-branch]]"
---
