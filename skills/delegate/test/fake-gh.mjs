// Default PR author is an allowed one so older fixtures keep working.
const withAuthor = (pr) => ({ author: { login: 'example-owner' }, ...pr });

export function fakeGh(pullRequests, merge, checkRuns = () => []) {
  const calls = [];

  function gh(args) {
    calls.push([...args]);
    const [subject, command, number] = args;
    if (subject === 'api') {
      const match = /^repos\/[^/]+\/[^/]+\/commits\/([0-9a-f]{40})\/check-runs(?:\?.*)?$/.exec(String(command));
      if (!match) throw new Error(`Unexpected gh call: ${args.join(' ')}`);
      const runs = checkRuns(match[1]);
      return JSON.stringify({ total_count: runs.length, check_runs: runs });
    }
    if (subject !== 'pr') throw new Error(`Unexpected gh call: ${args.join(' ')}`);

    if (command === 'list') {
      const stateOption = args.indexOf('--state');
      const state = stateOption < 0 ? 'OPEN' : args[stateOption + 1].toUpperCase();
      return JSON.stringify(pullRequests.filter((pr) => state === 'ALL' || pr.state === state).map(withAuthor));
    }

    const pr = pullRequests.find((item) => item.number === Number(number));
    if (!pr) throw new Error(`Unexpected gh call: ${args.join(' ')}`);
    if (command === 'view') return JSON.stringify(withAuthor(pr));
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
