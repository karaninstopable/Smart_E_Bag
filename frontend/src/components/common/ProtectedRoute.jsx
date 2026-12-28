import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import LoadingSpinner from './LoadingSpinner';
import toast from 'react-hot-toast';

/**
 * A wrapper for routes that require authentication.
 * Redirects to login if the user is not authenticated.
 * Also handles role-based authorization if the 'roles' prop is provided.
 * 
 * @param {Array<string>} roles - optional array of allowed roles (e.g., ['admin', 'teacher'])
 * @param {React.ReactNode} children - components to render if authorized
 */
const ProtectedRoute = ({ roles, allowedRoles, children }) => {
  // Graceful fallback if context isn't fully ready
  const authContext = useAuth() || {};
  const { user = null, isAuthenticated = false, isLoading = false } = authContext;
  
  const location = useLocation();
  const effectiveRoles = roles || allowedRoles;

  // Show loading spinner while auth state is being determined
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <LoadingSpinner size="lg" text="Authenticating..." />
      </div>
    );
  }

  // Not authenticated? Redirect to login, preserving the intended destination
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Role-based authorization check
  if (effectiveRoles && effectiveRoles.length > 0 && user) {
    if (!effectiveRoles.includes(user.role)) {
      toast.error('Access Denied: Only Admins can access the Admin Console.');
      return <Navigate to="/" replace />;
    }
  }

  // Render children (or Outlet if used as a layout component)
  return children ? children : <Outlet />;
};

export default ProtectedRoute;
