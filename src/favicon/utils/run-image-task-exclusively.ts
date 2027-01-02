import { IMAGE_TASK_TIMEOUT_IN_MS } from '../favicon.constants';

let lastTask: Promise<unknown> = Promise.resolve();

// A decoded image can take ~200MB, so images from concurrent requests are
// decoded one at a time to keep the peak memory independent of the traffic.
export const runImageTaskExclusively = <T>(
  task: () => Promise<T>,
): Promise<T> => {
  const result = lastTask.then(() => rejectAfterTimeout(task()));

  lastTask = result.catch(() => undefined);

  return result;
};

// sharp cannot interrupt a slow SVG render, so the queue stops waiting for it
// instead of blocking every other image.
const rejectAfterTimeout = async <T>(task: Promise<T>): Promise<T> => {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error('Image took too long to process')),
      IMAGE_TASK_TIMEOUT_IN_MS,
    );
  });

  return Promise.race([task, timeout]).finally(() => clearTimeout(timer));
};
