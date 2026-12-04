---
type: Fixture
critical: true
heater: false
kind: alarm
name: smoke-alarm-basement
needs:
  - power
IN:
  - "[[Room/utility-room]]"
POWER_FROM:
  - "[[Breaker/smoke-alarms]]"
---
