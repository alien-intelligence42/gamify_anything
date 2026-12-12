function requireObject(value, label) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new TypeError(`${label} must be an object.`);
}

function positiveNumber(value, label, integer = false) {
  if (!Number.isFinite(value) || value <= 0 || (integer && !Number.isSafeInteger(value))) {
    throw new TypeError(`${label} must be a finite positive ${integer ? 'integer' : 'number'}.`);
  }
}

/** Validate before starting a browser. Never coerce malformed targets into NaN comparisons. */
export function validateBudgets(budgets) {
  requireObject(budgets, 'budgets');
  positiveNumber(budgets.warmupMs, 'budgets.warmupMs', true);
  positiveNumber(budgets.sampleMs, 'budgets.sampleMs', true);
  positiveNumber(budgets.repeats, 'budgets.repeats', true);
  if (budgets.repeats > 10) throw new RangeError('budgets.repeats must be between 1 and 10.');
  if (!Array.isArray(budgets.profiles) || budgets.profiles.length === 0) {
    throw new TypeError('budgets.profiles must be a nonempty array.');
  }
  const ids = new Set();
  budgets.profiles.forEach((profile, index) => {
    const label = `budgets.profiles[${index}]`;
    requireObject(profile, label);
    // IDs become artifact filenames. Also reject case-only duplicates on macOS/Windows.
    if (typeof profile.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]*$/.test(profile.id)) {
      throw new TypeError(`${label}.id must be a nonempty filename-safe identifier using letters, digits, hyphens or underscores.`);
    }
    const key = profile.id.toLowerCase();
    if (ids.has(key)) throw new TypeError(`${label}.id duplicates another profile: ${profile.id}.`);
    ids.add(key);
    if (!['high', 'fast'].includes(profile.quality)) throw new TypeError(`${label}.quality must be high or fast.`);
    if (!['gate', 'hall'].includes(profile.scene)) throw new TypeError(`${label}.scene must be gate or hall.`);
    requireObject(profile.viewport, `${label}.viewport`);
    positiveNumber(profile.viewport.width, `${label}.viewport.width`, true);
    positiveNumber(profile.viewport.height, `${label}.viewport.height`, true);
    positiveNumber(profile.maxBootMs, `${label}.maxBootMs`);
    positiveNumber(profile.maxP95FrameMs, `${label}.maxP95FrameMs`);
    if (profile.touch !== undefined && typeof profile.touch !== 'boolean') {
      throw new TypeError(`${label}.touch must be a boolean when supplied.`);
    }
  });
  return budgets;
}
