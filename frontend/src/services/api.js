import axios from 'axios';

const envApiUrl = import.meta.env.VITE_API_URL;
const resolvedBaseUrl =
  import.meta.env.DEV && (!envApiUrl || /^https?:\/\/(localhost|127\.0\.0\.1):5000\/api\/?$/i.test(envApiUrl))
    ? '/api'
    : (envApiUrl || '/api');

const api = axios.create({
  baseURL: resolvedBaseUrl,
  headers: {
    'Content-Type': 'application/json'
  }
});

// Interceptor to inject Bearer token and tenant context
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('cf_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    const userStr = localStorage.getItem('cf_user');
    if (userStr) {
      try {
        const user = JSON.parse(userStr);
        if (user.business_id) {
          config.headers['x-tenant-id'] = user.business_id;
        }
      } catch (e) {}
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Interceptor to handle unauthenticated 401 redirects
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isVerifyPassword = error.config?.url?.includes('/verify-password');
    const isLogin = error.config?.url?.includes('/login');
    const isAuthRecovery = error.config?.url?.includes('/forgot-password') || 
                           error.config?.url?.includes('/verify-otp') || 
                           error.config?.url?.includes('/reset-password');

    if (error.response && error.response.status === 401 && !isVerifyPassword && !isLogin && !isAuthRecovery) {
      // Clear token if expired or invalid
      localStorage.removeItem('cf_token');
      localStorage.removeItem('cf_user');
      if (window.location.pathname !== '/login' && window.location.pathname !== '/register') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
