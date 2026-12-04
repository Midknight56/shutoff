---
type: Fixture
critical: false
heater: false
kind: appliance
name: dishwasher
needs:
  - hot
  - power
HOT_FROM:
  - "[[Valve/kitchen-hot-stop]]"
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/dishwasher-circuit]]"
---
