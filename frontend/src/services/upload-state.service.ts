let uploadActive = false;
let uploadEndedAt = 0;

const UPLOAD_COOLDOWN_MS = 5 * 60 * 1000;

export const setUploadActive = (active: boolean) => {
  uploadActive = active;
  if (!active) uploadEndedAt = Date.now();
};

export const isUploadActive = () => uploadActive;

export const isUploadCoolingDown = () =>
  Date.now() - uploadEndedAt < UPLOAD_COOLDOWN_MS;

let downloadsRunning = 0;

/** Counts downloads the page streams itself, which a reload would cut. */
export const trackDownload = async <T>(run: () => Promise<T>): Promise<T> => {
  downloadsRunning++;
  try {
    return await run();
  } finally {
    downloadsRunning--;
  }
};

export const isDownloadActive = () => downloadsRunning > 0;
