---
type: Fixture
critical: false
heater: false
kind: lights
name: garage-lights
needs:
  - power
IN:
  - "[[Room/garage]]"
POWER_FROM:
  - "[[Breaker/garage-door-circuit]]"
---
