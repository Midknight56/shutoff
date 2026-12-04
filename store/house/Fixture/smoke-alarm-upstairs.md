---
type: Fixture
critical: true
heater: false
kind: alarm
name: smoke-alarm-upstairs
needs:
  - power
IN:
  - "[[Room/bedroom-two]]"
POWER_FROM:
  - "[[Breaker/smoke-alarms]]"
---
