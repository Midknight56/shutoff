---
type: Fixture
critical: false
kind: sink
name: main-bath-sink
HOT_FROM:
  - "[[Valve/main-bath-hot-stop]]"
IN:
  - "[[Room/main-bath]]"
WATER_FROM:
  - "[[Valve/upstairs-cold-branch]]"
---
