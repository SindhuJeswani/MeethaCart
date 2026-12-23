/** Address of the API server without the /api part; uploaded pictures and live updates use it. */
export const API_ORIGIN = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/api\/?$/, '');

/** Full address of a picture: uploads live on the API server, everything else is used as it is. */
export const imageUrl = (path, fallback = '') => {
  if (!path) return fallback;
  return /^\/?uploads\//.test(path) ? `${API_ORIGIN}/${path.replace(/^\//, '')}` : path;
};
