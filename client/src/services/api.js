import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json'
  }
});

// The account was blocked, or a seller is no longer approved: the session has ended on the server
const ENDED_SESSION_CODES = ['ACCOUNT_BLOCKED', 'SELLER_PENDING', 'SELLER_REJECTED'];

const sessionHeader = () => {
  const token = localStorage.getItem('meethacart_token');
  return token ? `Bearer ${token}` : null;
};

// Request Interceptor: attach the session token unless the request brings its own
api.interceptors.request.use(
  (config) => {
    const header = sessionHeader();
    if (header && !config.headers.Authorization) {
      config.headers.Authorization = header;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response Interceptor: one readable message for every failure, with the response still attached
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const { response, config } = error;
    const message = response?.data?.message || 'Server error. Please try again later.';

    const usedSession = Boolean(sessionHeader()) && config?.headers?.Authorization === sessionHeader();
    const sessionEnded = response?.status === 401 || ENDED_SESSION_CODES.includes(response?.data?.code);
    if (usedSession && sessionEnded) {
      window.dispatchEvent(
        new CustomEvent('auth:logout', {
          detail: response.status === 401 ? 'Your session has ended. Please sign in again.' : message
        })
      );
    }

    const failure = new Error(message);
    failure.response = response;
    return Promise.reject(failure);
  }
);

export default api;
