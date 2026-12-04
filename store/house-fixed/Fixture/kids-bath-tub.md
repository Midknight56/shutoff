---
type: Fixture
critical: false
heater: false
kind: tub
name: kids-bath-tub
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/hot-main-out]]"
IN:
  - "[[Room/kids-bath]]"
WATER_FROM:
  - "[[Valve/upstairs-cold-branch]]"
---
