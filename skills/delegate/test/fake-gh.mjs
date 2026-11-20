export function fakeGh(pullRequests, merge) {
  const calls = [];
  const byNumber = new Map(pullRequests.map((pr) => [pr.number, pr]));

  function gh(args) {
    calls.push([...args]);
    const [subject, command, number] = args;
    if (subject !== 'pr') throw new Error(`Unexpected gh call: ${args.join(' ')}`);

    if (command === 'list') {
      const stateOption = args.indexOf('--state');
      const state = stateOption < 0 ? 'OPEN' : args[stateOption + 1].toUpperCase();
      return JSON.stringify(pullRequests.filter((pr) => state === 'ALL' || pr.state === state));
    }

    const pr = byNumber.get(Number(number));
    if (!pr) throw new Error(`Unexpected gh call: ${args.join(' ')}`);
    if (command === 'view') return JSON.stringify(pr);
    if (command === 'merge') {
      if (pr.state !== 'OPEN') throw new Error(`PR #${number} is already ${pr.state}`);
      Object.assign(pr, merge(pr));
      return '';
    }
    throw new Error(`Unexpected gh call: ${args.join(' ')}`);
  }

  return {
    gh,
    calls,
    mergeCalls: () => calls.filter(([subject, command]) => subject === 'pr' && command === 'merge'),
  };
}
