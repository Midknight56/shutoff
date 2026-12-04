---
type: Fixture
critical: false
heater: false
kind: outlets
name: rec-room-outlets
needs:
  - power
IN:
  - "[[Room/rec-room]]"
POWER_FROM:
  - "[[Breaker/living-room-circuit]]"
---
