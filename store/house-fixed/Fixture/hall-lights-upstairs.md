---
type: Fixture
critical: false
heater: false
kind: lights
name: hall-lights-upstairs
needs:
  - power
IN:
  - "[[Room/bedroom-two]]"
POWER_FROM:
  - "[[Breaker/bedroom-two-circuit]]"
---
