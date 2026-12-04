---
type: Fixture
critical: false
heater: false
kind: tap
name: kitchen-tap
needs:
  - cold
  - hot
HOT_FROM:
  - "[[Valve/kitchen-hot-stop]]"
IN:
  - "[[Room/kitchen]]"
WATER_FROM:
  - "[[Valve/kitchen-cold-stop]]"
---
