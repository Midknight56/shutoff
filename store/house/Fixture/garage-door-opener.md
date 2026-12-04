---
type: Fixture
critical: false
heater: false
kind: appliance
name: garage-door-opener
needs:
  - power
IN:
  - "[[Room/garage]]"
POWER_FROM:
  - "[[Breaker/garage-door-circuit]]"
---
