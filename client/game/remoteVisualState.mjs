let nextGeneration = 1;

function visualRoot(value) {
  return value?.root ?? value ?? null;
}

function removeVisual(shell) {
  if (shell.visual) shell.root.remove(shell.visual);
  shell.visual = null;
}

function disposeFallback(shell) {
  if (shell.fallbackDisposed) return;
  shell.fallbackDisposed = true;
  shell.fallbackDispose?.();
}

export function createRemoteVisualShell({ root, fallback, fallbackDispose = null, hideFallbackWhileLoading = false }) {
  if (!root?.add || !root?.remove) throw new Error('Remote visual shell requires a stable root');
  const visual = visualRoot(fallback);
  if (!visual) throw new Error('Remote visual shell requires a fallback visual');

  if (hideFallbackWhileLoading) visual.visible = false;
  root.add(visual);
  return {
    root,
    fallback,
    fallbackDispose,
    fallbackDisposed: false,
    visual,
    visualInstance: null,
    visualKind: 'fallback',
    generation: nextGeneration++,
    active: true,
    disposed: false,
    latestPlan: null,
  };
}

// (a knight no one can see: posed every third frame, by all the time gone by, so he is in step the moment he is seen)
const UNSEEN_FRAMES = 3;

export function setRemoteVisualPlan(shell, plan, dt = 0) {
  if (!shell?.active) return;
  shell.latestPlan = plan;
  shell.unposed = (shell.unposed ?? 0) + dt;
  if (shell.unseen && dt > 0) {
    shell.unseenFrame = (shell.unseenFrame ?? shell.generation) + 1;
    if (shell.unseenFrame % UNSEEN_FRAMES) return;
  }
  const elapsed = dt > 0 ? shell.unposed : dt;
  shell.unposed = 0;
  shell.visualInstance?.animator?.apply?.(plan, elapsed);
}

export function upgradeRemoteVisual(shell, instance, generation) {
  if (!instance) return false;
  if (!shell?.active || shell.disposed || generation !== shell.generation) {
    instance.dispose?.();
    return false;
  }

  const next = visualRoot(instance);
  if (!next) {
    instance.dispose?.();
    return false;
  }

  removeVisual(shell);
  disposeFallback(shell);
  shell.visualInstance?.dispose?.();

  shell.root.add(next);
  shell.visual = next;
  shell.visualInstance = instance;
  shell.visualKind = 'glb';
  if (shell.latestPlan) instance.animator?.apply?.(shell.latestPlan, 0);
  return true;
}

// the production visual could not be shown (it failed, or is taking too long mid-match): reveal the fallback
export function revealRemoteFallback(shell) {
  if (!shell?.active || shell.visualKind !== 'fallback' || !shell.visual) return false;
  shell.visual.visible = true;
  return true;
}

export function disposeRemoteVisualShell(shell) {
  if (!shell || shell.disposed) return;

  shell.disposed = true;
  shell.active = false;
  shell.generation = nextGeneration++;
  removeVisual(shell);

  if (shell.visualInstance) {
    shell.visualInstance.dispose?.();
    shell.visualInstance = null;
  } else {
    disposeFallback(shell);
  }

  shell.visualKind = 'disposed';
  shell.latestPlan = null;
}
