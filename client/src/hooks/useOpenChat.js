import { useNavigate } from 'react-router-dom';
import api from '../services/api';
import { useToast } from '../context/ToastContext';

/** Opens the chat about a request. A buyer also says which baker it is with. */
export const useOpenChat = () => {
  const navigate = useNavigate();
  const toast = useToast();
  return async (requestId, sellerId) => {
    try {
      const res = await api.post('/chats', { requestId, sellerId });
      navigate(`/chats/${res.data.chat._id}`);
    } catch (err) {
      toast.error(err.message);
    }
  };
};
