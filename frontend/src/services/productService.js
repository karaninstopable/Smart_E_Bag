import apiClient from './apiClient.js';

export const getProducts = async (params) => {
  const response = await apiClient.get('/products', { params });
  return response?.data || response;
};

export const getProductById = async (id) => {
  const response = await apiClient.get(`/products/${id}`);
  return response?.data || response;
};

export const createProduct = async (data) => {
  const response = await apiClient.post('/products', data);
  return response?.data || response;
};

export const updateProduct = async (id, data) => {
  const response = await apiClient.put(`/products/${id}`, data);
  return response?.data || response;
};

export const deleteProduct = async (id) => {
  const response = await apiClient.delete(`/products/${id}`);
  return response?.data || response;
};
