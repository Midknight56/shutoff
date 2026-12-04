---
type: Fixture
critical: false
heater: false
kind: sink
name: kids-bath-sink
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
