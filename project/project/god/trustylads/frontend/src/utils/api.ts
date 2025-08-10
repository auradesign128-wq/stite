import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';
import { useAuthStore } from '../store/useAuthStore';

// Create axios instance
const api: AxiosInstance = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor to add auth token
api.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().token;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor to handle errors and token refresh
api.interceptors.response.use(
  (response: AxiosResponse) => {
    return response;
  },
  async (error) => {
    const originalRequest = error.config;

    // Handle 401 errors (unauthorized)
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;

      // Try to refresh token
      try {
        const refreshToken = localStorage.getItem('trustylads-refresh-token');
        if (refreshToken) {
          const response = await axios.post(`${api.defaults.baseURL}/api/admin/refresh`, {
            refreshToken
          });
          
          const { token } = response.data.data;
          useAuthStore.getState().setToken(token);
          
          // Retry original request with new token
          originalRequest.headers.Authorization = `Bearer ${token}`;
          return api(originalRequest);
        }
      } catch (refreshError) {
        // Refresh failed, logout user
        useAuthStore.getState().logout();
        localStorage.removeItem('trustylads-refresh-token');
        
        // Redirect to login if we're in admin area
        if (window.location.pathname.startsWith('/admin')) {
          window.location.href = '/admin/login';
        }
      }
    }

    return Promise.reject(error);
  }
);

// API client wrapper with better error handling
class ApiClient {
  private api: AxiosInstance;

  constructor(axiosInstance: AxiosInstance) {
    this.api = axiosInstance;
  }

  private handleResponse<T>(response: AxiosResponse<any>): T {
    if (response.data.success === false) {
      throw new Error(response.data.message || 'API request failed');
    }
    return response.data.data || response.data;
  }

  private handleError(error: any): never {
    if (error.response) {
      // Server responded with error status
      const message = error.response.data?.message || error.response.statusText || 'Request failed';
      const status = error.response.status;
      
      throw {
        message,
        status,
        data: error.response.data,
        isApiError: true
      };
    } else if (error.request) {
      // Request was made but no response received
      throw {
        message: 'Network error - please check your connection',
        status: 0,
        isNetworkError: true
      };
    } else {
      // Something else happened
      throw {
        message: error.message || 'An unexpected error occurred',
        status: 0,
        isUnknownError: true
      };
    }
  }

  async get<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.get(url, config);
      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  async post<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.post(url, data, config);
      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  async put<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.put(url, data, config);
      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  async patch<T = any>(url: string, data?: any, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.patch(url, data, config);
      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  async delete<T = any>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.delete(url, config);
      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  // Upload file with progress
  async uploadFile<T = any>(
    url: string, 
    file: File, 
    onProgress?: (progress: number) => void
  ): Promise<T> {
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await this.api.post(url, formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
        onUploadProgress: (progressEvent) => {
          if (onProgress && progressEvent.total) {
            const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
            onProgress(progress);
          }
        },
      });

      return this.handleResponse<T>(response);
    } catch (error) {
      this.handleError(error);
    }
  }

  // Download file
  async downloadFile(url: string, filename?: string): Promise<void> {
    try {
      const response = await this.api.get(url, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data]);
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename || 'download';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
    } catch (error) {
      this.handleError(error);
    }
  }

  // Get raw axios instance for advanced usage
  getAxiosInstance(): AxiosInstance {
    return this.api;
  }
}

// Create and export the API client instance
export const apiClient = new ApiClient(api);

// Export the raw axios instance for direct usage if needed
export { api };

// Utility functions for common API patterns
export const createApiHook = <T>(url: string) => {
  return {
    get: () => apiClient.get<T>(url),
    post: (data: any) => apiClient.post<T>(url, data),
    put: (data: any) => apiClient.put<T>(url, data),
    delete: () => apiClient.delete<T>(url),
  };
};

// Error type guards
export const isApiError = (error: any): error is { message: string; status: number; data: any; isApiError: true } => {
  return error && error.isApiError === true;
};

export const isNetworkError = (error: any): error is { message: string; status: 0; isNetworkError: true } => {
  return error && error.isNetworkError === true;
};

export const isUnknownError = (error: any): error is { message: string; status: 0; isUnknownError: true } => {
  return error && error.isUnknownError === true;
};

export default apiClient;