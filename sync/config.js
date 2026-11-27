/*
 * Family sync settings.
 *
 * Leave both values empty and the app keeps everything on each device only.
 * Fill them in (see "Family sync" in the README) and every device that knows
 * the family password shares the same stars, drawings and colored pages.
 *
 * These two values identify the database. They are not passwords and are safe
 * to keep in this file. The family password is never stored here: a grown-up
 * types it once on each device.
 */
window.DC_SYNC_CONFIG = {
  projectId: '',
  apiKey: '',
};
