import React from 'react';
import { Store } from 'lucide-react';
import { useOpenChat } from '../../hooks/useOpenChat';
import { imageUrl } from '../../utils/imageUrl';
import ChatButton from '../chat/ChatButton';

const nameOf = (seller) => seller?.bakeryName || seller?.name || 'Baker';

const TAGS = {
  Accepted: ['Your final choice', 'bg-emerald-100 text-emerald-800 border-emerald-200'],
  'Not Selected': ['Not chosen', 'bg-bakery-100 text-bakery-700 border-bakery-200'],
  budget: ['Accepts your budget', 'bg-emerald-100 text-emerald-800 border-emerald-200'],
  price: ['Own price', 'bg-[#EEF0F6] text-chocolate border-bakery-200']
};

const Tag = ({ bid }) => {
  const [text, colors] = TAGS[bid.status] || TAGS[bid.acceptsBudget ? 'budget' : 'price'];
  return <span className={`text-xs font-semibold px-2 py-0.5 rounded-md border whitespace-nowrap ${colors}`}>{text}</span>;
};

/** Everybody who answered a request: bakers with a price side by side, then bakers who only asked something. */
const InterestedBakers = ({ request, onChoose }) => {
  const openChat = useOpenChat();
  const { bids = [], chats = [] } = request;
  const isOpen = request.status === 'Open';
  const chatWith = (seller) => chats.find((chat) => chat.seller?._id === seller?._id);
  const asking = chats.filter((chat) => !bids.some((bid) => bid.seller?._id === chat.seller?._id));
  const count = bids.length + asking.length;

  return (
    <div className="space-y-3">
      <h4 className="text-sm font-bold text-chocolate">Interested bakers ({count})</h4>

      {count === 0 && (
        <p className="text-sm text-bakery-600">
          {isOpen ? 'No answers yet. Bakers can see your request.' : 'No baker answered this request.'}
        </p>
      )}

      {bids.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {bids.map((bid) => {
            const chat = chatWith(bid.seller);
            const isFinal = bid.status === 'Accepted';
            return (
              <div
                key={bid._id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-4 ${
                  isFinal ? 'bg-emerald-50/70 border-emerald-300' : 'bg-white border-bakery-200'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-bold text-chocolate flex items-center gap-1.5 min-w-0">
                      <Store className="w-4 h-4 text-caramel shrink-0" />
                      <span className="break-words min-w-0">{nameOf(bid.seller)}</span>
                    </span>
                    <Tag bid={bid} />
                  </div>
                  <div className="text-lg font-serif font-bold text-caramel">Rs. {bid.price?.toLocaleString()}</div>
                  <p className="text-sm text-bakery-600">
                    <strong>Delivery:</strong> {bid.deliveryTime}
                  </p>
                  <p className="text-sm text-bakery-700 break-words">&ldquo;{bid.note}&rdquo;</p>
                  {bid.images?.length > 0 && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      {bid.images.map((image) => (
                        <img
                          key={image}
                          src={imageUrl(image)}
                          alt={`Work by ${nameOf(bid.seller)}`}
                          className="w-12 h-12 object-cover rounded-lg border border-bakery-200"
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {isOpen && (
                    <button type="button" onClick={() => onChoose(bid)} className="btn-primary flex-1 whitespace-nowrap">
                      Choose as Final
                    </button>
                  )}
                  {(isOpen || isFinal || chat) && (
                    <ChatButton
                      unread={chat?.unread}
                      onClick={() => openChat(request._id, bid.seller?._id)}
                      className="btn-secondary flex-1 whitespace-nowrap"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {asking.map((chat) => (
        <div
          key={chat._id}
          className="p-4 rounded-xl border border-bakery-200 bg-white flex flex-wrap items-center justify-between gap-3"
        >
          <div className="min-w-0 flex-1 basis-48">
            <p className="text-sm font-bold text-chocolate flex items-center gap-1.5">
              <Store className="w-4 h-4 text-caramel shrink-0" />
              <span className="break-words min-w-0">{nameOf(chat.seller)}</span>
              <span className="text-xs font-medium text-bakery-600 whitespace-nowrap">No price yet</span>
            </p>
            <p className="text-sm text-bakery-600 truncate mt-1">{chat.lastMessage}</p>
          </div>
          <ChatButton unread={chat.unread} onClick={() => openChat(request._id, chat.seller?._id)} />
        </div>
      ))}
    </div>
  );
};

export default InterestedBakers;
