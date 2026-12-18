import { useEffect, useState } from "react";
import { getAuthToken, clearAuthData } from "./auth";

/**
 * Usage:
 * <Fetch url="/api/endpoint">
 *   {({ data, loading, error }) => ...}
 * </Fetch>
 */
const Fetch = ({ url, options, children }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setError(null);
    setData(null);
    
    // Add authentication token if available
    const token = getAuthToken();
    const fetchOptions = { ...options };
    if (token) {
      fetchOptions.headers = {
        ...fetchOptions.headers,
        'Authorization': `Bearer ${token}`,
      };
    }
    
    fetch(url, fetchOptions)
      .then((res) => {
        // Handle 401/403 unauthorized/forbidden errors
        if (res.status === 401 || res.status === 403) {
          // Clear all authentication data
          clearAuthData();
          
          // Clear all localStorage
          localStorage.clear();
          
          // Redirect to login page
          window.location.href = '/login';
          
          throw new Error('Unauthorized. Please login again.');
        }
        
        if (!res.ok) throw new Error(`Error: ${res.status}`);
        return res.json();
      })
      .then((data) => {
        if (isMounted) {
          setData(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err);
          setLoading(false);
        }
      });
    return () => {
      isMounted = false;
    };
  }, [url, options]);

  return children({ data, loading, error });
};

export default Fetch; 

/**
 * Utility function for imperative API calls
 * Usage: await fetchApi(url, options)
 */
export async function fetchApi(url, options = {}) {
  const fetchOptions = { ...options };
  
  // Add authentication token if available
  const token = getAuthToken();
  if (token) {
    fetchOptions.headers = {
      ...fetchOptions.headers,
      'Authorization': `Bearer ${token}`,
    };
  }
  
  // If body is FormData, remove Content-Type header so browser sets it
  if (fetchOptions.body instanceof FormData && fetchOptions.headers) {
    const headers = { ...fetchOptions.headers };
    if (headers["Content-Type"]) {
      delete headers["Content-Type"];
    }
    fetchOptions.headers = headers;
  }
  
  try {
    const res = await fetch(url, fetchOptions);
    
    // Clone response to read body without consuming it
    const responseClone = res.clone();
    let responseData = null;
    
    try {
      responseData = await res.json();
    } catch (e) {
      // If not JSON, try text
      try {
        const text = await responseClone.text();
        responseData = text;
      } catch (e2) {
        // Unable to parse response
      }
    }
    
    if (!res.ok) {
      // Handle 401/403 unauthorized/forbidden errors
      if (res.status === 401 || res.status === 403) {
        // Clear all authentication data
        clearAuthData();
        
        // Clear all localStorage
        localStorage.clear();
        
        // Redirect to login page
        window.location.href = '/login';
        
        // Throw error to prevent further execution
        const error = new Error('Unauthorized. Please login again.');
        error.status = res.status;
        error.statusText = res.statusText;
        throw error;
      }
      
      let message = `Error: ${res.status} ${res.statusText}`;
      let messages = null;
      let errorData = null;
      
      try {
        errorData = responseData;
        // The server's own reason comes first ("Choose the GST rate…"); "error" is only the generic
        // label ("Bad Request"). Validation sends a list of reasons: keep each as its own line.
        if (errorData && typeof errorData === 'object') {
          if (Array.isArray(errorData.message)) messages = errorData.message.map(String);
          message = (messages ? messages.join('\n') : errorData.message) || errorData.error || message;
        }
      } catch {}
      
      const error = new Error(message);
      if (messages) error.messages = messages;
      error.status = res.status;
      error.statusText = res.statusText;
      error.data = errorData;
      throw error;
    }
    
    return responseData;
  } catch (error) {
    throw error;
  }
} 