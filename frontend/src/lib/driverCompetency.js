function getEffectiveStatus(test) {
  return test?.effective_status || test?.status || "not_scheduled"
}

export function getPendingCompetencyStage(competency) {
  const tests = competency?.latest_tests || []
  const passedTest = tests.find((test) => getEffectiveStatus(test) === "passed") || null
  const scheduledTests = tests
    .filter((test) => getEffectiveStatus(test) === "scheduled")
    .sort((left, right) => {
      const leftTime = Date.parse(left?.scheduled_at || "") || Number.MAX_SAFE_INTEGER
      const rightTime = Date.parse(right?.scheduled_at || "") || Number.MAX_SAFE_INTEGER
      return leftTime - rightTime
    })

  return {
    passedTest,
    scheduledTest: scheduledTests[0] || null,
  }
}
