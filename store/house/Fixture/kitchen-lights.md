---
type: Fixture
critical: false
heater: false
kind: lights
name: kitchen-lights
needs:
  - power
IN:
  - "[[Room/kitchen]]"
POWER_FROM:
  - "[[Breaker/dining-room-circuit]]"
---
