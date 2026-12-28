import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  logoutUser,
  getMe,
  verifyPhoneOTP,
  verifyEmailOTP,
  devLogin
} from "../services/authService.js";


// Create the AuthContext
export const AuthContext = createContext(null);

/**
 * AuthProvider component that wraps the application to provide authentication state and actions.
 * Manages user state, authentication status, and initial loading state.
 */
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  /**
   * Refreshes user data and checks auth status by calling getMe().
   * Updates user and isAuthenticated state accordingly.
   */
  const refreshUser = useCallback(async () => {
    try {
      const response = await getMe();
      // Backend ApiResponse wraps data in a 'data' property
      const userData = response?.data || response?.user || response;
      setUser(userData); 
      setIsAuthenticated(true);
    } catch (error) {
      setUser(null);
      setIsAuthenticated(false);
    }
  }, []);

  // Initial check on mount to see if user is already logged in (cookie-based session persistence)
  useEffect(() => {
    const checkAuth = async () => {
      await refreshUser();
      setIsLoading(false);
    };
    checkAuth();
  }, [refreshUser]);



  /**
   * Logs out the current user.
   */
  const logout = async () => {
    try {
      await logoutUser();
      setUser(null);
      setIsAuthenticated(false);
      toast.success('Logged out successfully!');
    } catch (error) {
      toast.error(error.message || 'Logout failed');
      throw error;
    }
  };

  /**
   * Logs in a customer using Phone OTP
   */
  const loginWithPhoneOTP = async (phone, otp) => {
    try {
      const response = await verifyPhoneOTP(phone, otp);
      const userData = response?.data?.user || response?.user || response;
      setUser(userData);
      setIsAuthenticated(true);
      toast.success('Customer phone login successful!');
      return response;
    } catch (error) {
      toast.error(error.message || 'Phone OTP login failed');
      throw error;
    }
  };

  /**
   * DEV ONLY: quick phone login without OTP (backend must have DEV_LOGIN=true)
   */
  const loginWithDevPhone = async (phone) => {
    const response = await devLogin(phone);
    const userData = response?.data?.user || response?.user || response;
    setUser(userData);
    setIsAuthenticated(true);
    return response;
  };

  /**
   * Logs in Admin / Inventory Manager using Email OTP
   */
  const loginWithEmailOTP = async (email, otp) => {
    try {
      const response = await verifyEmailOTP(email, otp);
      const userData = response?.data?.user || response?.user || response;
      setUser(userData);
      setIsAuthenticated(true);
      toast.success('Admin/Manager OTP login successful!');
      return response;
    } catch (error) {
      toast.error(error.message || 'Email OTP login failed');
      throw error;
    }
  };

  const value = {
    user,
    isAuthenticated,
    isLoading,
    loginWithPhoneOTP,
    loginWithDevPhone,
    loginWithEmailOTP,
    logout,
    refreshUser
  };


  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

/**
 * Custom hook to consume the AuthContext.
 * Provides access to auth state and methods.
 * @returns {Object} The auth context value.
 * @throws {Error} If used outside of an AuthProvider.
 */
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
