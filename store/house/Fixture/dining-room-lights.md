---
type: Fixture
critical: false
heater: false
kind: lights
name: dining-room-lights
needs:
  - power
IN:
  - "[[Room/dining-room]]"
POWER_FROM:
  - "[[Breaker/dining-room-circuit]]"
---
