---
type: Fixture
critical: false
heater: false
kind: sink
name: main-bath-sink
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/main-bath-hot-stop]]"
IN:
  - "[[Room/main-bath]]"
WATER_FROM:
  - "[[Valve/upstairs-cold-branch]]"
---
