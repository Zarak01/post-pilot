/* Publishing queue processing will be implemented in a later phase. */
if (!process.env.REDIS_URL) {
  console.info('PostPilot worker is not started: REDIS_URL is not configured.');
} else {
  console.info('Worker foundation present; queue processing is not implemented yet.');
}
