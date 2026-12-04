---
type: Fixture
critical: false
heater: false
kind: lights
name: rec-room-lights
needs:
  - power
IN:
  - "[[Room/rec-room]]"
POWER_FROM:
  - "[[Breaker/living-room-circuit]]"
---
