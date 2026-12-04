---
type: Fixture
critical: false
heater: false
kind: sink
name: utility-sink
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/hot-main-out]]"
IN:
  - "[[Room/utility-room]]"
WATER_FROM:
  - "[[Valve/water-main]]"
---
