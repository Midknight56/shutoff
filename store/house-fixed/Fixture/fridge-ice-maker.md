---
type: Fixture
critical: false
heater: false
kind: appliance
name: fridge-ice-maker
needs:
  - cold
IN:
  - "[[Room/kitchen]]"
WATER_FROM:
  - "[[Valve/kitchen-cold-stop]]"
---
