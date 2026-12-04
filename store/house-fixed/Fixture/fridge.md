---
type: Fixture
critical: true
heater: false
kind: appliance
name: fridge
needs:
  - power
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/fridge-circuit]]"
---
