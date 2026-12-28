import React from 'react';

/**
 * Reusable loading spinner component.
 * Uses Tailwind CSS for animation and styling.
 * 
 * @param {string} size - size of the spinner (sm, md, lg)
 * @param {string} text - optional text to display below the spinner
 */
const LoadingSpinner = ({ size = 'md', text }) => {
  // Map size prop to Tailwind classes
  const sizeClasses = {
    sm: 'w-5 h-5 border-2',
    md: 'w-8 h-8 border-3',
    lg: 'w-12 h-12 border-4',
  };

  return (
    <div className="flex flex-col items-center justify-center p-4">
      <div
        className={`${sizeClasses[size] || sizeClasses.md} border-gray-200 border-t-brand-600 rounded-full animate-spin`}
      />
      {text && <p className="mt-4 text-sm text-gray-500 font-medium">{text}</p>}
    </div>
  );
};

export default LoadingSpinner;
