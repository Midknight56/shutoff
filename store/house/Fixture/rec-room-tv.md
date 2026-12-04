---
type: Fixture
critical: false
heater: false
kind: appliance
name: rec-room-tv
needs:
  - power
IN:
  - "[[Room/rec-room]]"
POWER_FROM:
  - "[[Breaker/living-room-circuit]]"
---
