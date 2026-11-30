export type CircuitIssueReport = {
  ok: boolean;
  errors: string[];
};

type SequentialRepairOptions<Value, Report extends CircuitIssueReport> = {
  initialValue: Value;
  validate: (value: Value) => Report | Promise<Report>;
  repair: (
    value: Value,
    activeIssue: string,
    currentErrors: string[],
    attempt: number,
  ) => Value | null | Promise<Value | null>;
  maxSteps?: number;
  maxAttemptsPerIssue?: number;
};

export async function repairCircuitIssuesOneAtATime<
  Value,
  Report extends CircuitIssueReport,
>({
  initialValue,
  validate,
  repair,
  maxSteps = 12,
  maxAttemptsPerIssue = 3,
}: SequentialRepairOptions<Value, Report>): Promise<{
  value: Value;
  report: Report;
  resolvedIssues: string[];
  steps: number;
}> {
  let value = initialValue;
  let report = await validate(value);
  const resolvedIssues: string[] = [];
  const attemptsByIssue = new Map<string, number>();
  let steps = 0;

  while (report.errors.length > 0 && steps < maxSteps) {
    const activeIssue = report.errors[0];
    const attempt = (attemptsByIssue.get(activeIssue) ?? 0) + 1;
    if (attempt > maxAttemptsPerIssue) {
      break;
    }
    attemptsByIssue.set(activeIssue, attempt);
    steps += 1;

    const nextValue = await repair(
      value,
      activeIssue,
      [...report.errors],
      attempt,
    );
    if (nextValue === null) {
      break;
    }

    const nextReport = await validate(nextValue);
    if (
      !nextReport.errors.includes(activeIssue) &&
      !resolvedIssues.includes(activeIssue)
    ) {
      resolvedIssues.push(activeIssue);
    }
    value = nextValue;
    report = nextReport;
  }

  return { value, report, resolvedIssues, steps };
}
