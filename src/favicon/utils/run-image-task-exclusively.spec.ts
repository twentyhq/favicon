import { IMAGE_TASK_TIMEOUT_IN_MS } from '../favicon.constants';
import { runImageTaskExclusively } from './run-image-task-exclusively';

describe('runImageTaskExclusively', () => {
  afterEach(() => jest.useRealTimers());

  it('runs one task at a time and continues after a failure', async () => {
    let runningTasks = 0;
    let maxRunningTasks = 0;

    const runTask = (index: number) =>
      runImageTaskExclusively(async () => {
        runningTasks++;
        maxRunningTasks = Math.max(maxRunningTasks, runningTasks);
        await new Promise((resolve) => setTimeout(resolve, 5));
        runningTasks--;

        if (index === 1) {
          throw new Error('broken image');
        }

        return index;
      });

    const results = await Promise.allSettled([0, 1, 2].map(runTask));

    expect(maxRunningTasks).toBe(1);
    expect(results.map(({ status }) => status)).toEqual([
      'fulfilled',
      'rejected',
      'fulfilled',
    ]);
  });

  it('does not let a stuck task block the next one', async () => {
    jest.useFakeTimers();

    const stuckTask = runImageTaskExclusively(() => new Promise(() => {}));
    const nextTask = runImageTaskExclusively(async () => 'next');
    const stuckExpectation = expect(stuckTask).rejects.toThrow('too long');

    await jest.advanceTimersByTimeAsync(IMAGE_TASK_TIMEOUT_IN_MS);

    await stuckExpectation;
    await expect(nextTask).resolves.toBe('next');
  });
});
