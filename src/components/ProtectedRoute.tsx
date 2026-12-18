
import React from 'react';
import { Navigate, useLocation } from '@/lib/router-compat';
import { useAuth } from '@/contexts/AuthContext';
import { isTraineeRole, isTraineeRouteAllowed } from '@/lib/trainee';
import { useLeaveEnforcement } from '@/contexts/LeaveEnforcementContext';
import LeaveEnforcementBanner from '@/components/LeaveEnforcementBanner';
import { Loader2 } from 'lucide-react';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredPermissions?: string[];
  requiredRoles?: string[];
  fallbackRoute?: string;
  showAccessDenied?: boolean;
}

const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredPermissions = [],
  requiredRoles = [],
  fallbackRoute = "/",
  showAccessDenied = true
}) => {
  const { user, employee, loading, hasPermission, hasRole } = useAuth();
  const { activeLeave, isOnLeave } = useLeaveEnforcement();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 to-amber-50 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
          <p className="text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/auth" replace />;
  }

  // If we have a user but no employee data, create a basic employee or show error
  if (!employee) {
    return <Navigate to="/auth" replace />;
  }

  // Trainee (intern) accounts may only open the training departments
  if (isTraineeRole(employee.role) && !isTraineeRouteAllowed(location.pathname)) {
    return <Navigate to="/" replace />;
  }

  // Check if user has required permissions (only if permissions are specified)
  if (requiredPermissions.length > 0) {
    const hasRequiredPermission = requiredPermissions.some(permission => hasPermission(permission));
    
    if (!hasRequiredPermission) {
      if (showAccessDenied) {
        return (
          <div className="min-h-screen bg-gradient-to-br from-green-50 to-amber-50 flex items-center justify-center">
            <div className="max-w-md w-full mx-4">
              <div className="bg-white rounded-lg shadow-lg p-8 text-center">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.232 15.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
                <p className="text-gray-600 mb-6">
                  You don't have the required permissions to access this page. 
                  Required permissions: {requiredPermissions.join(', ')}
                </p>
                <div className="text-sm text-gray-500 mb-4">
                  <p>Your current permissions: {employee?.permissions?.join(', ') || 'None'}</p>
                  <p>Your role: {employee?.role || 'None'}</p>
                </div>
                <button 
                  onClick={() => window.history.back()} 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Go Back
                </button>
              </div>
            </div>
          </div>
        );
      }
      
      return <Navigate to={fallbackRoute} replace />;
    }
  }

  // Check if user has required roles (only if roles are specified)
  if (requiredRoles.length > 0) {
    const hasRequiredRole = requiredRoles.some(role => hasRole(role));
    
    if (!hasRequiredRole) {
      if (showAccessDenied) {
        return (
          <div className="min-h-screen bg-gradient-to-br from-green-50 to-amber-50 flex items-center justify-center">
            <div className="max-w-md w-full mx-4">
              <div className="bg-white rounded-lg shadow-lg p-8 text-center">
                <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg className="w-8 h-8 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.232 15.5c-.77.833.192 2.5 1.732 2.5z" />
                  </svg>
                </div>
                <h2 className="text-2xl font-bold text-gray-900 mb-2">Access Denied</h2>
                <p className="text-gray-600 mb-6">
                  You don't have the required role to access this page. 
                  Required roles: {requiredRoles.join(', ')}
                </p>
                <button 
                  onClick={() => window.history.back()} 
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                >
                  Go Back
                </button>
              </div>
            </div>
          </div>
        );
      }
      
      return <Navigate to={fallbackRoute} replace />;
    }
  }

  // If user is on approved leave, show banner and enforce read-only
  if (isOnLeave && activeLeave) {
    return (
      <>
        <LeaveEnforcementBanner activeLeave={activeLeave} />
        <div className="pt-10 relative">
          {/* Overlay to block clicks on interactive elements */}
          <div 
            className="absolute inset-0 z-40"
            style={{ pointerEvents: 'auto' }}
            onClick={(e) => {
              const target = e.target as HTMLElement;
              // Allow navigation links, scrolling, and viewing
              const isLink = target.closest('a') || target.closest('[role="link"]');
              const isNav = target.closest('nav') || target.closest('[role="navigation"]');
              if (!isLink && !isNav) {
                e.preventDefault();
                e.stopPropagation();
              }
            }}
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          />
          <div className="pointer-events-auto" style={{ opacity: 0.7 }}>
            {children}
          </div>
        </div>
      </>
    );
  }

  return <>{children}</>;
};

export default ProtectedRoute;
