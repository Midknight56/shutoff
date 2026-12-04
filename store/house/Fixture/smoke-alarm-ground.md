---
type: Fixture
critical: true
heater: false
kind: alarm
name: smoke-alarm-ground
needs:
  - power
IN:
  - "[[Room/entry]]"
POWER_FROM:
  - "[[Breaker/smoke-alarms]]"
---
