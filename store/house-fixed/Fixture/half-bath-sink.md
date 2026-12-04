---
type: Fixture
critical: false
heater: false
kind: sink
name: half-bath-sink
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/hot-main-out]]"
IN:
  - "[[Room/half-bath]]"
WATER_FROM:
  - "[[Valve/water-main]]"
---
