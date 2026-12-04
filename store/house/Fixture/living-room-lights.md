---
type: Fixture
critical: false
heater: false
kind: lights
name: living-room-lights
needs:
  - power
IN:
  - "[[Room/living-room]]"
POWER_FROM:
  - "[[Breaker/living-room-circuit]]"
---
