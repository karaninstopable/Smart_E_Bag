import axios from 'axios';

// Central Axios instance. All feature services (auth, products, cart...)
// import this instead of calling axios directly, so base URL, auth headers,
// and error handling stay consistent across the app.
const apiClient = axios.create({
  baseURL: '/api',
  withCredentials: true, // sends the httpOnly JWT cookie set by the backend
  headers: { 'Content-Type': 'application/json' },
});

// Attach bearer token from local state (fallback for non-cookie flows,
// e.g. mobile / ESP32-style clients) if present.
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('accessToken');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Normalize error responses so components can read err.message directly.
apiClient.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message = error.response?.data?.message || 'Something went wrong';
    return Promise.reject(new Error(message));
  }
);

export default apiClient;
