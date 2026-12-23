import { CustomRequest } from '../models/CustomRequest.js';
import { Bid } from '../models/Bid.js';
import { notifyMany } from './notificationService.js';

/** Marks the bids still waiting on a finished request as Not Selected and tells those bakers. */
export const releaseOpenBids = async (request, message) => {
  const open = await Bid.find({ request: request._id, status: 'Active' }).select('seller');
  if (open.length === 0) return;
  await Bid.updateMany(
    { _id: { $in: open.map((bid) => bid._id) }, status: 'Active' },
    { $set: { status: 'Not Selected' } }
  );
  await notifyMany(
    open.map((bid) => bid.seller),
    {
      type: 'bid_not_selected',
      title: `Request Closed: "${request.title}"`,
      message,
      link: '/seller/custom-requests'
    }
  );
};

/** Closes every open request whose bidding deadline has passed (SRS 4.24 Req 6). */
export const closeExpiredRequests = async () => {
  const overdue = { status: 'Open', biddingDeadline: { $lt: new Date() } };
  const expired = await CustomRequest.find(overdue).select('_id');
  for (const { _id } of expired) {
    const closed = await CustomRequest.findOneAndUpdate({ ...overdue, _id }, { $set: { status: 'Closed' } });
    if (closed) await releaseOpenBids(closed, 'The bidding deadline passed without a bid being accepted.');
  }
};
