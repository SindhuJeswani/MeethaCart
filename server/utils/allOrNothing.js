/** An error whose message is meant for the person using the app. */
export class UserFacingError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

/**
 * Runs several database steps as one. Each step registers how to undo itself with onUndo; if a
 * later step fails, the finished ones are undone in reverse order and the error is passed on.
 * (MongoDB transactions need a replica set, which the local development database is not.)
 */
export const allOrNothing = async (work) => {
  const undoSteps = [];
  try {
    return await work((undo) => undoSteps.push(undo));
  } catch (error) {
    for (const undo of undoSteps.reverse()) {
      try {
        await undo();
      } catch (undoError) {
        console.error('[Rollback] A step could not be undone:', undoError.message);
      }
    }
    throw error;
  }
};
