// A GLTFLoader that asks again. One dropped download (a server waking up, a phone changing networks) used to leave a
// siege machine as its plain stand-in for the whole match, because nothing requested the model a second time.
// A file that isn't there (a 4xx answer) is reported at once; anything else is tried again after each wait below.
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const RETRY_WAITS_MS = Object.freeze([400, 1200, 3000, 6000, 12000]);

/** Whether asking again could help: the connection failed or the server was unwell, not "no such file". */
export function worthAskingAgain(error) {
  const status = error?.response?.status;
  return !(status >= 400 && status < 500) || status === 408 || status === 429;
}

export class SteadyGltfLoader extends GLTFLoader {
  constructor(manager, { waits = RETRY_WAITS_MS } = {}) {
    super(manager);
    this.waits = waits;
  }

  load(url, onLoad, onProgress, onError, attempt = 0) {
    super.load(url, onLoad, onProgress, (error) => {
      if (attempt >= this.waits.length || !worthAskingAgain(error)) {
        if (onError) onError(error); else console.error(error);
        return;
      }
      const timer = setTimeout(() => this.load(url, onLoad, onProgress, onError, attempt + 1), this.waits[attempt]);
      timer?.unref?.(); // (a test process needn't stay open for it)
    });
  }
}
